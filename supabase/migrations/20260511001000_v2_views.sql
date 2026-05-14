-- V2 Phase 1: read models for list, asset, and activity pages.

CREATE OR REPLACE VIEW v_orders_with_summary
WITH (security_invoker = true) AS
SELECT
  o.*,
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
    AND c.source_order_id = o.id
) candidate_stats ON TRUE
LEFT JOIN LATERAL (
  SELECT MAX(created_at) AS latest_activity_at
  FROM audit_logs al
  WHERE al.order_id = o.id
) activity_stats ON TRUE
WHERE o.deleted_at IS NULL;

CREATE OR REPLACE VIEW v_image_assets_with_latest_review
WITH (security_invoker = true) AS
SELECT
  ia.*,
  (
    SELECT to_jsonb(ar)
    FROM asset_reviews ar
    WHERE ar.asset_id = ia.id
    ORDER BY ar.created_at DESC
    LIMIT 1
  ) AS latest_review
FROM image_assets ia
WHERE ia.deleted_at IS NULL;

CREATE OR REPLACE VIEW v_audit_logs_enriched
WITH (security_invoker = true) AS
SELECT
  al.*,
  p.display_name AS actor_name,
  p.avatar_url AS actor_avatar_url,
  p.role AS actor_role,
  o.order_no,
  o.title AS order_title
FROM audit_logs al
LEFT JOIN profiles p ON p.id = al.actor_user_id
LEFT JOIN orders o ON o.id = al.order_id;
