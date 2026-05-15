-- V2 Phase 10: audit_logs RLS hardening.
-- Goal: audit logs are immutable — no UPDATE allowed, DELETE only for admin.

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- All authenticated users may read audit logs
DROP POLICY IF EXISTS audit_logs_select ON public.audit_logs;
CREATE POLICY audit_logs_select ON public.audit_logs
  FOR SELECT TO authenticated
  USING (TRUE);

-- Authenticated users may INSERT their own entries (server-side actions).
-- SECURITY DEFINER RPCs also bypass RLS, so they continue to work regardless.
DROP POLICY IF EXISTS audit_logs_insert ON public.audit_logs;
CREATE POLICY audit_logs_insert ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (actor_user_id = auth.uid() OR actor_user_id IS NULL);

-- Only admins can delete for retention management
DROP POLICY IF EXISTS audit_logs_admin_delete ON public.audit_logs;
CREATE POLICY audit_logs_admin_delete ON public.audit_logs
  FOR DELETE TO authenticated
  USING (public.is_role_in('admin'));

-- No UPDATE policy → updates are denied by default (audit logs are immutable)
