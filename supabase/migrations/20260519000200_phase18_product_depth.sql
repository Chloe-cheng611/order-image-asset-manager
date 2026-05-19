-- Phase 18: Asset Studio / Review Queue product depth.
-- Adds persisted review drafts, tenant-scoped rejection templates, saved views,
-- batch asset operations, and a small export quota for portfolio demo safety.

ALTER TABLE public.rejection_reasons
ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS is_system BOOLEAN NOT NULL DEFAULT TRUE,
ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_rejection_reasons_tenant_active
ON public.rejection_reasons(tenant_id, is_active, display_order);

DROP POLICY IF EXISTS rejection_reasons_select ON public.rejection_reasons;
DROP POLICY IF EXISTS rejection_reasons_admin_all ON public.rejection_reasons;
DROP POLICY IF EXISTS rejection_reasons_select_member ON public.rejection_reasons;
DROP POLICY IF EXISTS rejection_reasons_insert_template ON public.rejection_reasons;
DROP POLICY IF EXISTS rejection_reasons_update_template ON public.rejection_reasons;

CREATE POLICY rejection_reasons_select_member
ON public.rejection_reasons FOR SELECT
TO authenticated
USING (
  is_active = TRUE
  AND (
    tenant_id IS NULL
    OR public.can_access_tenant(tenant_id)
  )
);

CREATE POLICY rejection_reasons_insert_template
ON public.rejection_reasons FOR INSERT
TO authenticated
WITH CHECK (
  tenant_id = public.current_tenant_id()
  AND created_by = auth.uid()
  AND is_system = FALSE
  AND public.is_role_in('reviewer', 'manager', 'admin')
);

CREATE POLICY rejection_reasons_update_template
ON public.rejection_reasons FOR UPDATE
TO authenticated
USING (
  tenant_id = public.current_tenant_id()
  AND is_system = FALSE
  AND public.is_role_in('reviewer', 'manager', 'admin')
)
WITH CHECK (
  tenant_id = public.current_tenant_id()
  AND is_system = FALSE
  AND public.is_role_in('reviewer', 'manager', 'admin')
);

CREATE TABLE IF NOT EXISTS public.review_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES public.image_assets(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  judgment TEXT CHECK (judgment IN ('approved', 'needs_update', 'rejected', 'on_hold')),
  reason_id UUID REFERENCES public.rejection_reasons(id) ON DELETE SET NULL,
  reason_text TEXT,
  comment_text TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (asset_id, reviewer_id)
);

DROP TRIGGER IF EXISTS trg_review_drafts_updated_at ON public.review_drafts;
CREATE TRIGGER trg_review_drafts_updated_at
BEFORE UPDATE ON public.review_drafts
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_review_drafts_order_reviewer_updated
ON public.review_drafts(order_id, reviewer_id, updated_at DESC);

ALTER TABLE public.review_drafts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS review_drafts_select_own ON public.review_drafts;
DROP POLICY IF EXISTS review_drafts_insert_own ON public.review_drafts;
DROP POLICY IF EXISTS review_drafts_update_own ON public.review_drafts;
DROP POLICY IF EXISTS review_drafts_delete_own ON public.review_drafts;

CREATE POLICY review_drafts_select_own
ON public.review_drafts FOR SELECT
TO authenticated
USING (reviewer_id = auth.uid() AND public.can_access_order(order_id));

CREATE POLICY review_drafts_insert_own
ON public.review_drafts FOR INSERT
TO authenticated
WITH CHECK (
  reviewer_id = auth.uid()
  AND public.can_access_order(order_id)
  AND public.is_role_in('reviewer', 'manager', 'admin')
);

CREATE POLICY review_drafts_update_own
ON public.review_drafts FOR UPDATE
TO authenticated
USING (
  reviewer_id = auth.uid()
  AND public.can_access_order(order_id)
  AND public.is_role_in('reviewer', 'manager', 'admin')
)
WITH CHECK (
  reviewer_id = auth.uid()
  AND public.can_access_order(order_id)
  AND public.is_role_in('reviewer', 'manager', 'admin')
);

CREATE POLICY review_drafts_delete_own
ON public.review_drafts FOR DELETE
TO authenticated
USING (reviewer_id = auth.uid() AND public.can_access_order(order_id));

CREATE TABLE IF NOT EXISTS public.saved_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('order_list', 'asset_studio', 'activity_log')),
  order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  filters JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_saved_views_updated_at ON public.saved_views;
CREATE TRIGGER trg_saved_views_updated_at
BEFORE UPDATE ON public.saved_views
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_saved_views_user_scope
ON public.saved_views(user_id, scope, updated_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_saved_views_user_scope_order_name
ON public.saved_views(user_id, scope, COALESCE(order_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));

ALTER TABLE public.saved_views ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS saved_views_select_own ON public.saved_views;
DROP POLICY IF EXISTS saved_views_insert_own ON public.saved_views;
DROP POLICY IF EXISTS saved_views_update_own ON public.saved_views;
DROP POLICY IF EXISTS saved_views_delete_own ON public.saved_views;

CREATE POLICY saved_views_select_own
ON public.saved_views FOR SELECT
TO authenticated
USING (user_id = auth.uid() AND public.can_access_tenant(tenant_id));

CREATE POLICY saved_views_insert_own
ON public.saved_views FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND tenant_id = public.current_tenant_id()
  AND public.can_access_tenant(tenant_id)
  AND (order_id IS NULL OR public.can_access_order(order_id))
);

CREATE POLICY saved_views_update_own
ON public.saved_views FOR UPDATE
TO authenticated
USING (user_id = auth.uid() AND public.can_access_tenant(tenant_id))
WITH CHECK (
  user_id = auth.uid()
  AND tenant_id = public.current_tenant_id()
  AND public.can_access_tenant(tenant_id)
  AND (order_id IS NULL OR public.can_access_order(order_id))
);

CREATE POLICY saved_views_delete_own
ON public.saved_views FOR DELETE
TO authenticated
USING (user_id = auth.uid() AND public.can_access_tenant(tenant_id));

UPDATE public.tenants
SET demo_limits = demo_limits || jsonb_build_object('export_per_day', 20)
WHERE is_demo = TRUE;

CREATE OR REPLACE FUNCTION public.demo_quota_limit_key(p_action TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_action
    WHEN 'asset.upload' THEN 'upload_per_day'
    WHEN 'asset.upload_bytes' THEN 'upload_bytes_per_day'
    WHEN 'asset.update_metadata' THEN 'asset_metadata_per_day'
    WHEN 'asset.set_hero' THEN 'hero_mutation_per_day'
    WHEN 'asset.review' THEN 'review_per_day'
    WHEN 'review.submit' THEN 'review_per_day'
    WHEN 'link.mutate' THEN 'link_mutation_per_day'
    WHEN 'candidate.resolve' THEN 'candidate_mutation_per_day'
    WHEN 'order.mutate' THEN 'order_mutation_per_day'
    WHEN 'asset.delete' THEN 'asset_delete_per_day'
    WHEN 'export.read' THEN 'export_per_day'
    ELSE p_action || '_per_day'
  END;
$$;

CREATE OR REPLACE FUNCTION public.assert_demo_quota_for_current_tenant(
  p_action TEXT,
  p_weight INT DEFAULT 1,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tenant_id UUID := public.current_tenant_id();
BEGIN
  IF tenant_id IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;

  RETURN public.assert_demo_quota(tenant_id, p_action, p_weight, p_metadata);
END;
$$;

CREATE OR REPLACE FUNCTION public.batch_update_image_assets(
  p_asset_ids UUID[],
  p_asset_role TEXT DEFAULT NULL,
  p_add_tags TEXT[] DEFAULT '{}'::TEXT[],
  p_remove_tags TEXT[] DEFAULT '{}'::TEXT[],
  p_review_status TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  clean_asset_ids UUID[];
  clean_add_tags TEXT[];
  clean_remove_tags TEXT[];
  target_order_id UUID;
  target_order_no TEXT;
  found_count INT;
  order_count INT;
  next_asset_status TEXT;
  details_text TEXT;
  updated_ids UUID[];
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('designer', 'reviewer', 'producer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  SELECT COALESCE(array_agg(DISTINCT id), '{}'::UUID[])
  INTO clean_asset_ids
  FROM unnest(COALESCE(p_asset_ids, '{}'::UUID[])) AS ids(id)
  WHERE id IS NOT NULL;

  IF COALESCE(array_length(clean_asset_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'No assets selected';
  END IF;

  IF p_asset_role IS NOT NULL AND p_asset_role NOT IN ('hero', 'detail', 'lifestyle', 'reference') THEN
    RAISE EXCEPTION 'Invalid asset role';
  END IF;

  IF p_review_status IS NOT NULL AND p_review_status NOT IN ('pending', 'approved', 'needs_update', 'rejected') THEN
    RAISE EXCEPTION 'Invalid review status';
  END IF;

  SELECT
    COUNT(*),
    COUNT(DISTINCT ia.order_id),
    MIN(ia.order_id)
  INTO found_count, order_count, target_order_id
  FROM public.image_assets ia
  WHERE ia.id = ANY(clean_asset_ids)
    AND ia.deleted_at IS NULL
    AND public.can_access_order(ia.order_id);

  IF found_count <> array_length(clean_asset_ids, 1) THEN
    RAISE EXCEPTION 'One or more assets were not found';
  END IF;

  IF order_count <> 1 THEN
    RAISE EXCEPTION 'Batch asset updates must stay within one order';
  END IF;

  SELECT order_no
  INTO target_order_no
  FROM public.orders
  WHERE id = target_order_id;

  SELECT COALESCE(array_agg(DISTINCT tag), '{}'::TEXT[])
  INTO clean_add_tags
  FROM (
    SELECT NULLIF(trim(tag), '') AS tag
    FROM unnest(COALESCE(p_add_tags, '{}'::TEXT[])) AS raw(tag)
  ) s
  WHERE tag IS NOT NULL;

  SELECT COALESCE(array_agg(DISTINCT tag), '{}'::TEXT[])
  INTO clean_remove_tags
  FROM (
    SELECT NULLIF(trim(tag), '') AS tag
    FROM unnest(COALESCE(p_remove_tags, '{}'::TEXT[])) AS raw(tag)
  ) s
  WHERE tag IS NOT NULL;

  details_text := concat_ws(
    ', ',
    CASE WHEN p_asset_role IS NOT NULL THEN 'role=' || p_asset_role END,
    CASE WHEN COALESCE(array_length(clean_add_tags, 1), 0) > 0 THEN 'add_tags=' || array_to_string(clean_add_tags, '|') END,
    CASE WHEN COALESCE(array_length(clean_remove_tags, 1), 0) > 0 THEN 'remove_tags=' || array_to_string(clean_remove_tags, '|') END,
    CASE WHEN p_review_status IS NOT NULL THEN 'review_status=' || p_review_status END
  );

  IF NULLIF(details_text, '') IS NULL THEN
    details_text := 'batch metadata touch';
  END IF;

  WITH previous AS (
    SELECT *
    FROM public.image_assets ia
    WHERE ia.id = ANY(clean_asset_ids)
      AND ia.deleted_at IS NULL
    FOR UPDATE
  ),
  updated AS (
    UPDATE public.image_assets ia
    SET
      asset_role = CASE
        WHEN p_asset_role IS NULL OR ia.is_hero = TRUE THEN ia.asset_role
        ELSE p_asset_role
      END,
      tags = (
        SELECT COALESCE(array_agg(tag ORDER BY tag), '{}'::TEXT[])
        FROM (
          SELECT DISTINCT tag
          FROM unnest(COALESCE(ia.tags, '{}'::TEXT[]) || clean_add_tags) AS raw(tag)
          WHERE tag <> ALL(clean_remove_tags)
            AND NULLIF(trim(tag), '') IS NOT NULL
          LIMIT 12
        ) normalized_tags
      ),
      review_status = COALESCE(p_review_status, ia.review_status),
      reviewed_by = CASE WHEN p_review_status = 'pending' THEN NULL ELSE ia.reviewed_by END,
      reviewed_at = CASE WHEN p_review_status = 'pending' THEN NULL ELSE ia.reviewed_at END
    FROM previous p
    WHERE ia.id = p.id
    RETURNING
      ia.id,
      ia.order_id,
      ia.filename,
      p.asset_role AS before_role,
      p.tags AS before_tags,
      p.review_status AS before_review_status,
      ia.asset_role AS after_role,
      ia.tags AS after_tags,
      ia.review_status AS after_review_status
  ),
  audit_rows AS (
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
      "before",
      "after"
    )
    SELECT
      u.order_id,
      'updated',
      CASE
        WHEN p_review_status IS NOT NULL THEN 'review'
        WHEN COALESCE(array_length(clean_add_tags, 1), 0) > 0 OR COALESCE(array_length(clean_remove_tags, 1), 0) > 0 THEN 'tag'
        ELSE 'asset'
      END,
      target_order_no,
      'Batch asset update: ' || details_text || ' (' || u.filename || ')',
      actor_id,
      CASE
        WHEN p_review_status IS NOT NULL THEN 'asset.review_queued'
        WHEN COALESCE(array_length(clean_add_tags, 1), 0) > 0 OR COALESCE(array_length(clean_remove_tags, 1), 0) > 0 THEN 'asset.tags_batch_updated'
        ELSE 'asset.batch_updated'
      END,
      'image_asset',
      u.id,
      jsonb_build_object(
        'batch_size', array_length(clean_asset_ids, 1),
        'asset_role', p_asset_role,
        'add_tags', clean_add_tags,
        'remove_tags', clean_remove_tags,
        'review_status', p_review_status
      ),
      jsonb_build_object(
        'asset_role', u.before_role,
        'tags', u.before_tags,
        'review_status', u.before_review_status
      ),
      jsonb_build_object(
        'asset_role', u.after_role,
        'tags', u.after_tags,
        'review_status', u.after_review_status
      )
    FROM updated u
    RETURNING entity_id
  )
  SELECT COALESCE(array_agg(entity_id), '{}'::UUID[])
  INTO updated_ids
  FROM audit_rows;

  next_asset_status := public.recalculate_order_asset_status(target_order_id);

  RETURN jsonb_build_object(
    'updated_count', COALESCE(array_length(updated_ids, 1), 0),
    'asset_ids', updated_ids,
    'order_id', target_order_id,
    'order_no', target_order_no,
    'asset_status', next_asset_status
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.save_review_draft(
  p_asset_id UUID,
  p_judgment TEXT DEFAULT NULL,
  p_reason_id UUID DEFAULT NULL,
  p_reason_text TEXT DEFAULT NULL,
  p_comment_text TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  target_order_id UUID;
  inserted_id UUID;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('reviewer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF p_judgment IS NOT NULL AND p_judgment NOT IN ('approved', 'needs_update', 'rejected', 'on_hold') THEN
    RAISE EXCEPTION 'Invalid review judgment';
  END IF;

  SELECT order_id
  INTO target_order_id
  FROM public.image_assets
  WHERE id = p_asset_id
    AND deleted_at IS NULL;

  IF target_order_id IS NULL OR NOT public.can_access_order(target_order_id) THEN
    RAISE EXCEPTION 'Asset not found';
  END IF;

  INSERT INTO public.review_drafts (
    asset_id,
    order_id,
    reviewer_id,
    judgment,
    reason_id,
    reason_text,
    comment_text
  )
  VALUES (
    p_asset_id,
    target_order_id,
    actor_id,
    p_judgment,
    p_reason_id,
    NULLIF(trim(COALESCE(p_reason_text, '')), ''),
    NULLIF(trim(COALESCE(p_comment_text, '')), '')
  )
  ON CONFLICT (asset_id, reviewer_id)
  DO UPDATE SET
    judgment = EXCLUDED.judgment,
    reason_id = EXCLUDED.reason_id,
    reason_text = EXCLUDED.reason_text,
    comment_text = EXCLUDED.comment_text,
    updated_at = NOW()
  RETURNING id INTO inserted_id;

  RETURN inserted_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_rejection_reason_template(
  p_label_ja TEXT,
  p_label_en TEXT DEFAULT NULL,
  p_description_ja TEXT DEFAULT NULL,
  p_severity TEXT DEFAULT 'major'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  actor_tenant_id UUID := public.current_tenant_id();
  inserted_id UUID;
  next_order INT;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF actor_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;

  IF NOT public.is_role_in('reviewer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF NULLIF(trim(COALESCE(p_label_ja, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Template label is required';
  END IF;

  IF p_severity NOT IN ('minor', 'major', 'blocker') THEN
    RAISE EXCEPTION 'Invalid severity';
  END IF;

  SELECT COALESCE(MAX(display_order), 100) + 10
  INTO next_order
  FROM public.rejection_reasons
  WHERE public.rejection_reasons.tenant_id = actor_tenant_id
     OR public.rejection_reasons.tenant_id IS NULL;

  INSERT INTO public.rejection_reasons (
    code,
    label_ja,
    label_en,
    description_ja,
    description_en,
    severity,
    display_order,
    is_active,
    tenant_id,
    is_system,
    created_by
  )
  VALUES (
    'CUSTOM_' || upper(substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 12)),
    trim(p_label_ja),
    COALESCE(NULLIF(trim(COALESCE(p_label_en, '')), ''), trim(p_label_ja)),
    NULLIF(trim(COALESCE(p_description_ja, '')), ''),
    NULLIF(trim(COALESCE(p_description_ja, '')), ''),
    p_severity,
    next_order,
    TRUE,
    actor_tenant_id,
    FALSE,
    actor_id
  )
  RETURNING id INTO inserted_id;

  RETURN inserted_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_rejection_reason_template_active(
  p_reason_id UUID,
  p_is_active BOOLEAN
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  actor_tenant_id UUID := public.current_tenant_id();
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_role_in('reviewer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  UPDATE public.rejection_reasons
  SET is_active = p_is_active,
      updated_at = NOW()
  WHERE id = p_reason_id
    AND tenant_id = actor_tenant_id
    AND is_system = FALSE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Template not found';
  END IF;

  RETURN p_reason_id;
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

REVOKE EXECUTE ON FUNCTION public.batch_update_image_assets(UUID[], TEXT, TEXT[], TEXT[], TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.save_review_draft(UUID, TEXT, UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.create_rejection_reason_template(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_rejection_reason_template_active(UUID, BOOLEAN) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.assert_demo_quota_for_current_tenant(TEXT, INT, JSONB) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.batch_update_image_assets(UUID[], TEXT, TEXT[], TEXT[], TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_review_draft(UUID, TEXT, UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_rejection_reason_template(TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_rejection_reason_template_active(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.assert_demo_quota_for_current_tenant(TEXT, INT, JSONB) TO authenticated;
