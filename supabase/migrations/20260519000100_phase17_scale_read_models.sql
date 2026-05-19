-- Phase 17: scale-oriented read models and indexes.

CREATE OR REPLACE VIEW public.v_orders_with_summary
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
  COALESCE(activity_stats.latest_activity_at, o.updated_at) AS latest_activity_at,
  o.tenant_id,
  assignee.email AS assignee_email,
  assignee.display_name AS assignee_display_name,
  assignee.role AS assignee_role,
  assignee.avatar_url AS assignee_avatar_url,
  reviewer.email AS reviewer_email,
  reviewer.display_name AS reviewer_display_name,
  reviewer.role AS reviewer_role,
  reviewer.avatar_url AS reviewer_avatar_url
FROM public.orders o
LEFT JOIN public.profiles assignee ON assignee.id = o.assignee_id
LEFT JOIN public.profiles reviewer ON reviewer.id = o.reviewer_id
LEFT JOIN LATERAL (
  SELECT
    COUNT(*) AS total_assets,
    COUNT(*) FILTER (WHERE review_status = 'pending') AS pending_assets,
    COUNT(*) FILTER (WHERE review_status = 'approved') AS approved_assets,
    COUNT(*) FILTER (WHERE review_status = 'needs_update') AS needs_update_assets,
    COUNT(*) FILTER (WHERE review_status = 'rejected') AS rejected_assets,
    BOOL_OR(is_hero) AS has_hero
  FROM public.image_assets ia
  WHERE ia.order_id = o.id
    AND ia.deleted_at IS NULL
) asset_stats ON TRUE
LEFT JOIN LATERAL (
  SELECT COUNT(*) AS total_links
  FROM public.order_links ol
  WHERE ol.deleted_at IS NULL
    AND (ol.source_order_id = o.id OR ol.target_order_id = o.id)
) link_stats ON TRUE
LEFT JOIN LATERAL (
  SELECT COUNT(*) AS pending_candidates
  FROM public.candidates c
  WHERE c.status = 'pending'
    AND (c.source_order_id = o.id OR c.target_order_id = o.id)
) candidate_stats ON TRUE
LEFT JOIN LATERAL (
  SELECT MAX(created_at) AS latest_activity_at
  FROM public.audit_logs al
  WHERE al.order_id = o.id
) activity_stats ON TRUE
WHERE o.deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_orders_tenant_status_updated
ON public.orders(tenant_id, status, updated_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_orders_tenant_review_updated
ON public.orders(tenant_id, review_status, updated_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_orders_tenant_asset_updated
ON public.orders(tenant_id, asset_status, updated_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_orders_tenant_latest_activity_fallback
ON public.orders(tenant_id, updated_at DESC, id)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_image_assets_order_review_uploaded
ON public.image_assets(order_id, review_status, uploaded_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_image_assets_order_role_uploaded
ON public.image_assets(order_id, asset_role, uploaded_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_order_type_created
ON public.audit_logs(order_id, entry_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_order_actor_created
ON public.audit_logs(order_id, actor_user_id, created_at DESC)
WHERE actor_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_order_event_created
ON public.audit_logs(order_id, event_name, created_at DESC)
WHERE event_name IS NOT NULL;

NOTIFY pgrst, 'reload schema';
