-- V2 Phase 1: add lifecycle state to existing candidates.

ALTER TABLE candidates
ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'
  CHECK (status IN ('pending', 'accepted', 'rejected', 'dismissed')),
ADD COLUMN IF NOT EXISTS resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS model_version TEXT,
ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_candidates_source_pending
ON candidates(source_order_id, created_at DESC)
WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_candidates_target_pending
ON candidates(target_order_id, created_at DESC)
WHERE status = 'pending';

