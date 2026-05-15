-- Portfolio Demo Guard: tenant boundary, demo tenant metadata, and quota guard.

CREATE TABLE IF NOT EXISTS public.tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  name TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'normal' CHECK (mode IN ('normal', 'read_only', 'closed')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  demo_limits JSONB NOT NULL DEFAULT '{}'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_tenants_updated_at ON public.tenants;
CREATE TRIGGER trg_tenants_updated_at
BEFORE UPDATE ON public.tenants
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.tenant_members (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'viewer'
    CHECK (role IN ('viewer', 'designer', 'reviewer', 'producer', 'manager', 'admin')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, user_id)
);

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id),
ADD COLUMN IF NOT EXISTS is_demo_user BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id);

DO $$
DECLARE
  demo_tenant_id UUID := '00000000-0000-4000-8000-000000000001';
  default_tenant_id UUID := '00000000-0000-4000-8000-000000000000';
BEGIN
  INSERT INTO public.tenants (id, slug, name, mode, is_demo, demo_limits, metadata)
  VALUES
    (
      default_tenant_id,
      'owner',
      'Owner Workspace',
      'normal',
      FALSE,
      '{}'::jsonb,
      jsonb_build_object('source', 'portfolio_demo_guard')
    ),
    (
      demo_tenant_id,
      'portfolio-demo',
      'Portfolio Demo Workspace',
      'normal',
      TRUE,
      jsonb_build_object(
        'upload_per_day', 5,
        'upload_bytes_per_day', 20971520,
        'upload_file_bytes', 3145728,
        'review_per_day', 50,
        'link_mutation_per_day', 30,
        'candidate_mutation_per_day', 30,
        'asset_metadata_per_day', 50,
        'hero_mutation_per_day', 20,
        'order_mutation_per_day', 3,
        'asset_delete_per_day', 0
      ),
      jsonb_build_object(
        'source', 'portfolio_demo_guard',
        'reset_policy', 'daily'
      )
    )
  ON CONFLICT (id) DO UPDATE
  SET
    slug = EXCLUDED.slug,
    name = EXCLUDED.name,
    is_demo = EXCLUDED.is_demo,
    demo_limits = CASE
      WHEN public.tenants.is_demo THEN public.tenants.demo_limits || EXCLUDED.demo_limits
      ELSE public.tenants.demo_limits
    END,
    metadata = public.tenants.metadata || EXCLUDED.metadata;

  UPDATE public.profiles
  SET tenant_id = COALESCE(tenant_id, demo_tenant_id)
  WHERE tenant_id IS NULL;

  UPDATE public.orders
  SET
    tenant_id = COALESCE(tenant_id, demo_tenant_id),
    metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('portfolio_demo_seed', TRUE)
  WHERE tenant_id IS NULL;

  INSERT INTO public.tenant_members (tenant_id, user_id, role, is_active)
  SELECT
    COALESCE(p.tenant_id, demo_tenant_id),
    p.id,
    CASE WHEN p.role = 'admin' THEN 'admin' ELSE p.role END,
    p.is_active
  FROM public.profiles p
  ON CONFLICT (tenant_id, user_id) DO UPDATE
  SET role = EXCLUDED.role,
      is_active = EXCLUDED.is_active;

  UPDATE public.image_assets ia
  SET metadata = COALESCE(ia.metadata, '{}'::jsonb) || jsonb_build_object('portfolio_demo_seed', TRUE)
  FROM public.orders o
  WHERE ia.order_id = o.id
    AND o.tenant_id = demo_tenant_id
    AND COALESCE(ia.metadata->>'portfolio_demo_seed', 'false') <> 'true';

  UPDATE public.order_links ol
  SET metadata = COALESCE(ol.metadata, '{}'::jsonb) || jsonb_build_object('portfolio_demo_seed', TRUE)
  FROM public.orders o
  WHERE ol.source_order_id = o.id
    AND o.tenant_id = demo_tenant_id
    AND COALESCE(ol.metadata->>'portfolio_demo_seed', 'false') <> 'true';

  UPDATE public.candidates c
  SET metadata = COALESCE(c.metadata, '{}'::jsonb) || jsonb_build_object('portfolio_demo_seed', TRUE)
  FROM public.orders o
  WHERE c.source_order_id = o.id
    AND o.tenant_id = demo_tenant_id
    AND COALESCE(c.metadata->>'portfolio_demo_seed', 'false') <> 'true';

  UPDATE public.audit_logs al
  SET metadata = COALESCE(al.metadata, '{}'::jsonb) || jsonb_build_object('portfolio_demo_seed', TRUE)
  FROM public.orders o
  WHERE al.order_id = o.id
    AND o.tenant_id = demo_tenant_id
    AND COALESCE(al.metadata->>'portfolio_demo_seed', 'false') <> 'true';
END;
$$;

ALTER TABLE public.profiles
ALTER COLUMN tenant_id SET NOT NULL;

ALTER TABLE public.orders
ALTER COLUMN tenant_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_tenant ON public.profiles(tenant_id);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_active ON public.orders(tenant_id, updated_at DESC)
WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tenant_members_user_active ON public.tenant_members(user_id, tenant_id)
WHERE is_active = TRUE;

CREATE OR REPLACE FUNCTION public.current_tenant_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.tenant_id
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.is_active = TRUE;
$$;

CREATE OR REPLACE FUNCTION public.can_access_tenant(p_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.tenant_id = p_tenant_id
      AND tm.user_id = auth.uid()
      AND tm.is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_order(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = p_order_id
      AND public.can_access_tenant(o.tenant_id)
      AND o.deleted_at IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION public.is_demo_tenant(p_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT t.is_demo
    FROM public.tenants t
    WHERE t.id = p_tenant_id
  ), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_demo_order(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT t.is_demo
    FROM public.orders o
    JOIN public.tenants t ON t.id = o.tenant_id
    WHERE o.id = p_order_id
  ), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  default_tenant_id UUID := '00000000-0000-4000-8000-000000000000';
BEGIN
  INSERT INTO public.profiles (id, email, display_name, tenant_id)
  VALUES (
    NEW.id,
    NULLIF(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(COALESCE(NEW.email, 'user'), '@', 1)),
    default_tenant_id
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.tenant_members (tenant_id, user_id, role, is_active)
  VALUES (default_tenant_id, NEW.id, 'designer', TRUE)
  ON CONFLICT (tenant_id, user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.demo_quota_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  weight INT NOT NULL DEFAULT 1 CHECK (weight > 0),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_demo_quota_events_scope
ON public.demo_quota_events(tenant_id, user_id, action, created_at DESC);

CREATE TABLE IF NOT EXISTS public.demo_reset_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'started' CHECK (status IN ('started', 'completed', 'failed')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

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
    ELSE p_action || '_per_day'
  END;
$$;

CREATE OR REPLACE FUNCTION public.demo_quota_daily_limit(p_tenant_id UUID, p_action TEXT)
RETURNS INT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NULLIF(t.demo_limits->>public.demo_quota_limit_key(p_action), '')::INT
  FROM public.tenants t
  WHERE t.id = p_tenant_id;
$$;

CREATE OR REPLACE FUNCTION public.assert_demo_quota(
  p_tenant_id UUID,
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
  actor_id UUID := auth.uid();
  tenant_row public.tenants%ROWTYPE;
  limit_value INT;
  used_value INT;
  limit_key TEXT := public.demo_quota_limit_key(p_action);
  today_start TIMESTAMPTZ := date_trunc('day', NOW());
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
  INTO tenant_row
  FROM public.tenants
  WHERE id = p_tenant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;

  IF NOT public.can_access_tenant(p_tenant_id) THEN
    RAISE EXCEPTION 'Tenant access denied';
  END IF;

  IF tenant_row.mode = 'closed' THEN
    RAISE EXCEPTION 'Demo workspace is temporarily closed';
  END IF;

  IF tenant_row.is_demo AND tenant_row.mode = 'read_only' THEN
    RAISE EXCEPTION 'Demo workspace is in read-only mode';
  END IF;

  IF NOT tenant_row.is_demo THEN
    RETURN jsonb_build_object('ok', TRUE, 'demo', FALSE);
  END IF;

  limit_value := NULLIF(tenant_row.demo_limits->>limit_key, '')::INT;

  IF limit_value IS NULL THEN
    RETURN jsonb_build_object('ok', TRUE, 'demo', TRUE, 'limit_key', limit_key, 'limit', NULL);
  END IF;

  IF p_weight > limit_value THEN
    RAISE EXCEPTION 'Demo quota exceeded: %', limit_key;
  END IF;

  SELECT COALESCE(SUM(weight), 0)
  INTO used_value
  FROM public.demo_quota_events
  WHERE tenant_id = p_tenant_id
    AND user_id = actor_id
    AND action = p_action
    AND created_at >= today_start;

  IF used_value + p_weight > limit_value THEN
    RAISE EXCEPTION 'Demo quota exceeded: %', limit_key;
  END IF;

  INSERT INTO public.demo_quota_events (tenant_id, user_id, action, weight, metadata)
  VALUES (p_tenant_id, actor_id, p_action, p_weight, COALESCE(p_metadata, '{}'::jsonb));

  RETURN jsonb_build_object(
    'ok', TRUE,
    'demo', TRUE,
    'limit_key', limit_key,
    'limit', limit_value,
    'used', used_value + p_weight,
    'remaining', GREATEST(limit_value - used_value - p_weight, 0)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.assert_demo_quota_for_order(
  p_order_id UUID,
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
  target_tenant_id UUID;
BEGIN
  SELECT tenant_id
  INTO target_tenant_id
  FROM public.orders
  WHERE id = p_order_id
    AND deleted_at IS NULL;

  IF target_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  RETURN public.assert_demo_quota(target_tenant_id, p_action, p_weight, p_metadata);
END;
$$;

CREATE OR REPLACE FUNCTION public.assert_demo_upload_file_size_for_order(
  p_order_id UUID,
  p_size_bytes INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_tenant_id UUID;
  file_limit INT;
BEGIN
  SELECT tenant_id
  INTO target_tenant_id
  FROM public.orders
  WHERE id = p_order_id
    AND deleted_at IS NULL;

  IF target_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF NOT public.is_demo_tenant(target_tenant_id) THEN
    RETURN jsonb_build_object('ok', TRUE, 'demo', FALSE);
  END IF;

  SELECT NULLIF(demo_limits->>'upload_file_bytes', '')::INT
  INTO file_limit
  FROM public.tenants
  WHERE id = target_tenant_id;

  IF file_limit IS NOT NULL AND p_size_bytes > file_limit THEN
    RAISE EXCEPTION 'Demo upload file is too large';
  END IF;

  RETURN jsonb_build_object('ok', TRUE, 'demo', TRUE, 'limit', file_limit);
END;
$$;

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_quota_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_reset_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenants_select_member ON public.tenants;
DROP POLICY IF EXISTS tenants_admin_all ON public.tenants;
CREATE POLICY tenants_select_member
ON public.tenants FOR SELECT
TO authenticated
USING (public.can_access_tenant(id));

CREATE POLICY tenants_admin_all
ON public.tenants FOR ALL
TO authenticated
USING (public.is_role_in('admin'))
WITH CHECK (public.is_role_in('admin'));

DROP POLICY IF EXISTS tenant_members_select_self ON public.tenant_members;
DROP POLICY IF EXISTS tenant_members_admin_all ON public.tenant_members;
CREATE POLICY tenant_members_select_self
ON public.tenant_members FOR SELECT
TO authenticated
USING (user_id = auth.uid() OR public.is_role_in('admin'));

CREATE POLICY tenant_members_admin_all
ON public.tenant_members FOR ALL
TO authenticated
USING (public.is_role_in('admin'))
WITH CHECK (public.is_role_in('admin'));

DROP POLICY IF EXISTS demo_quota_events_select_self ON public.demo_quota_events;
DROP POLICY IF EXISTS demo_quota_events_insert_rpc ON public.demo_quota_events;
DROP POLICY IF EXISTS demo_quota_events_admin_all ON public.demo_quota_events;
CREATE POLICY demo_quota_events_select_self
ON public.demo_quota_events FOR SELECT
TO authenticated
USING (user_id = auth.uid() OR public.is_role_in('admin'));

CREATE POLICY demo_quota_events_insert_rpc
ON public.demo_quota_events FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid() AND public.can_access_tenant(tenant_id));

CREATE POLICY demo_quota_events_admin_all
ON public.demo_quota_events FOR ALL
TO authenticated
USING (public.is_role_in('admin'))
WITH CHECK (public.is_role_in('admin'));

DROP POLICY IF EXISTS demo_reset_runs_select_member ON public.demo_reset_runs;
DROP POLICY IF EXISTS demo_reset_runs_admin_all ON public.demo_reset_runs;
CREATE POLICY demo_reset_runs_select_member
ON public.demo_reset_runs FOR SELECT
TO authenticated
USING (public.can_access_tenant(tenant_id));

CREATE POLICY demo_reset_runs_admin_all
ON public.demo_reset_runs FOR ALL
TO authenticated
USING (public.is_role_in('admin'))
WITH CHECK (public.is_role_in('admin'));

DROP POLICY IF EXISTS "Public can read orders" ON public.orders;
DROP POLICY IF EXISTS orders_select_member ON public.orders;
DROP POLICY IF EXISTS orders_insert_member ON public.orders;
DROP POLICY IF EXISTS orders_update_member ON public.orders;
DROP POLICY IF EXISTS orders_delete_manager ON public.orders;

CREATE POLICY orders_select_member
ON public.orders FOR SELECT
TO authenticated
USING (public.can_access_tenant(tenant_id) AND deleted_at IS NULL);

CREATE POLICY orders_insert_member
ON public.orders FOR INSERT
TO authenticated
WITH CHECK (public.can_access_tenant(tenant_id));

CREATE POLICY orders_update_member
ON public.orders FOR UPDATE
TO authenticated
USING (public.can_access_tenant(tenant_id))
WITH CHECK (public.can_access_tenant(tenant_id));

CREATE POLICY orders_delete_manager
ON public.orders FOR DELETE
TO authenticated
USING (public.can_access_tenant(tenant_id) AND public.is_role_in('manager', 'admin'));

DROP POLICY IF EXISTS "Public can read image assets" ON public.image_assets;
DROP POLICY IF EXISTS "Authenticated can read image assets" ON public.image_assets;
DROP POLICY IF EXISTS "Authenticated can insert image assets" ON public.image_assets;
DROP POLICY IF EXISTS "Authenticated can update image assets" ON public.image_assets;
DROP POLICY IF EXISTS "Authenticated can delete image assets" ON public.image_assets;
DROP POLICY IF EXISTS image_assets_select_member ON public.image_assets;
DROP POLICY IF EXISTS image_assets_insert_member ON public.image_assets;
DROP POLICY IF EXISTS image_assets_update_member ON public.image_assets;
DROP POLICY IF EXISTS image_assets_delete_manager ON public.image_assets;

CREATE POLICY image_assets_select_member
ON public.image_assets FOR SELECT
TO authenticated
USING (public.can_access_order(order_id));

CREATE POLICY image_assets_insert_member
ON public.image_assets FOR INSERT
TO authenticated
WITH CHECK (public.can_access_order(order_id) AND (uploaded_by IS NULL OR uploaded_by = auth.uid()));

CREATE POLICY image_assets_update_member
ON public.image_assets FOR UPDATE
TO authenticated
USING (public.can_access_order(order_id))
WITH CHECK (public.can_access_order(order_id));

CREATE POLICY image_assets_delete_manager
ON public.image_assets FOR DELETE
TO authenticated
USING (public.can_access_order(order_id) AND public.is_role_in('manager', 'admin'));

DROP POLICY IF EXISTS "Public can read order links" ON public.order_links;
DROP POLICY IF EXISTS "Authenticated can insert order links" ON public.order_links;
DROP POLICY IF EXISTS "Authenticated can delete order links" ON public.order_links;
DROP POLICY IF EXISTS order_links_select_member ON public.order_links;
DROP POLICY IF EXISTS order_links_insert_member ON public.order_links;
DROP POLICY IF EXISTS order_links_delete_member ON public.order_links;

CREATE POLICY order_links_select_member
ON public.order_links FOR SELECT
TO authenticated
USING (public.can_access_order(source_order_id) AND public.can_access_order(target_order_id));

CREATE POLICY order_links_insert_member
ON public.order_links FOR INSERT
TO authenticated
WITH CHECK (
  public.can_access_order(source_order_id)
  AND public.can_access_order(target_order_id)
  AND public.is_role_in('producer', 'manager', 'admin')
);

CREATE POLICY order_links_delete_member
ON public.order_links FOR DELETE
TO authenticated
USING (
  public.can_access_order(source_order_id)
  AND public.can_access_order(target_order_id)
  AND public.is_role_in('producer', 'manager', 'admin')
);

DROP POLICY IF EXISTS "Public can read candidates" ON public.candidates;
DROP POLICY IF EXISTS "Authenticated can insert candidates" ON public.candidates;
DROP POLICY IF EXISTS "Authenticated can delete candidates" ON public.candidates;
DROP POLICY IF EXISTS candidates_select_member ON public.candidates;
DROP POLICY IF EXISTS candidates_insert_member ON public.candidates;
DROP POLICY IF EXISTS candidates_update_member ON public.candidates;
DROP POLICY IF EXISTS candidates_delete_member ON public.candidates;

CREATE POLICY candidates_select_member
ON public.candidates FOR SELECT
TO authenticated
USING (public.can_access_order(source_order_id) AND public.can_access_order(target_order_id));

CREATE POLICY candidates_insert_member
ON public.candidates FOR INSERT
TO authenticated
WITH CHECK (
  public.can_access_order(source_order_id)
  AND public.can_access_order(target_order_id)
  AND public.is_role_in('producer', 'manager', 'admin')
);

CREATE POLICY candidates_update_member
ON public.candidates FOR UPDATE
TO authenticated
USING (
  public.can_access_order(source_order_id)
  AND public.can_access_order(target_order_id)
  AND public.is_role_in('producer', 'manager', 'admin')
)
WITH CHECK (
  public.can_access_order(source_order_id)
  AND public.can_access_order(target_order_id)
  AND public.is_role_in('producer', 'manager', 'admin')
);

CREATE POLICY candidates_delete_member
ON public.candidates FOR DELETE
TO authenticated
USING (
  public.can_access_order(source_order_id)
  AND public.can_access_order(target_order_id)
  AND public.is_role_in('producer', 'manager', 'admin')
);

DROP POLICY IF EXISTS "Public can read audit logs" ON public.audit_logs;
DROP POLICY IF EXISTS "Authenticated can insert audit logs" ON public.audit_logs;
DROP POLICY IF EXISTS audit_logs_select ON public.audit_logs;
DROP POLICY IF EXISTS audit_logs_insert ON public.audit_logs;
DROP POLICY IF EXISTS audit_logs_admin_delete ON public.audit_logs;

CREATE POLICY audit_logs_select
ON public.audit_logs FOR SELECT
TO authenticated
USING (public.can_access_order(order_id));

CREATE POLICY audit_logs_insert
ON public.audit_logs FOR INSERT
TO authenticated
WITH CHECK (public.can_access_order(order_id) AND (actor_user_id = auth.uid() OR actor_user_id IS NULL));

CREATE POLICY audit_logs_admin_delete
ON public.audit_logs FOR DELETE
TO authenticated
USING (public.can_access_order(order_id) AND public.is_role_in('admin'));

DROP POLICY IF EXISTS asset_reviews_select ON public.asset_reviews;
DROP POLICY IF EXISTS asset_reviews_insert ON public.asset_reviews;
DROP POLICY IF EXISTS asset_reviews_select_member ON public.asset_reviews;
DROP POLICY IF EXISTS asset_reviews_insert_member ON public.asset_reviews;

CREATE POLICY asset_reviews_select_member
ON public.asset_reviews FOR SELECT
TO authenticated
USING (public.can_access_order(order_id));

CREATE POLICY asset_reviews_insert_member
ON public.asset_reviews FOR INSERT
TO authenticated
WITH CHECK (
  public.can_access_order(order_id)
  AND (
    reviewer_id = auth.uid()
    OR public.is_role_in('reviewer', 'manager', 'admin')
  )
);
