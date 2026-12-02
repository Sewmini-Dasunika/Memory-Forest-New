-- Phase 2B: private, owner-uploaded memory media with approved-tag reads.
-- Objects use: <owner-user-uuid>/<memory-uuid>/<random-file-uuid>.<extension>

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM storage.buckets
    WHERE id = 'memory-media'
      AND (
        public
        OR file_size_limit IS DISTINCT FROM 52428800
        OR allowed_mime_types IS DISTINCT FROM ARRAY[
          'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'
        ]::text[]
      )
  ) THEN
    RAISE EXCEPTION 'Migration halted: the memory-media bucket already exists with different settings. Review it before applying this migration.';
  END IF;
END $$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'memory-media',
  'memory-media',
  false,
  52428800,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm']::text[]
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Memory owners can read their media" ON storage.objects;
DROP POLICY IF EXISTS "Approved memory tags can read shared media" ON storage.objects;
DROP POLICY IF EXISTS "Memory owners can upload media" ON storage.objects;
DROP POLICY IF EXISTS "Memory owners can update media" ON storage.objects;
DROP POLICY IF EXISTS "Memory owners can delete media" ON storage.objects;
DROP POLICY IF EXISTS "Memory media access is owner or approved tag only" ON storage.objects;
DROP POLICY IF EXISTS "Memory media uploads require owner folder" ON storage.objects;
DROP POLICY IF EXISTS "Memory media updates require owner folder" ON storage.objects;
DROP POLICY IF EXISTS "Memory media deletes require owner folder" ON storage.objects;

CREATE POLICY "Memory owners can read their media"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'memory-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Approved memory tags can read shared media"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'memory-media'
    AND EXISTS (
      SELECT 1
      FROM public.memories m
      JOIN public.memory_tags mt ON mt.memory_id = m.id
      WHERE m.id::text = (storage.foldername(name))[2]
        AND m.user_id::text = (storage.foldername(name))[1]
        AND mt.user_id = (SELECT auth.uid())
        AND mt.user_id <> m.user_id
        AND mt.status = 'approved'
    )
  );

CREATE POLICY "Memory owners can upload media"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'memory-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Memory owners can update media"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'memory-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'memory-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Memory owners can delete media"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'memory-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

-- Restrictive policies prevent unrelated permissive storage policies from broadening access.
CREATE POLICY "Memory media access is owner or approved tag only"
  ON storage.objects AS RESTRICTIVE FOR SELECT TO public
  USING (
    bucket_id <> 'memory-media'
    OR (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR EXISTS (
        SELECT 1
        FROM public.memories m
        JOIN public.memory_tags mt ON mt.memory_id = m.id
        WHERE m.id::text = (storage.foldername(name))[2]
          AND m.user_id::text = (storage.foldername(name))[1]
          AND mt.user_id = (SELECT auth.uid())
          AND mt.user_id <> m.user_id
          AND mt.status = 'approved'
      )
    )
  );

CREATE POLICY "Memory media uploads require owner folder"
  ON storage.objects AS RESTRICTIVE FOR INSERT TO public
  WITH CHECK (
    bucket_id <> 'memory-media'
    OR (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Memory media updates require owner folder"
  ON storage.objects AS RESTRICTIVE FOR UPDATE TO public
  USING (
    bucket_id <> 'memory-media'
    OR (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id <> 'memory-media'
    OR (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Memory media deletes require owner folder"
  ON storage.objects AS RESTRICTIVE FOR DELETE TO public
  USING (
    bucket_id <> 'memory-media'
    OR (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
