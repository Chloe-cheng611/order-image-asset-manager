-- V2 Phase 1: extend image_assets while preserving the existing table name.

ALTER TABLE image_assets
ADD COLUMN IF NOT EXISTS file_size_bytes BIGINT CHECK (file_size_bytes IS NULL OR file_size_bytes > 0),
ADD COLUMN IF NOT EXISTS mime_type TEXT CHECK (mime_type IS NULL OR mime_type LIKE 'image/%'),
ADD COLUMN IF NOT EXISTS width INT CHECK (width IS NULL OR width > 0),
ADD COLUMN IF NOT EXISTS height INT CHECK (height IS NULL OR height > 0),
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS replaced_count INT NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS last_replaced_at TIMESTAMPTZ;

DROP INDEX IF EXISTS uniq_image_assets_one_hero_per_order;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_image_assets_one_hero_per_order_active
ON image_assets(order_id)
WHERE is_hero = TRUE AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_image_assets_order_active
ON image_assets(order_id, uploaded_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_image_assets_review_active
ON image_assets(order_id, review_status, asset_role)
WHERE deleted_at IS NULL;

