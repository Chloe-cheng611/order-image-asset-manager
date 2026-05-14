-- Phase 4: asset hero selection and review workflow.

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
      ) THEN 'missing'
      WHEN EXISTS (
        SELECT 1
        FROM image_assets
        WHERE order_id = p_order_id
          AND is_hero = TRUE
          AND review_status = 'approved'
      )
      AND NOT EXISTS (
        SELECT 1
        FROM image_assets
        WHERE order_id = p_order_id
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

CREATE OR REPLACE FUNCTION public.set_hero_image(p_asset_id UUID)
RETURNS TABLE (
  asset_id UUID,
  order_id UUID,
  order_no TEXT,
  audit_log_id UUID,
  asset_status TEXT,
  audit_details TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  target_order_id UUID;
  target_order_no TEXT;
  target_filename TEXT;
  next_status TEXT;
  inserted_audit_id UUID;
  details TEXT;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT ia.order_id, o.order_no, ia.filename
  INTO target_order_id, target_order_no, target_filename
  FROM image_assets ia
  JOIN orders o ON o.id = ia.order_id
  WHERE ia.id = p_asset_id
  FOR UPDATE OF ia;

  IF target_order_id IS NULL THEN
    RAISE EXCEPTION 'Asset not found';
  END IF;

  UPDATE image_assets
  SET is_hero = FALSE
  WHERE order_id = target_order_id
    AND is_hero = TRUE
    AND id <> p_asset_id;

  UPDATE image_assets
  SET is_hero = TRUE,
      asset_role = 'hero'
  WHERE id = p_asset_id;

  next_status := public.recalculate_order_asset_status(target_order_id);
  details := 'Set hero image: ' || target_filename;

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
    target_order_id,
    'updated',
    'asset',
    target_order_no,
    details,
    actor_id,
    'asset.hero_set',
    'image_asset',
    p_asset_id,
    jsonb_build_object(
      'filename', target_filename,
      'is_hero', TRUE,
      'asset_role', 'hero'
    )
  )
  RETURNING id INTO inserted_audit_id;

  RETURN QUERY
  SELECT p_asset_id, target_order_id, target_order_no, inserted_audit_id, next_status, details;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_image_asset(p_asset_id UUID, p_status TEXT)
RETURNS TABLE (
  asset_id UUID,
  order_id UUID,
  order_no TEXT,
  audit_log_id UUID,
  asset_status TEXT,
  audit_details TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  target_order_id UUID;
  target_order_no TEXT;
  target_filename TEXT;
  next_status TEXT;
  inserted_audit_id UUID;
  details TEXT;
  event_name TEXT;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_status NOT IN ('approved', 'rejected', 'needs_update') THEN
    RAISE EXCEPTION 'Invalid review status';
  END IF;

  SELECT ia.order_id, o.order_no, ia.filename
  INTO target_order_id, target_order_no, target_filename
  FROM image_assets ia
  JOIN orders o ON o.id = ia.order_id
  WHERE ia.id = p_asset_id
  FOR UPDATE OF ia;

  IF target_order_id IS NULL THEN
    RAISE EXCEPTION 'Asset not found';
  END IF;

  UPDATE image_assets
  SET review_status = p_status,
      reviewed_by = actor_id,
      reviewed_at = NOW()
  WHERE id = p_asset_id;

  next_status := public.recalculate_order_asset_status(target_order_id);
  event_name := 'asset.' || p_status;
  details := 'Marked asset ' || p_status || ': ' || target_filename;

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
    target_order_id,
    'updated',
    'asset',
    target_order_no,
    details,
    actor_id,
    event_name,
    'image_asset',
    p_asset_id,
    jsonb_build_object(
      'filename', target_filename,
      'review_status', p_status
    )
  )
  RETURNING id INTO inserted_audit_id;

  RETURN QUERY
  SELECT p_asset_id, target_order_id, target_order_no, inserted_audit_id, next_status, details;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.recalculate_order_asset_status(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_hero_image(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.review_image_asset(UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.set_hero_image(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_image_asset(UUID, TEXT) TO authenticated;
