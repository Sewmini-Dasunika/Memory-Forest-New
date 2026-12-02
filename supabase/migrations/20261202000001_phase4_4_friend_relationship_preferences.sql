-- Phase 4.4: private relationship categories and nicknames per forest owner.
-- Preferences are presentation-only and never grant access to memories/profiles.

DO $$
BEGIN
  IF to_regclass('public.friendships') IS NULL OR to_regclass('auth.users') IS NULL
     OR to_regnamespace('private') IS NULL THEN
    RAISE EXCEPTION 'Phase 4.4 preferences require Supabase auth, the reconciled friendships table, and the private schema';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'friendships' AND column_name = 'user_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'friendships' AND column_name = 'friend_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'friendships' AND column_name = 'status'
  ) THEN
    RAISE EXCEPTION 'Phase 4.4 halted: friendships must use the audited user_id/friend_id/status schema';
  END IF;
END
$$;

CREATE TABLE public.friend_relationship_preferences (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  friend_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'other',
  nickname text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT friend_relationship_preferences_pkey PRIMARY KEY (user_id, friend_id),
  CONSTRAINT friend_relationship_preferences_not_self CHECK (user_id <> friend_id),
  CONSTRAINT friend_relationship_preferences_category_check CHECK (
    category IN (
      'family_member',
      'family_friend',
      'relative',
      'school_friend',
      'university_friend',
      'colleague',
      'other'
    )
  ),
  CONSTRAINT friend_relationship_preferences_nickname_length CHECK (
    nickname IS NULL OR char_length(nickname) <= 80
  )
);

CREATE INDEX friend_relationship_preferences_friend_idx
ON public.friend_relationship_preferences (friend_id, user_id);

ALTER TABLE public.friend_relationship_preferences ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION private.can_manage_friend_relationship_preference(p_friend_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $$
  SELECT auth.uid() IS NOT NULL
    AND p_friend_id <> auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.friendships AS friendship
      WHERE friendship.status IN ('pending', 'accepted')
        AND (
          (friendship.user_id = auth.uid() AND friendship.friend_id = p_friend_id)
          OR (friendship.friend_id = auth.uid() AND friendship.user_id = p_friend_id)
        )
    );
$$;

REVOKE ALL ON FUNCTION private.can_manage_friend_relationship_preference(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_manage_friend_relationship_preference(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.set_friend_relationship_preference_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.set_friend_relationship_preference_updated_at() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.set_friend_relationship_preference_updated_at() TO authenticated;

CREATE TRIGGER trg_friend_relationship_preferences_updated_at
  BEFORE UPDATE ON public.friend_relationship_preferences
  FOR EACH ROW EXECUTE FUNCTION private.set_friend_relationship_preference_updated_at();

CREATE OR REPLACE FUNCTION private.cleanup_friend_relationship_preferences()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $$
BEGIN
  IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND NEW.status = 'declined') THEN
    DELETE FROM public.friend_relationship_preferences AS preference
    WHERE (preference.user_id = OLD.user_id AND preference.friend_id = OLD.friend_id)
       OR (preference.user_id = OLD.friend_id AND preference.friend_id = OLD.user_id);
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.cleanup_friend_relationship_preferences() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.cleanup_friend_relationship_preferences() TO authenticated;

CREATE TRIGGER trg_cleanup_friend_relationship_preferences
  AFTER DELETE OR UPDATE ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION private.cleanup_friend_relationship_preferences();

REVOKE ALL ON public.friend_relationship_preferences FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.friend_relationship_preferences TO authenticated;

CREATE POLICY "Users can view their own relationship preferences"
ON public.friend_relationship_preferences
FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Users can create preferences for their friendship participants"
ON public.friend_relationship_preferences
FOR INSERT TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND private.can_manage_friend_relationship_preference(friend_id)
);

CREATE POLICY "Users can update their own relationship preferences"
ON public.friend_relationship_preferences
FOR UPDATE TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND private.can_manage_friend_relationship_preference(friend_id)
);

CREATE POLICY "Users can delete their own relationship preferences"
ON public.friend_relationship_preferences
FOR DELETE TO authenticated
USING (user_id = (SELECT auth.uid()));
