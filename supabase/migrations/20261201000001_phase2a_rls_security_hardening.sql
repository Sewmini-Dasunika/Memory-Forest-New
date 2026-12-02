-- Phase 2A: Database Security & Privacy-Preserving Pending Tag Notifications
-- Reconciled (Phase 2A.2):
--   - SET search_path = '' with explicit schema-qualified object references on all functions
--   - Explicit REVOKE from PUBLIC and anon on private schema, helpers, triggers, and restricted RPCs
--   - Minimal-disclosure pending invitations (sender name + generic message only; no image/description/emotion)
--   - Unordered unique friendship constraint + self-friendship check with pre-conflict guard
--   - Non-destructive: preserves existing records and legacy migrations

-- Fail before DDL if this is not the audited live schema.
DO $$
BEGIN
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
    WHERE table_schema = 'public' AND table_name = 'memories' AND column_name = 'event_name'
  ) OR pg_catalog.to_regprocedure('public.mf_has_approved_tag(uuid)') IS NULL
    OR pg_catalog.to_regprocedure('public.mf_owns_memory(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Migration halted: public schema does not match the audited friendships, memory_tags, and memories columns. Inspect database-audit exports; do not replay historical migrations.';
  END IF;
END $$;

-- 0. Ensure RLS is enabled on all core public tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_tags ENABLE ROW LEVEL SECURITY;

-- 1. Private schema for non-recursive SECURITY DEFINER RLS helper functions
--    (Not exposed via PostgREST API)
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
REVOKE ALL ON SCHEMA private FROM anon;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.is_memory_owner(p_memory_id uuid, p_user_id uuid)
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
      FROM public.memories m
      WHERE m.id = p_memory_id
        AND m.user_id = p_user_id
    );
$$;

CREATE OR REPLACE FUNCTION private.is_valid_memory_tag(p_memory_id uuid, p_tagged_user_id uuid)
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
      FROM public.memories m
      WHERE m.id = p_memory_id
        AND m.user_id <> p_tagged_user_id
    );
$$;

CREATE OR REPLACE FUNCTION private.are_accepted_friends(p_user_a uuid, p_user_b uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $$
  SELECT auth.uid() IS NOT NULL
    AND (p_user_a = auth.uid() OR p_user_b = auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.friendships f
      WHERE f.status = 'accepted'
        AND (
          (f.user_id = p_user_a AND f.friend_id = p_user_b)
          OR (f.user_id = p_user_b AND f.friend_id = p_user_a)
        )
    );
$$;

CREATE OR REPLACE FUNCTION private.friendship_pair_exists(p_user_a uuid, p_user_b uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $$
  SELECT auth.uid() IS NOT NULL
    AND (p_user_a = auth.uid() OR p_user_b = auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.friendships f
      WHERE (f.user_id = p_user_a AND f.friend_id = p_user_b)
         OR (f.user_id = p_user_b AND f.friend_id = p_user_a)
    );
$$;

REVOKE ALL ON FUNCTION private.is_memory_owner(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_valid_memory_tag(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.are_accepted_friends(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.friendship_pair_exists(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mf_has_approved_tag(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mf_owns_memory(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.is_memory_owner(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_valid_memory_tag(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.are_accepted_friends(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.friendship_pair_exists(uuid, uuid) TO authenticated;

-- 2. Trigger guards to prevent mutation of protected identity/ownership columns
CREATE OR REPLACE FUNCTION private.guard_memory_tags_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.memory_id IS DISTINCT FROM OLD.memory_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Protected memory_tags fields (id, memory_id, user_id, created_at) cannot be modified';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'pending' AND NEW.status IN ('approved', 'rejected') THEN
      RETURN NEW;
    ELSIF OLD.status = 'approved' AND NEW.status = 'rejected' THEN
      RETURN NEW;
    ELSE
      RAISE EXCEPTION 'Invalid memory_tags status transition from % to %', OLD.status, NEW.status;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.guard_memory_tags_update() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.guard_memory_tags_update() TO authenticated;

DROP TRIGGER IF EXISTS trg_guard_memory_tags_update ON public.memory_tags;
CREATE TRIGGER trg_guard_memory_tags_update
  BEFORE UPDATE ON public.memory_tags
  FOR EACH ROW EXECUTE FUNCTION private.guard_memory_tags_update();

CREATE OR REPLACE FUNCTION private.guard_friendships_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.friend_id IS DISTINCT FROM OLD.friend_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Protected friendships fields (id, user_id, friend_id, created_at) cannot be modified';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'pending' AND NEW.status IN ('accepted', 'declined') THEN
      RETURN NEW;
    ELSE
      RAISE EXCEPTION 'Invalid friendships status transition from % to %', OLD.status, NEW.status;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.guard_friendships_update() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.guard_friendships_update() TO authenticated;

DROP TRIGGER IF EXISTS trg_guard_friendships_update ON public.friendships;
CREATE TRIGGER trg_guard_friendships_update
  BEFORE UPDATE ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION private.guard_friendships_update();

CREATE OR REPLACE FUNCTION private.guard_owned_record_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Protected ownership fields (id, user_id, created_at) cannot be modified';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.guard_owned_record_update() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.guard_owned_record_update() TO authenticated;

DROP TRIGGER IF EXISTS trg_guard_memories_update ON public.memories;
CREATE TRIGGER trg_guard_memories_update
  BEFORE UPDATE ON public.memories
  FOR EACH ROW EXECUTE FUNCTION private.guard_owned_record_update();

DROP TRIGGER IF EXISTS trg_guard_profiles_update ON public.profiles;
CREATE TRIGGER trg_guard_profiles_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.guard_owned_record_update();

-- 3. Friendship database-level integrity (non-destructive pre-checks)
DO $$
DECLARE
  v_self_count integer;
  v_dup_count integer;
BEGIN
  SELECT COUNT(*) INTO v_self_count
  FROM public.friendships
  WHERE user_id = friend_id;

  IF v_self_count > 0 THEN
    RAISE EXCEPTION 'Migration halted: % self-friendship rows exist in public.friendships. Review preflight_check.sql and remediate manually before retrying.', v_self_count;
  END IF;

  SELECT COUNT(*) INTO v_dup_count
  FROM (
    SELECT
      LEAST(user_id, friend_id) AS u1,
      GREATEST(user_id, friend_id) AS u2
    FROM public.friendships
    GROUP BY 1, 2
    HAVING COUNT(*) > 1
  ) conflicts;

  IF v_dup_count > 0 THEN
    RAISE EXCEPTION 'Migration halted: % duplicate/reciprocal unordered friendship pairs exist in public.friendships. Review preflight_check.sql and remediate manually before retrying.', v_dup_count;
  END IF;
END $$;

ALTER TABLE public.friendships
  DROP CONSTRAINT IF EXISTS friendships_no_self_request;
ALTER TABLE public.friendships
  ADD CONSTRAINT friendships_no_self_request CHECK (user_id <> friend_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_friendships_unique_unordered_pair
  ON public.friendships (
    LEAST(user_id, friend_id),
    GREATEST(user_id, friend_id)
  );

-- Remove every existing policy on the protected tables before recreating the
-- complete allowlist below; stale permissive policies would otherwise OR together.
DO $$
DECLARE
  existing_policy record;
BEGIN
  FOR existing_policy IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('profiles', 'memories', 'friendships', 'memory_tags')
  LOOP
    EXECUTE pg_catalog.format(
      'DROP POLICY %I ON %I.%I',
      existing_policy.policyname,
      existing_policy.schemaname,
      existing_policy.tablename
    );
  END LOOP;
END $$;

-- 4. Harden RLS policies on public.memory_tags
DROP POLICY IF EXISTS "Memory owners can tag friends" ON public.memory_tags;
DROP POLICY IF EXISTS "mf_tag_insert" ON public.memory_tags;
DROP POLICY IF EXISTS "mf_tag_insert_guard" ON public.memory_tags;
DROP POLICY IF EXISTS "mf_tag_read" ON public.memory_tags;
DROP POLICY IF EXISTS "Tagged users can approve/reject" ON public.memory_tags;
DROP POLICY IF EXISTS "mf_tag_update" ON public.memory_tags;
DROP POLICY IF EXISTS "mf_tag_update_guard" ON public.memory_tags;
DROP POLICY IF EXISTS "Users can view tags involving them" ON public.memory_tags;
DROP POLICY IF EXISTS "Users can insert tags they create" ON public.memory_tags;
DROP POLICY IF EXISTS "Tagged users can update their tags" ON public.memory_tags;
DROP POLICY IF EXISTS "Tag creators can delete tags" ON public.memory_tags;
DROP POLICY IF EXISTS "Participants can view legitimate memory tags" ON public.memory_tags;
DROP POLICY IF EXISTS "Memory owners can tag eligible friends" ON public.memory_tags;
DROP POLICY IF EXISTS "Tagged users can respond to legitimate tags" ON public.memory_tags;
DROP POLICY IF EXISTS "Owners or tagged users can remove tags" ON public.memory_tags;

CREATE POLICY "Participants can view legitimate memory tags"
  ON public.memory_tags FOR SELECT TO authenticated
  USING (
    private.is_valid_memory_tag(memory_id, user_id)
    AND (
      auth.uid() = user_id
      OR private.is_memory_owner(memory_id, auth.uid())
    )
  );

CREATE POLICY "Memory owners can tag eligible friends"
  ON public.memory_tags FOR INSERT TO authenticated
  WITH CHECK (
    user_id <> auth.uid()
    AND status = 'pending'
    AND private.is_memory_owner(memory_id, auth.uid())
    AND private.are_accepted_friends(auth.uid(), user_id)
  );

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

CREATE POLICY "Owners or tagged users can remove tags"
  ON public.memory_tags FOR DELETE TO authenticated
  USING (
    private.is_memory_owner(memory_id, auth.uid())
    OR auth.uid() = user_id
  );

-- 5. Harden RLS policies on public.memories
DROP POLICY IF EXISTS "mf_memory_read" ON public.memories;
DROP POLICY IF EXISTS "Tagged users can view tagged memories" ON public.memories;
DROP POLICY IF EXISTS "Users can view own memories" ON public.memories;
DROP POLICY IF EXISTS "Tagged users can view approved legitimate tagged memories" ON public.memories;
DROP POLICY IF EXISTS "Users can insert own memories" ON public.memories;
DROP POLICY IF EXISTS "Users can update own memories" ON public.memories;
DROP POLICY IF EXISTS "Users can delete own memories" ON public.memories;

CREATE POLICY "Users can view own memories"
  ON public.memories FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Tagged users can view approved legitimate tagged memories"
  ON public.memories FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.memory_tags mt
      WHERE mt.memory_id = memories.id
        AND mt.user_id = auth.uid()
        AND mt.user_id <> memories.user_id
        AND mt.status = 'approved'
    )
  );

CREATE POLICY "Users can insert own memories"
  ON public.memories FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own memories"
  ON public.memories FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own memories"
  ON public.memories FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 6. Harden RLS policies on public.friendships
DROP POLICY IF EXISTS "Users can send friend requests" ON public.friendships;
DROP POLICY IF EXISTS "Users can view their own friendships" ON public.friendships;
DROP POLICY IF EXISTS "Users can accept/reject requests" ON public.friendships;
DROP POLICY IF EXISTS "mf_friend_insert" ON public.friendships;
DROP POLICY IF EXISTS "mf_friend_insert_guard" ON public.friendships;
DROP POLICY IF EXISTS "mf_friend_read" ON public.friendships;
DROP POLICY IF EXISTS "mf_friend_read_guard" ON public.friendships;
DROP POLICY IF EXISTS "mf_friend_update" ON public.friendships;
DROP POLICY IF EXISTS "mf_friend_update_guard" ON public.friendships;
DROP POLICY IF EXISTS "Users can view own friendships" ON public.friendships;
DROP POLICY IF EXISTS "Users can insert friend requests" ON public.friendships;
DROP POLICY IF EXISTS "Users can insert pending friend requests" ON public.friendships;
DROP POLICY IF EXISTS "Users can update friendships they received" ON public.friendships;
DROP POLICY IF EXISTS "Addressee can respond to pending friendships" ON public.friendships;
DROP POLICY IF EXISTS "Users can delete own friendships" ON public.friendships;

CREATE POLICY "Users can view own friendships"
  ON public.friendships FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR auth.uid() = friend_id);

CREATE POLICY "Users can insert pending friend requests"
  ON public.friendships FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND user_id <> friend_id
    AND status = 'pending'
    AND NOT private.friendship_pair_exists(user_id, friend_id)
  );

CREATE POLICY "Addressee can respond to pending friendships"
  ON public.friendships FOR UPDATE TO authenticated
  USING (auth.uid() = friend_id AND status = 'pending')
  WITH CHECK (auth.uid() = friend_id AND status IN ('accepted', 'declined'));

CREATE POLICY "Users can delete own friendships"
  ON public.friendships FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR auth.uid() = friend_id);

-- 7. Harden RLS policies on public.profiles (protect birthdate/connections PII)
DROP POLICY IF EXISTS "Profiles are searchable by authenticated users" ON public.profiles;
DROP POLICY IF EXISTS "Authenticated users can search profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;

CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 8. Privacy-preserving RPCs for profile search, connected display names, and pending invitations
CREATE OR REPLACE FUNCTION public.search_profiles(search_term text)
RETURNS TABLE (
  user_id uuid,
  name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $$
  SELECT p.user_id, p.name
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL
    AND p.user_id <> auth.uid()
    AND pg_catalog.length(pg_catalog.btrim(COALESCE(search_term, ''))) > 0
    AND p.name ILIKE '%' || pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(pg_catalog.btrim(search_term), '!', '!!'), '%', '!%'), '_', '!_') || '%' ESCAPE '!'
  ORDER BY p.name ASC
  LIMIT 10;
$$;

CREATE OR REPLACE FUNCTION public.get_profile_names(user_ids uuid[])
RETURNS TABLE (
  user_id uuid,
  name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $$
  SELECT p.user_id, p.name
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL
    AND p.user_id = ANY(COALESCE(user_ids, ARRAY[]::uuid[]))
    AND (
      p.user_id = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.friendships f
        WHERE f.status IN ('pending', 'accepted')
          AND (
            (f.user_id = auth.uid() AND f.friend_id = p.user_id)
            OR (f.friend_id = auth.uid() AND f.user_id = p.user_id)
          )
      )
      OR EXISTS (
        SELECT 1
        FROM public.memory_tags mt
        JOIN public.memories m ON m.id = mt.memory_id
        WHERE private.is_valid_memory_tag(mt.memory_id, mt.user_id)
          AND (
            (mt.user_id = auth.uid() AND m.user_id = p.user_id)
            OR (m.user_id = auth.uid() AND mt.user_id = p.user_id)
          )
      )
    );
$$;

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
    mt.id,
    mt.memory_id,
    m.user_id,
    COALESCE(p.name, 'Someone') AS tagged_by_name,
    'Invited you to a shared memory'::text AS invitation_message,
    mt.created_at
  FROM public.memory_tags mt
  INNER JOIN public.memories m ON m.id = mt.memory_id
  LEFT JOIN public.profiles p ON p.user_id = m.user_id
  WHERE auth.uid() IS NOT NULL
    AND mt.user_id = auth.uid()
    AND mt.status = 'pending'
    AND mt.user_id <> m.user_id
  ORDER BY mt.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.search_profiles(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_profile_names(uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_pending_tag_notifications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_profiles(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_profile_names(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_pending_tag_notifications() TO authenticated;

-- 9. Supporting indexes for RLS & query paths
CREATE INDEX IF NOT EXISTS idx_memories_user_id ON public.memories (user_id);
CREATE INDEX IF NOT EXISTS idx_memory_tags_user_status ON public.memory_tags (user_id, status);
CREATE INDEX IF NOT EXISTS idx_memory_tags_memory_id ON public.memory_tags (memory_id);
CREATE INDEX IF NOT EXISTS idx_friendships_friend_status ON public.friendships (friend_id, status);
