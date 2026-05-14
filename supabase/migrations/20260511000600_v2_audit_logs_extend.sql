-- V2 Phase 1: make audit_logs more structured while preserving the table name.

ALTER TABLE audit_logs
ADD COLUMN IF NOT EXISTS "before" JSONB,
ADD COLUMN IF NOT EXISTS "after" JSONB,
ADD COLUMN IF NOT EXISTS actor_ip INET,
ADD COLUMN IF NOT EXISTS actor_user_agent TEXT;

CREATE INDEX IF NOT EXISTS idx_audit_logs_order_created
ON audit_logs(order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_event_created
ON audit_logs(event_name, created_at DESC)
WHERE event_name IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
ON audit_logs(entity_type, entity_id, created_at DESC)
WHERE entity_type IS NOT NULL AND entity_id IS NOT NULL;

DROP POLICY IF EXISTS "Public can delete audit logs" ON audit_logs;
DROP POLICY IF EXISTS "Authenticated can delete audit logs" ON audit_logs;

