-- Enable row level security on application tables while preserving the
-- current unauthenticated app flow that uses the public anon key.

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE image_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Orders are read-only for the public app.
DROP POLICY IF EXISTS "Public can read orders" ON orders;
CREATE POLICY "Public can read orders"
ON orders FOR SELECT
TO anon, authenticated
USING (true);

-- Link management
DROP POLICY IF EXISTS "Public can read order links" ON order_links;
CREATE POLICY "Public can read order links"
ON order_links FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Public can insert order links" ON order_links;
CREATE POLICY "Public can insert order links"
ON order_links FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Public can delete order links" ON order_links;
CREATE POLICY "Public can delete order links"
ON order_links FOR DELETE
TO anon, authenticated
USING (true);

-- Candidates
DROP POLICY IF EXISTS "Public can read candidates" ON candidates;
CREATE POLICY "Public can read candidates"
ON candidates FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Public can insert candidates" ON candidates;
CREATE POLICY "Public can insert candidates"
ON candidates FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Public can delete candidates" ON candidates;
CREATE POLICY "Public can delete candidates"
ON candidates FOR DELETE
TO anon, authenticated
USING (true);

-- Uploaded asset metadata
DROP POLICY IF EXISTS "Public can read image assets" ON image_assets;
CREATE POLICY "Public can read image assets"
ON image_assets FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Public can insert image assets" ON image_assets;
CREATE POLICY "Public can insert image assets"
ON image_assets FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Public can delete image assets" ON image_assets;
CREATE POLICY "Public can delete image assets"
ON image_assets FOR DELETE
TO anon, authenticated
USING (true);

-- Audit log
DROP POLICY IF EXISTS "Public can read audit logs" ON audit_logs;
CREATE POLICY "Public can read audit logs"
ON audit_logs FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Public can insert audit logs" ON audit_logs;
CREATE POLICY "Public can insert audit logs"
ON audit_logs FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Public can delete audit logs" ON audit_logs;
CREATE POLICY "Public can delete audit logs"
ON audit_logs FOR DELETE
TO anon, authenticated
USING (true);
