-- Phase 1: friendship removal revokes shared-memory access without deleting
-- memory records or owner-uploaded media. Existing shares are tied to the
-- current friendship row; a later friendship requires a new memory tag.

DO $$
BEGIN
  IF to_regclass('public.friendships') IS NULL
     OR to_regclass('public.memory_tags') IS NULL
     OR to_regclass('public.memories') IS NULL
     OR to_regclass('public.personal_memory_placements') IS NULL
     OR to_regclass('storage.objects') IS NULL
     OR to_regprocedure('private.are_accepted_friends(uuid,uuid)') IS NULL THEN
    RAISE EXCEPTION 'Friendship share authorization requires the reconciled friendship, memory, tag, placement, storage, and private helper objects';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'friendships' AND column_name = 'user_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'friendships' AND column_name = 'friend_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'memory_tags' AND column_name = 'user_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'memory_tags' AND column_name = 'status'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'friendships' AND column_name = 'created_at'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'memory_tags' AND column_name = 'created_at'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'personal_memory_placements' AND column_name = 'created_at'
  ) THEN
    RAISE EXCEPTION 'Friendship share authorization requires the reconciled friendship, tag, and placement columns';
  END IF;
END
$$;

-- A tag created before the current friendship row belongs to an older
-- friendship and is not renewed consent. This also handles a friendship
-- removed and re-created before this migration is applied.
DELETE FROM public.memory_tags AS tag
USING public.memories AS memory
WHERE tag.memory_id = memory.id
  AND tag.user_id <> memory.user_id
  AND NOT EXISTS (
    SELECT 1
    FROM public.friendships AS friendship
    WHERE friendship.status = 'accepted'
      AND (
        (friendship.user_id = memory.user_id AND friendship.friend_id = tag.user_id)
        OR (friendship.friend_id = memory.user_id AND friendship.user_id = tag.user_id)
      )
      AND tag.created_at > friendship.created_at
  );

-- A non-owner placement is valid only when both the approved tag and the
-- current friendship post-date the authorization that created it.
DELETE FROM public.personal_memory_placements AS placement
USING public.memories AS memory
WHERE placement.memory_id = memory.id
  AND placement.user_id <> memory.user_id
  AND NOT EXISTS (
    SELECT 1
    FROM public.memory_tags AS tag
    JOIN public.friendships AS friendship
      ON friendship.status = 'accepted'
     AND (
       (friendship.user_id = memory.user_id AND friendship.friend_id = placement.user_id)
       OR (friendship.friend_id = memory.user_id AND friendship.user_id = placement.user_id)
     )
    WHERE tag.memory_id = memory.id
      AND tag.user_id = placement.user_id
      AND tag.status = 'approved'
      AND tag.created_at > friendship.created_at
      AND placement.created_at > friendship.created_at
  );

CREATE OR REPLACE FUNCTION private.is_valid_memory_tag(
  p_memory_id uuid,
  p_tagged_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.memories AS memory
      WHERE memory.id = p_memory_id
        AND memory.user_id <> p_tagged_user_id
        AND private.are_accepted_friends(memory.user_id, p_tagged_user_id)
    );
$$;

REVOKE ALL ON FUNCTION private.is_valid_memory_tag(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_valid_memory_tag(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.can_place_memory(p_memory_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.memories AS memory
      WHERE memory.id = p_memory_id
        AND (
          memory.user_id = auth.uid()
          OR EXISTS (
            SELECT 1
            FROM public.memory_tags AS tag
            WHERE tag.memory_id = memory.id
              AND tag.user_id = auth.uid()
              AND tag.status = 'approved'
              AND private.is_valid_memory_tag(memory.id, auth.uid())
          )
        )
    );
$$;

REVOKE ALL ON FUNCTION private.can_place_memory(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_place_memory(uuid) TO authenticated;

DROP POLICY IF EXISTS "Tagged users can view approved legitimate tagged memories" ON public.memories;
CREATE POLICY "Tagged users can view approved legitimate tagged memories"
  ON public.memories FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.memory_tags AS tag
      WHERE tag.memory_id = memories.id
        AND tag.user_id = auth.uid()
        AND tag.status = 'approved'
        AND private.is_valid_memory_tag(memories.id, auth.uid())
    )
  );

DROP POLICY IF EXISTS "Participants can view legitimate memory tags" ON public.memory_tags;
CREATE POLICY "Participants can view legitimate memory tags"
  ON public.memory_tags FOR SELECT TO authenticated
  USING (
    private.is_valid_memory_tag(memory_id, user_id)
    AND (
      auth.uid() = user_id
      OR private.is_memory_owner(memory_id, auth.uid())
    )
  );

DROP POLICY IF EXISTS "Tagged users can respond to legitimate tags" ON public.memory_tags;
CREATE POLICY "Tagged users can respond to legitimate tags"
  ON public.memory_tags FOR UPDATE TO authenticated
  USING (
    auth.uid() = user_id
    AND private.is_valid_memory_tag(memory_id, user_id)
  )
  WITH CHECK (
    auth.uid() = user_id
    AND status IN ('approved', 'rejected')
    AND private.is_valid_memory_tag(memory_id, user_id)
  );

DROP POLICY IF EXISTS "Approved memory tags can read shared media" ON storage.objects;
CREATE POLICY "Approved memory tags can read shared media"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'memory-media'
    AND EXISTS (
      SELECT 1
      FROM public.memories AS memory
      JOIN public.memory_tags AS tag ON tag.memory_id = memory.id
      WHERE memory.id::text = (storage.foldername(name))[2]
        AND memory.user_id::text = (storage.foldername(name))[1]
        AND tag.user_id = (SELECT auth.uid())
        AND tag.user_id <> memory.user_id
        AND tag.status = 'approved'
        AND private.is_valid_memory_tag(memory.id, tag.user_id)
    )
  );

DROP POLICY IF EXISTS "Memory media access is owner or approved tag only" ON storage.objects;
CREATE POLICY "Memory media access is owner or approved tag only"
  ON storage.objects AS RESTRICTIVE FOR SELECT TO public
  USING (
    bucket_id <> 'memory-media'
    OR (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR EXISTS (
        SELECT 1
        FROM public.memories AS memory
        JOIN public.memory_tags AS tag ON tag.memory_id = memory.id
        WHERE memory.id::text = (storage.foldername(name))[2]
          AND memory.user_id::text = (storage.foldername(name))[1]
          AND tag.user_id = (SELECT auth.uid())
          AND tag.user_id <> memory.user_id
          AND tag.status = 'approved'
          AND private.is_valid_memory_tag(memory.id, tag.user_id)
      )
    )
  );

CREATE OR REPLACE FUNCTION public.get_pending_tag_notifications()
RETURNS TABLE (
  id uuid,
  memory_id uuid,
  tagged_by_user_id uuid,
  tagged_by_name text,
  invitation_message text,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $$
  SELECT
    tag.id,
    tag.memory_id,
    memory.user_id,
    COALESCE(profile.name, 'Someone') AS tagged_by_name,
    'Invited you to a shared memory'::text AS invitation_message,
    tag.created_at
  FROM public.memory_tags AS tag
  INNER JOIN public.memories AS memory ON memory.id = tag.memory_id
  LEFT JOIN public.profiles AS profile ON profile.user_id = memory.user_id
  WHERE auth.uid() IS NOT NULL
    AND tag.user_id = auth.uid()
    AND tag.status = 'pending'
    AND tag.user_id <> memory.user_id
    AND private.is_valid_memory_tag(tag.memory_id, tag.user_id)
  ORDER BY tag.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.get_pending_tag_notifications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_pending_tag_notifications() TO authenticated;

CREATE OR REPLACE FUNCTION private.cleanup_memory_shares_on_friendship_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $$
BEGIN
  DELETE FROM public.personal_memory_placements AS placement
  USING public.memories AS memory
  WHERE placement.memory_id = memory.id
    AND (
      (memory.user_id = OLD.user_id AND placement.user_id = OLD.friend_id)
      OR (memory.user_id = OLD.friend_id AND placement.user_id = OLD.user_id)
    );

  DELETE FROM public.memory_tags AS tag
  USING public.memories AS memory
  WHERE tag.memory_id = memory.id
    AND (
      (memory.user_id = OLD.user_id AND tag.user_id = OLD.friend_id)
      OR (memory.user_id = OLD.friend_id AND tag.user_id = OLD.user_id)
    );

  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION private.cleanup_memory_shares_on_friendship_delete() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.cleanup_memory_shares_on_friendship_delete() TO authenticated;

DROP TRIGGER IF EXISTS trg_cleanup_memory_shares_on_friendship_delete ON public.friendships;
CREATE TRIGGER trg_cleanup_memory_shares_on_friendship_delete
  AFTER DELETE ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION private.cleanup_memory_shares_on_friendship_delete();
