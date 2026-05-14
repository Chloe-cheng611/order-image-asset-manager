-- Phase 1: make image assets private and add the minimum business fields
-- needed by the launch asset preparation workflow.

ALTER TABLE orders
ADD COLUMN IF NOT EXISTS asset_status TEXT NOT NULL DEFAULT 'missing'
CHECK (asset_status IN ('missing', 'partial', 'ready'));

ALTER TABLE image_assets
ADD COLUMN IF NOT EXISTS asset_role TEXT NOT NULL DEFAULT 'reference'
CHECK (asset_role IN ('hero', 'detail', 'lifestyle', 'reference')),
ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'pending'
CHECK (review_status IN ('pending', 'approved', 'rejected', 'needs_update')),
ADD COLUMN IF NOT EXISTS is_hero BOOLEAN NOT NULL DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS uploaded_by UUID REFERENCES auth.users(id),
ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES auth.users(id),
ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_image_assets_one_hero_per_order
ON image_assets(order_id)
WHERE is_hero = TRUE;

CREATE INDEX IF NOT EXISTS idx_image_assets_asset_status
ON image_assets(order_id, asset_role, review_status);

ALTER TABLE audit_logs
ADD COLUMN IF NOT EXISTS actor_user_id UUID REFERENCES auth.users(id),
ADD COLUMN IF NOT EXISTS event_name TEXT,
ADD COLUMN IF NOT EXISTS entity_type TEXT,
ADD COLUMN IF NOT EXISTS entity_id UUID,
ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

UPDATE storage.buckets
SET public = FALSE
WHERE id = 'image-assets';

DROP POLICY IF EXISTS "Public Access to Image Assets" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can upload images" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can delete images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated can read image files" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated can upload image files" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated can update image files" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated can delete image files" ON storage.objects;

CREATE POLICY "Authenticated can read image files"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'image-assets');

CREATE POLICY "Authenticated can upload image files"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'image-assets');

CREATE POLICY "Authenticated can update image files"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'image-assets')
WITH CHECK (bucket_id = 'image-assets');

CREATE POLICY "Authenticated can delete image files"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'image-assets');

DROP POLICY IF EXISTS "Public can read image assets" ON image_assets;
DROP POLICY IF EXISTS "Public can insert image assets" ON image_assets;
DROP POLICY IF EXISTS "Public can delete image assets" ON image_assets;
DROP POLICY IF EXISTS "Authenticated can read image assets" ON image_assets;
DROP POLICY IF EXISTS "Authenticated can insert image assets" ON image_assets;
DROP POLICY IF EXISTS "Authenticated can update image assets" ON image_assets;
DROP POLICY IF EXISTS "Authenticated can delete image assets" ON image_assets;

CREATE POLICY "Authenticated can read image assets"
ON image_assets FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Authenticated can insert image assets"
ON image_assets FOR INSERT
TO authenticated
WITH CHECK (uploaded_by IS NULL OR uploaded_by = auth.uid());

CREATE POLICY "Authenticated can update image assets"
ON image_assets FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

CREATE POLICY "Authenticated can delete image assets"
ON image_assets FOR DELETE
TO authenticated
USING (true);
