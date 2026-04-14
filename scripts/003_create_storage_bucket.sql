-- Create a storage bucket for image assets
INSERT INTO storage.buckets (id, name, public)
VALUES ('image-assets', 'image-assets', true)
ON CONFLICT (id) DO NOTHING;

-- Create storage policies for public access to images
DROP POLICY IF EXISTS "Public Access to Image Assets" ON storage.objects;
CREATE POLICY "Public Access to Image Assets"
ON storage.objects FOR SELECT
USING (bucket_id = 'image-assets');

-- Allow authenticated users to upload images
DROP POLICY IF EXISTS "Anyone can upload images" ON storage.objects;
CREATE POLICY "Anyone can upload images"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'image-assets');

-- Allow authenticated users to delete their images
DROP POLICY IF EXISTS "Anyone can delete images" ON storage.objects;
CREATE POLICY "Anyone can delete images"
ON storage.objects FOR DELETE
USING (bucket_id = 'image-assets');
