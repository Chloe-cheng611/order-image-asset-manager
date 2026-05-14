-- V2 Phase 1: review history tables.

CREATE TABLE IF NOT EXISTS rejection_reasons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z][A-Z0-9_]*$'),
  label_ja TEXT NOT NULL,
  label_en TEXT NOT NULL,
  description_ja TEXT,
  description_en TEXT,
  severity TEXT NOT NULL DEFAULT 'major'
    CHECK (severity IN ('minor', 'major', 'blocker')),
  display_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_rejection_reasons_updated_at ON rejection_reasons;
CREATE TRIGGER trg_rejection_reasons_updated_at
BEFORE UPDATE ON rejection_reasons
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS asset_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES image_assets(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  reviewer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  judgment TEXT NOT NULL
    CHECK (judgment IN ('approved', 'needs_update', 'rejected', 'on_hold')),
  reason_id UUID REFERENCES rejection_reasons(id) ON DELETE SET NULL,
  reason_text TEXT,
  comment_text TEXT,
  asset_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    judgment IN ('approved', 'on_hold')
    OR reason_id IS NOT NULL
    OR NULLIF(TRIM(reason_text), '') IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_asset_reviews_asset_created
ON asset_reviews(asset_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_asset_reviews_order_created
ON asset_reviews(order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_asset_reviews_reviewer_created
ON asset_reviews(reviewer_id, created_at DESC)
WHERE reviewer_id IS NOT NULL;

