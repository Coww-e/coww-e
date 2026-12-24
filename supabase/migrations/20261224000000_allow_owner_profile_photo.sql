-- The profile photo is stored under profile/ in archive-media (archive_profiles.avatar_path requires that
-- prefix), while feed files go under the owner's own id. Let the archive owner add and remove files there.
-- Listing this bucket is already allowed to the owner by an earlier migration.
DROP POLICY IF EXISTS "Archive owner can upload profile photo" ON storage.objects;
CREATE POLICY "Archive owner can upload profile photo"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'archive-media'
  AND (SELECT private.is_archive_owner())
  AND (storage.foldername(name))[1] = 'profile'
);

DROP POLICY IF EXISTS "Archive owner can remove profile photo" ON storage.objects;
CREATE POLICY "Archive owner can remove profile photo"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'archive-media'
  AND (SELECT private.is_archive_owner())
  AND (storage.foldername(name))[1] = 'profile'
);
