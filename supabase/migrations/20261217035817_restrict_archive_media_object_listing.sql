-- Public buckets do not need a storage.objects SELECT policy for direct object downloads.
-- Remove anonymous listing while preserving owner-side list/remove operations.
DROP POLICY IF EXISTS "Public can view archive media" ON storage.objects;

DROP POLICY IF EXISTS "Archive owner can list archive media" ON storage.objects;
CREATE POLICY "Archive owner can list archive media"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'archive-media'
  AND (SELECT private.is_archive_owner())
);
