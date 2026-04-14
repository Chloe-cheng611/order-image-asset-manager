INSERT INTO storage.buckets (id, name, public)
VALUES ('image-assets', 'image-assets', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY IF NOT EXISTS "Public Access to Image Assets"
ON storage.objects FOR SELECT
USING (bucket_id = 'image-assets');

CREATE POLICY IF NOT EXISTS "Anyone can upload images"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'image-assets');

CREATE POLICY IF NOT EXISTS "Anyone can delete images"
ON storage.objects FOR DELETE
USING (bucket_id = 'image-assets');
