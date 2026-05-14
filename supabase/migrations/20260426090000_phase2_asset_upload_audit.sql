-- Phase 2: allow image asset events in the audit log.

ALTER TABLE audit_logs
DROP CONSTRAINT IF EXISTS audit_logs_entry_type_check;

ALTER TABLE audit_logs
ADD CONSTRAINT audit_logs_entry_type_check
CHECK (entry_type IN ('link', 'tag', 'candidate', 'asset'));

DROP POLICY IF EXISTS "Authenticated can update order asset status" ON orders;

CREATE POLICY "Authenticated can update order asset status"
ON orders FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);
