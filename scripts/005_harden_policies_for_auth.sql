-- Run this only after adding Supabase Auth to the app.
-- It tightens write access from public anon usage to signed-in users.

-- Drop public-write policies from the unauthenticated setup.
DROP POLICY IF EXISTS "Public can insert order links" ON order_links;
DROP POLICY IF EXISTS "Public can delete order links" ON order_links;
DROP POLICY IF EXISTS "Public can insert candidates" ON candidates;
DROP POLICY IF EXISTS "Public can delete candidates" ON candidates;
DROP POLICY IF EXISTS "Public can insert image assets" ON image_assets;
DROP POLICY IF EXISTS "Public can delete image assets" ON image_assets;
DROP POLICY IF EXISTS "Public can insert audit logs" ON audit_logs;
DROP POLICY IF EXISTS "Public can delete audit logs" ON audit_logs;
DROP POLICY IF EXISTS "Authenticated can insert order links" ON order_links;
DROP POLICY IF EXISTS "Authenticated can delete order links" ON order_links;
DROP POLICY IF EXISTS "Authenticated can insert candidates" ON candidates;
DROP POLICY IF EXISTS "Authenticated can delete candidates" ON candidates;
DROP POLICY IF EXISTS "Authenticated can insert image assets" ON image_assets;
DROP POLICY IF EXISTS "Authenticated can delete image assets" ON image_assets;
DROP POLICY IF EXISTS "Authenticated can insert audit logs" ON audit_logs;
DROP POLICY IF EXISTS "Authenticated can delete audit logs" ON audit_logs;

DROP POLICY IF EXISTS "Anyone can upload images" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can delete images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated can upload images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated can delete images" ON storage.objects;

-- Authenticated writes for the current schema.
CREATE POLICY "Authenticated can insert order links"
ON order_links FOR INSERT
TO authenticated
WITH CHECK (true);

CREATE POLICY "Authenticated can delete order links"
ON order_links FOR DELETE
TO authenticated
USING (true);

CREATE POLICY "Authenticated can insert candidates"
ON candidates FOR INSERT
TO authenticated
WITH CHECK (true);

CREATE POLICY "Authenticated can delete candidates"
ON candidates FOR DELETE
TO authenticated
USING (true);

CREATE POLICY "Authenticated can insert image assets"
ON image_assets FOR INSERT
TO authenticated
WITH CHECK (true);

CREATE POLICY "Authenticated can delete image assets"
ON image_assets FOR DELETE
TO authenticated
USING (true);

CREATE POLICY "Authenticated can insert audit logs"
ON audit_logs FOR INSERT
TO authenticated
WITH CHECK (true);

CREATE POLICY "Authenticated can delete audit logs"
ON audit_logs FOR DELETE
TO authenticated
USING (true);

CREATE POLICY "Authenticated can upload images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'image-assets');

CREATE POLICY "Authenticated can delete images"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'image-assets');
