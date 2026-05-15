-- V2 Phase 15: keep audit log entry_type aligned with V2 server actions.
-- Earlier phases introduced order/review events, but the legacy CHECK only allowed
-- link/tag/candidate/asset.

ALTER TABLE public.audit_logs
DROP CONSTRAINT IF EXISTS audit_logs_entry_type_check;

ALTER TABLE public.audit_logs
ADD CONSTRAINT audit_logs_entry_type_check
CHECK (entry_type IN ('link', 'tag', 'candidate', 'asset', 'order', 'review'));
