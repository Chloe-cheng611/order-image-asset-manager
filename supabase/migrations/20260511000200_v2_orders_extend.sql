-- V2 Phase 1: extend existing orders table for review workflow and list summaries.

ALTER TABLE orders
ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'new'
  CHECK (review_status IN ('new', 'in_review', 'reviewed', 'blocked')),
ADD COLUMN IF NOT EXISTS assignee_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS reviewer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS priority INT NOT NULL DEFAULT 3 CHECK (priority BETWEEN 1 AND 5),
ADD COLUMN IF NOT EXISTS brand TEXT,
ADD COLUMN IF NOT EXISTS season TEXT,
ADD COLUMN IF NOT EXISTS category TEXT,
ADD COLUMN IF NOT EXISTS channel TEXT,
ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

UPDATE orders
SET review_status = CASE
  WHEN status = 'completed' THEN 'reviewed'
  WHEN status = 'pending' THEN 'in_review'
  ELSE review_status
END
WHERE review_status = 'new';

CREATE INDEX IF NOT EXISTS idx_orders_review_status
ON orders(review_status)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_orders_assignee
ON orders(assignee_id)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_orders_reviewer
ON orders(reviewer_id)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_orders_updated_active
ON orders(updated_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_orders_asset_status_active
ON orders(asset_status)
WHERE deleted_at IS NULL;

