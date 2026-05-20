-- Fixups found during Phase 19-21 review.
-- 1. Validate comment entity ownership and always audit comments.
-- 2. Fix mention notification trigger column/value mismatch and tenant scope.
-- 3. Link review comments into the comments table when submitting a review.

CREATE OR REPLACE FUNCTION public.create_comment(
  p_order_id UUID,
  p_entity_type TEXT,
  p_entity_id UUID,
  p_content TEXT,
  p_mention_user_emails TEXT[] DEFAULT '{}'::TEXT[],
  p_rejection_reason_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  clean_content TEXT;
  mention_user_ids UUID[];
  mention_user_emails_arr TEXT[];
  inserted_comment_id UUID;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('designer', 'reviewer', 'producer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF NOT public.can_access_order(p_order_id) THEN
    RAISE EXCEPTION 'Order access denied';
  END IF;

  IF p_entity_type NOT IN ('order', 'asset', 'review', 'link') THEN
    RAISE EXCEPTION 'Invalid entity type';
  END IF;

  clean_content := NULLIF(trim(COALESCE(p_content, '')), '');
  IF clean_content IS NULL THEN
    RAISE EXCEPTION 'Content cannot be empty';
  END IF;

  IF char_length(clean_content) > 5000 THEN
    RAISE EXCEPTION 'Content exceeds 5000 characters';
  END IF;

  IF p_entity_type = 'order' THEN
    IF p_entity_id <> p_order_id THEN
      RAISE EXCEPTION 'Comment entity does not belong to order';
    END IF;
  ELSIF p_entity_type = 'asset' THEN
    PERFORM 1
    FROM public.image_assets
    WHERE id = p_entity_id
      AND order_id = p_order_id
      AND deleted_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Comment asset does not belong to order';
    END IF;
  ELSIF p_entity_type = 'review' THEN
    PERFORM 1
    FROM public.asset_reviews
    WHERE id = p_entity_id
      AND order_id = p_order_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Comment review does not belong to order';
    END IF;
  ELSIF p_entity_type = 'link' THEN
    PERFORM 1
    FROM public.order_links
    WHERE id = p_entity_id
      AND (source_order_id = p_order_id OR target_order_id = p_order_id);
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Comment link does not belong to order';
    END IF;
  END IF;

  SELECT COALESCE(array_agg(DISTINCT p.id), '{}'::UUID[])
  INTO mention_user_ids
  FROM (
    SELECT NULLIF(trim(lower(email)), '') AS email
    FROM unnest(COALESCE(p_mention_user_emails, '{}'::TEXT[])) AS raw(email)
  ) emails
  INNER JOIN public.profiles p ON p.email = emails.email
  WHERE p.tenant_id = public.current_tenant_id();

  SELECT COALESCE(array_agg(DISTINCT p.email), '{}'::TEXT[])
  INTO mention_user_emails_arr
  FROM (
    SELECT NULLIF(trim(lower(email)), '') AS email
    FROM unnest(COALESCE(p_mention_user_emails, '{}'::TEXT[])) AS raw(email)
  ) emails
  INNER JOIN public.profiles p ON p.email = emails.email
  WHERE p.tenant_id = public.current_tenant_id();

  INSERT INTO public.comments (
    order_id,
    entity_type,
    entity_id,
    author_id,
    content,
    mention_ids,
    mention_text,
    rejection_reason_id
  )
  VALUES (
    p_order_id,
    p_entity_type,
    p_entity_id,
    actor_id,
    clean_content,
    mention_user_ids,
    mention_user_emails_arr,
    p_rejection_reason_id
  )
  RETURNING id INTO inserted_comment_id;

  INSERT INTO public.audit_logs (
    order_id,
    action,
    entry_type,
    target_order_no,
    details,
    actor_user_id,
    event_name,
    entity_type,
    entity_id,
    metadata,
    "after"
  )
  SELECT
    p_order_id,
    'added',
    'comment',
    o.order_no,
    'Added comment: ' || clean_content,
    actor_id,
    'comment.created',
    p_entity_type,
    p_entity_id,
    jsonb_build_object(
      'comment_id', inserted_comment_id,
      'mention_count', COALESCE(array_length(mention_user_ids, 1), 0),
      'has_rejection_reason', p_rejection_reason_id IS NOT NULL
    ),
    jsonb_build_object(
      'comment_id', inserted_comment_id,
      'content_preview', substring(clean_content, 1, 100)
    )
  FROM public.orders o
  WHERE o.id = p_order_id;

  RETURN inserted_comment_id;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_comment_recipient_unique
ON public.notifications(comment_id, recipient_id);

CREATE OR REPLACE FUNCTION public.create_notifications_for_mentions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  mention_user_id UUID;
  order_tenant_id UUID;
BEGIN
  SELECT tenant_id INTO order_tenant_id
  FROM public.orders
  WHERE id = NEW.order_id;

  IF NEW.mention_ids IS NOT NULL AND array_length(NEW.mention_ids, 1) > 0 THEN
    FOREACH mention_user_id IN ARRAY NEW.mention_ids
    LOOP
      IF mention_user_id <> NEW.author_id
         AND EXISTS (
           SELECT 1
           FROM public.profiles p
           WHERE p.id = mention_user_id
             AND p.tenant_id = order_tenant_id
         ) THEN
        INSERT INTO public.notifications (
          recipient_id,
          trigger_type,
          entity_type,
          entity_id,
          order_id,
          comment_id,
          is_read
        )
        VALUES (
          mention_user_id,
          'mention',
          NEW.entity_type,
          NEW.entity_id,
          NEW.order_id,
          NEW.id,
          FALSE
        )
        ON CONFLICT DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_asset_review(
  p_asset_id UUID,
  p_judgment TEXT,
  p_reason_id UUID DEFAULT NULL,
  p_reason_text TEXT DEFAULT NULL,
  p_comment_text TEXT DEFAULT NULL
)
RETURNS TABLE (
  asset_id UUID,
  order_id UUID,
  order_no TEXT,
  review_id UUID,
  asset_status TEXT,
  audit_log_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  target_asset image_assets%ROWTYPE;
  target_order orders%ROWTYPE;
  inserted_review_id UUID;
  inserted_audit_id UUID;
  next_review_status TEXT;
  next_asset_status TEXT;
  review_comment_content TEXT;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('reviewer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF p_judgment NOT IN ('approved', 'needs_update', 'rejected', 'on_hold') THEN
    RAISE EXCEPTION 'Invalid review judgment';
  END IF;

  IF p_judgment IN ('needs_update', 'rejected')
     AND p_reason_id IS NULL
     AND NULLIF(TRIM(COALESCE(p_reason_text, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Reason required';
  END IF;

  SELECT *
  INTO target_asset
  FROM image_assets
  WHERE id = p_asset_id
    AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Asset not found';
  END IF;

  IF NOT public.can_access_order(target_asset.order_id) THEN
    RAISE EXCEPTION 'Order access denied';
  END IF;

  SELECT *
  INTO target_order
  FROM orders
  WHERE id = target_asset.order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  next_review_status :=
    CASE p_judgment
      WHEN 'approved' THEN 'approved'
      WHEN 'needs_update' THEN 'needs_update'
      WHEN 'rejected' THEN 'rejected'
      ELSE target_asset.review_status
    END;

  INSERT INTO asset_reviews (
    asset_id,
    order_id,
    reviewer_id,
    judgment,
    reason_id,
    reason_text,
    comment_text,
    asset_snapshot
  )
  VALUES (
    p_asset_id,
    target_asset.order_id,
    actor_id,
    p_judgment,
    p_reason_id,
    p_reason_text,
    p_comment_text,
    to_jsonb(target_asset)
  )
  RETURNING id INTO inserted_review_id;

  review_comment_content := COALESCE(
    NULLIF(trim(COALESCE(p_comment_text, '')), ''),
    NULLIF(trim(COALESCE(p_reason_text, '')), ''),
    (
      SELECT COALESCE(label_en, label_ja)
      FROM public.rejection_reasons
      WHERE id = p_reason_id
    )
  );

  IF review_comment_content IS NOT NULL THEN
    PERFORM public.create_comment(
      target_asset.order_id,
      'review',
      inserted_review_id,
      review_comment_content,
      '{}'::TEXT[],
      p_reason_id
    );
  END IF;

  UPDATE image_assets
  SET review_status = next_review_status,
      reviewed_by = actor_id,
      reviewed_at = NOW()
  WHERE id = p_asset_id;

  DELETE FROM public.review_drafts
  WHERE asset_id = p_asset_id
    AND reviewer_id = actor_id;

  next_asset_status := public.recalculate_order_asset_status(target_asset.order_id);

  INSERT INTO audit_logs (
    order_id,
    action,
    entry_type,
    target_order_no,
    details,
    actor_user_id,
    event_name,
    entity_type,
    entity_id,
    metadata,
    "before",
    "after"
  )
  VALUES (
    target_asset.order_id,
    'updated',
    'review',
    target_order.order_no,
    'Reviewed asset: ' || target_asset.filename || ' -> ' || p_judgment,
    actor_id,
    'asset.reviewed',
    'image_asset',
    p_asset_id,
    jsonb_build_object('review_id', inserted_review_id, 'judgment', p_judgment, 'reason_id', p_reason_id),
    jsonb_build_object('review_status', target_asset.review_status),
    jsonb_build_object('review_status', next_review_status)
  )
  RETURNING id INTO inserted_audit_id;

  RETURN QUERY
  SELECT
    p_asset_id,
    target_asset.order_id,
    target_order.order_no,
    inserted_review_id,
    next_asset_status,
    inserted_audit_id;
END;
$$;

NOTIFY pgrst, 'reload schema';
