-- V2 Phase 1: review and candidate RPCs.

CREATE OR REPLACE FUNCTION public.recalculate_order_asset_status(p_order_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  next_status TEXT;
BEGIN
  SELECT
    CASE
      WHEN NOT EXISTS (
        SELECT 1
        FROM image_assets
        WHERE order_id = p_order_id
          AND deleted_at IS NULL
      ) THEN 'missing'
      WHEN EXISTS (
        SELECT 1
        FROM image_assets
        WHERE order_id = p_order_id
          AND deleted_at IS NULL
          AND is_hero = TRUE
          AND review_status = 'approved'
      )
      AND NOT EXISTS (
        SELECT 1
        FROM image_assets
        WHERE order_id = p_order_id
          AND deleted_at IS NULL
          AND review_status IN ('rejected', 'needs_update')
      ) THEN 'ready'
      ELSE 'partial'
    END
  INTO next_status;

  UPDATE orders
  SET asset_status = next_status,
      updated_at = NOW()
  WHERE id = p_order_id;

  RETURN next_status;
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
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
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

REVOKE EXECUTE ON FUNCTION public.recalculate_order_asset_status(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.submit_asset_review(UUID, TEXT, UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.resolve_candidate(UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.submit_asset_review(UUID, TEXT, UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_candidate(UUID, TEXT) TO authenticated;

