-- Phase 5: lock write access on core tables to authenticated users only.
-- Previously, order_links / candidates / audit_logs allowed anon INSERT and DELETE.

-- order_links
DROP POLICY IF EXISTS "Public can insert order links" ON order_links;
DROP POLICY IF EXISTS "Public can delete order links" ON order_links;

CREATE POLICY "Authenticated can insert order links"
ON order_links FOR INSERT
TO authenticated
WITH CHECK (true);

CREATE POLICY "Authenticated can delete order links"
ON order_links FOR DELETE
TO authenticated
USING (true);

-- candidates
DROP POLICY IF EXISTS "Public can insert candidates" ON candidates;
DROP POLICY IF EXISTS "Public can delete candidates" ON candidates;

CREATE POLICY "Authenticated can insert candidates"
ON candidates FOR INSERT
TO authenticated
WITH CHECK (true);

CREATE POLICY "Authenticated can delete candidates"
ON candidates FOR DELETE
TO authenticated
USING (true);

-- audit_logs: authenticated insert only; no delete (immutable log)
DROP POLICY IF EXISTS "Public can insert audit logs" ON audit_logs;
DROP POLICY IF EXISTS "Public can delete audit logs" ON audit_logs;

CREATE POLICY "Authenticated can insert audit logs"
ON audit_logs FOR INSERT
TO authenticated
WITH CHECK (true);
