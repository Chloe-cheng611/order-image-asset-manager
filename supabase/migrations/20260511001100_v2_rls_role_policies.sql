-- V2 Phase 1: role helpers and RLS for new V2 tables.
-- Existing core-table policies stay compatible; stricter role gates come in a later phase.

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM profiles
  WHERE id = auth.uid()
    AND is_active = TRUE;
$$;

CREATE OR REPLACE FUNCTION public.is_role_in(VARIADIC roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_user_role() = ANY(roles);
$$;

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS profiles_select ON profiles;
DROP POLICY IF EXISTS profiles_update_self ON profiles;
DROP POLICY IF EXISTS profiles_admin_all ON profiles;

CREATE POLICY profiles_select
ON profiles FOR SELECT
TO authenticated
USING (is_active = TRUE);

CREATE POLICY profiles_update_self
ON profiles FOR UPDATE
TO authenticated
USING (id = auth.uid())
WITH CHECK (
  id = auth.uid()
  AND role = public.current_user_role()
);

CREATE POLICY profiles_admin_all
ON profiles FOR ALL
TO authenticated
USING (public.is_role_in('admin'))
WITH CHECK (public.is_role_in('admin'));

ALTER TABLE rejection_reasons ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rejection_reasons_select ON rejection_reasons;
DROP POLICY IF EXISTS rejection_reasons_admin_all ON rejection_reasons;

CREATE POLICY rejection_reasons_select
ON rejection_reasons FOR SELECT
TO authenticated
USING (is_active = TRUE);

CREATE POLICY rejection_reasons_admin_all
ON rejection_reasons FOR ALL
TO authenticated
USING (public.is_role_in('admin'))
WITH CHECK (public.is_role_in('admin'));

ALTER TABLE asset_reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS asset_reviews_select ON asset_reviews;
DROP POLICY IF EXISTS asset_reviews_insert ON asset_reviews;

CREATE POLICY asset_reviews_select
ON asset_reviews FOR SELECT
TO authenticated
USING (TRUE);

CREATE POLICY asset_reviews_insert
ON asset_reviews FOR INSERT
TO authenticated
WITH CHECK (
  reviewer_id = auth.uid()
  OR public.is_role_in('reviewer', 'manager', 'admin')
);

DROP POLICY IF EXISTS "Public can delete audit logs" ON audit_logs;
DROP POLICY IF EXISTS "Authenticated can delete audit logs" ON audit_logs;

