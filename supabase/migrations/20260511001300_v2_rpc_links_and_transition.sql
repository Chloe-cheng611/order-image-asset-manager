-- V2 Phase 1 patch: role-checked write RPCs, candidate count alignment, and profile email hardening.

ALTER TABLE profiles
ALTER COLUMN email DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (
    NEW.id,
    NULLIF(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(COALESCE(NEW.email, 'user'), '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Personal-project bootstrap: make sure at least one existing profile can administer roles.
WITH first_profile AS (
  SELECT id
  FROM profiles
  ORDER BY created_at ASC
  LIMIT 1
)
UPDATE profiles
SET role = 'admin'
WHERE id IN (SELECT id FROM first_profile)
  AND NOT EXISTS (
    SELECT 1
    FROM profiles
    WHERE role = 'admin'
  );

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

  UPDATE image_assets
  SET review_status = next_review_status,
      reviewed_by = actor_id,
      reviewed_at = NOW()
  WHERE id = p_asset_id;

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
    'asset',
    target_order.order_no,
    'Reviewed asset: ' || target_asset.filename || ' -> ' || p_judgment,
    actor_id,
    'asset.reviewed',
    'image_asset',
    p_asset_id,
    jsonb_build_object('review_id', inserted_review_id, 'judgment', p_judgment),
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

CREATE OR REPLACE FUNCTION public.resolve_candidate(
  p_candidate_id UUID,
  p_status TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  candidate_row candidates%ROWTYPE;
  source_order_no TEXT;
  inserted_link_id UUID;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('producer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF p_status NOT IN ('accepted', 'rejected', 'dismissed') THEN
    RAISE EXCEPTION 'Invalid candidate status';
  END IF;

  SELECT *
  INTO candidate_row
  FROM candidates
  WHERE id = p_candidate_id
    AND status = 'pending'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Candidate not found or already resolved';
  END IF;

  SELECT order_no
  INTO source_order_no
  FROM orders
  WHERE id = candidate_row.source_order_id;

  UPDATE candidates
  SET status = p_status,
      resolved_by = actor_id,
      resolved_at = NOW()
  WHERE id = p_candidate_id;

  IF p_status = 'accepted' THEN
    INSERT INTO order_links (
      source_order_id,
      target_order_id,
      link_type,
      source,
      candidate_id,
      confidence,
      created_by
    )
    VALUES (
      candidate_row.source_order_id,
      candidate_row.target_order_id,
      candidate_row.suggested_column,
      'candidate',
      candidate_row.id,
      CASE candidate_row.confidence
        WHEN 'high' THEN 0.900
        WHEN 'medium' THEN 0.600
        ELSE 0.300
      END,
      actor_id
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO inserted_link_id;
  END IF;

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
    metadata
  )
  VALUES (
    candidate_row.source_order_id,
    'updated',
    'candidate',
    source_order_no,
    'Candidate ' || p_status,
    actor_id,
    'candidate.' || p_status,
    'candidate',
    candidate_row.id,
    jsonb_build_object(
      'link_id', inserted_link_id,
      'suggested_column', candidate_row.suggested_column,
      'target_order_id', candidate_row.target_order_id
    )
  );

  RETURN jsonb_build_object('status', p_status, 'link_id', inserted_link_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.create_link_with_audit(
  p_source_order_id UUID,
  p_target_order_no TEXT,
  p_link_type TEXT,
  p_group_name TEXT DEFAULT NULL,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  source_order orders%ROWTYPE;
  target_order orders%ROWTYPE;
  existing_link order_links%ROWTYPE;
  link_id UUID;
  norm_source UUID;
  norm_target UUID;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('producer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF p_link_type NOT IN ('same', 'relations', 'references') THEN
    RAISE EXCEPTION 'Invalid link type';
  END IF;

  SELECT *
  INTO source_order
  FROM orders
  WHERE id = p_source_order_id
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Source order not found';
  END IF;

  SELECT *
  INTO target_order
  FROM orders
  WHERE order_no = p_target_order_no
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target order not found';
  END IF;

  IF source_order.id = target_order.id THEN
    RAISE EXCEPTION 'Self link is not allowed';
  END IF;

  IF p_link_type IN ('same', 'relations') AND source_order.id > target_order.id THEN
    norm_source := target_order.id;
    norm_target := source_order.id;
  ELSE
    norm_source := source_order.id;
    norm_target := target_order.id;
  END IF;

  SELECT *
  INTO existing_link
  FROM order_links
  WHERE source_order_id = norm_source
    AND target_order_id = norm_target
    AND link_type = p_link_type;

  IF FOUND AND existing_link.deleted_at IS NULL THEN
    RAISE EXCEPTION 'Duplicate link';
  ELSIF FOUND AND existing_link.deleted_at IS NOT NULL THEN
    UPDATE order_links
    SET deleted_at = NULL,
        group_name = COALESCE(p_group_name, group_name),
        note = COALESCE(p_note, note),
        created_by = actor_id,
        source = 'manual'
    WHERE id = existing_link.id
    RETURNING id INTO link_id;
  ELSE
    INSERT INTO order_links (
      source_order_id,
      target_order_id,
      link_type,
      group_name,
      note,
      created_by,
      source
    )
    VALUES (
      p_source_order_id,
      target_order.id,
      p_link_type,
      p_group_name,
      p_note,
      actor_id,
      'manual'
    )
    RETURNING id INTO link_id;
  END IF;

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
    metadata
  )
  VALUES (
    p_source_order_id,
    'added',
    'link',
    target_order.order_no,
    'Created ' || p_link_type || ' link to ' || target_order.order_no,
    actor_id,
    'link.created',
    'order_link',
    link_id,
    jsonb_build_object('link_type', p_link_type, 'group_name', p_group_name)
  );

  RETURN jsonb_build_object('link_id', link_id, 'link_type', p_link_type);
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_link_with_audit(p_link_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  l order_links%ROWTYPE;
  tgt_order_no TEXT;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('producer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  SELECT *
  INTO l
  FROM order_links
  WHERE id = p_link_id
    AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Link not found or already removed';
  END IF;

  UPDATE order_links
  SET deleted_at = NOW()
  WHERE id = p_link_id;

  SELECT order_no
  INTO tgt_order_no
  FROM orders
  WHERE id = l.target_order_id;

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
    "before"
  )
  VALUES (
    l.source_order_id,
    'removed',
    'link',
    tgt_order_no,
    'Removed ' || l.link_type || ' link',
    actor_id,
    'link.deleted',
    'order_link',
    l.id,
    jsonb_build_object('link_type', l.link_type),
    to_jsonb(l)
  );

  RETURN jsonb_build_object('link_id', l.id, 'deleted', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_order_review_status(
  p_order_id UUID,
  p_next_status TEXT,
  p_override_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  o orders%ROWTYPE;
  prev_status TEXT;
  pending_count INT;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('reviewer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF p_next_status NOT IN ('new', 'in_review', 'reviewed', 'blocked') THEN
    RAISE EXCEPTION 'Invalid review status';
  END IF;

  SELECT *
  INTO o
  FROM orders
  WHERE id = p_order_id
    AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  prev_status := o.review_status;

  IF prev_status = p_next_status THEN
    RETURN jsonb_build_object(
      'order_id', p_order_id,
      'review_status', p_next_status,
      'changed', false
    );
  END IF;

  IF p_next_status = 'reviewed' THEN
    SELECT COUNT(*)
    INTO pending_count
    FROM candidates
    WHERE status = 'pending'
      AND (source_order_id = p_order_id OR target_order_id = p_order_id);

    IF pending_count > 0
       AND NULLIF(TRIM(COALESCE(p_override_reason, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Pending candidates must be resolved or an override reason is required';
    END IF;

    IF o.asset_status <> 'ready' THEN
      RAISE EXCEPTION 'Asset status must be ready before review completion';
    END IF;
  END IF;

  UPDATE orders
  SET review_status = p_next_status,
      reviewed_by = CASE WHEN p_next_status = 'reviewed' THEN actor_id ELSE reviewed_by END,
      reviewed_at = CASE WHEN p_next_status = 'reviewed' THEN NOW() ELSE reviewed_at END,
      updated_at = NOW()
  WHERE id = p_order_id;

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
    p_order_id,
    'updated',
    'order',
    o.order_no,
    'Review status: ' || prev_status || ' -> ' || p_next_status,
    actor_id,
    'order.review_status_changed',
    'order',
    p_order_id,
    jsonb_build_object('override_reason', p_override_reason),
    jsonb_build_object('review_status', prev_status),
    jsonb_build_object('review_status', p_next_status)
  );

  RETURN jsonb_build_object(
    'order_id', p_order_id,
    'review_status', p_next_status,
    'changed', true
  );
END;
$$;

CREATE OR REPLACE VIEW v_orders_with_summary
WITH (security_invoker = true) AS
SELECT
  o.id,
  o.order_no,
  o.title,
  o.status,
  o.created_at,
  o.updated_at,
  o.asset_status,
  o.review_status,
  o.assignee_id,
  o.reviewer_id,
  o.priority,
  o.brand,
  o.season,
  o.category,
  o.channel,
  o.due_at,
  o.reviewed_by,
  o.reviewed_at,
  o.deleted_at,
  o.metadata,
  COALESCE(asset_stats.total_assets, 0) AS total_assets,
  COALESCE(asset_stats.pending_assets, 0) AS pending_assets,
  COALESCE(asset_stats.approved_assets, 0) AS approved_assets,
  COALESCE(asset_stats.needs_update_assets, 0) AS needs_update_assets,
  COALESCE(asset_stats.rejected_assets, 0) AS rejected_assets,
  COALESCE(asset_stats.has_hero, FALSE) AS has_hero_image,
  COALESCE(link_stats.total_links, 0) AS total_links,
  COALESCE(candidate_stats.pending_candidates, 0) AS pending_candidates,
  COALESCE(activity_stats.latest_activity_at, o.updated_at) AS latest_activity_at
FROM orders o
LEFT JOIN LATERAL (
  SELECT
    COUNT(*) AS total_assets,
    COUNT(*) FILTER (WHERE review_status = 'pending') AS pending_assets,
    COUNT(*) FILTER (WHERE review_status = 'approved') AS approved_assets,
    COUNT(*) FILTER (WHERE review_status = 'needs_update') AS needs_update_assets,
    COUNT(*) FILTER (WHERE review_status = 'rejected') AS rejected_assets,
    BOOL_OR(is_hero) AS has_hero
  FROM image_assets ia
  WHERE ia.order_id = o.id
    AND ia.deleted_at IS NULL
) asset_stats ON TRUE
LEFT JOIN LATERAL (
  SELECT COUNT(*) AS total_links
  FROM order_links ol
  WHERE ol.deleted_at IS NULL
    AND (ol.source_order_id = o.id OR ol.target_order_id = o.id)
) link_stats ON TRUE
LEFT JOIN LATERAL (
  SELECT COUNT(*) AS pending_candidates
  FROM candidates c
  WHERE c.status = 'pending'
    AND (c.source_order_id = o.id OR c.target_order_id = o.id)
) candidate_stats ON TRUE
LEFT JOIN LATERAL (
  SELECT MAX(created_at) AS latest_activity_at
  FROM audit_logs al
  WHERE al.order_id = o.id
) activity_stats ON TRUE
WHERE o.deleted_at IS NULL;

REVOKE EXECUTE ON FUNCTION public.submit_asset_review(UUID, TEXT, UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.resolve_candidate(UUID, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.create_link_with_audit(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.remove_link_with_audit(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.transition_order_review_status(UUID, TEXT, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.submit_asset_review(UUID, TEXT, UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_candidate(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_link_with_audit(UUID, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_link_with_audit(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_order_review_status(UUID, TEXT, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
