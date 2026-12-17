-- Hide the Clerk owner subject from public and authenticated API reads.
-- The archive frontend explicitly selects the public columns it needs.
REVOKE SELECT ON TABLE public.archive_entries FROM PUBLIC, anon, authenticated;

GRANT SELECT (
  id,
  kind,
  title,
  body,
  tags,
  image_path,
  created_at,
  updated_at,
  published,
  audio_path,
  show_date,
  show_kind,
  show_watermark,
  watermark,
  artist_name,
  card_style
) ON TABLE public.archive_entries TO anon, authenticated;

-- Keep archive-media public for published archive content and public site assets.
-- Use this separate private bucket for future unpublished or owner-only uploads.
INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'archive-private',
  'archive-private',
  false,
  31457280,
  ARRAY[
    'image/jpeg','image/png','image/webp','image/gif','image/avif',
    'audio/mpeg','audio/mp4','audio/aac','audio/ogg','audio/wav',
    'audio/flac','audio/x-m4a','video/mp4'
  ]
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Archive owners can view private archive media" ON storage.objects;
CREATE POLICY "Archive owners can view private archive media"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'archive-private'
  AND (SELECT private.is_archive_owner())
  AND (storage.foldername(name))[1] = ((SELECT auth.jwt()) ->> 'sub')
);

DROP POLICY IF EXISTS "Archive owners can upload private archive media" ON storage.objects;
CREATE POLICY "Archive owners can upload private archive media"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'archive-private'
  AND (SELECT private.is_archive_owner())
  AND (storage.foldername(name))[1] = ((SELECT auth.jwt()) ->> 'sub')
);

DROP POLICY IF EXISTS "Archive owners can update private archive media" ON storage.objects;
CREATE POLICY "Archive owners can update private archive media"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'archive-private'
  AND (SELECT private.is_archive_owner())
  AND (storage.foldername(name))[1] = ((SELECT auth.jwt()) ->> 'sub')
)
WITH CHECK (
  bucket_id = 'archive-private'
  AND (SELECT private.is_archive_owner())
  AND (storage.foldername(name))[1] = ((SELECT auth.jwt()) ->> 'sub')
);

DROP POLICY IF EXISTS "Archive owners can delete private archive media" ON storage.objects;
CREATE POLICY "Archive owners can delete private archive media"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'archive-private'
  AND (SELECT private.is_archive_owner())
  AND (storage.foldername(name))[1] = ((SELECT auth.jwt()) ->> 'sub')
);
