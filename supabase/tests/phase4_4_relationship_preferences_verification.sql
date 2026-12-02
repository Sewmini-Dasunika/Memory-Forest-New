-- Phase 4.4 relationship preference policy checks.
-- Run after manually reviewing/applying the migration. This script uses no
-- account or memory fixtures and does not modify production rows.

DO $$
DECLARE
  v_count integer;
  v_definition text;
BEGIN
  IF to_regclass('public.friend_relationship_preferences') IS NULL
     OR to_regprocedure('private.can_manage_friend_relationship_preference(uuid)') IS NULL
     OR to_regprocedure('private.cleanup_friend_relationship_preferences()') IS NULL THEN
    RAISE EXCEPTION 'Phase 4.4 check failed: migration objects are missing';
  END IF;

  SELECT count(*) INTO v_count
  FROM pg_class
  WHERE oid = 'public.friend_relationship_preferences'::regclass
    AND relrowsecurity;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Phase 4.4 check failed: preferences must have RLS enabled';
  END IF;

  SELECT count(*) INTO v_count
  FROM pg_constraint
  WHERE conrelid = 'public.friend_relationship_preferences'::regclass
    AND contype = 'p'
    AND pg_get_constraintdef(oid) LIKE '%(user_id, friend_id)%';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Phase 4.4 check failed: preferences must be unique per owner/friend UUID pair';
  END IF;

  SELECT count(*) INTO v_count
  FROM pg_constraint
  WHERE conrelid = 'public.friend_relationship_preferences'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%user_id <> friend_id%';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Phase 4.4 check failed: self-relationship preferences must be rejected';
  END IF;

  SELECT count(*) INTO v_count
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'friend_relationship_preferences'
    AND policyname IN (
      'Users can view their own relationship preferences',
      'Users can create preferences for their friendship participants',
      'Users can update their own relationship preferences',
      'Users can delete their own relationship preferences'
    );
  IF v_count <> 4 THEN
    RAISE EXCEPTION 'Phase 4.4 check failed: expected four owner-scoped policies';
  END IF;

  SELECT pg_get_functiondef(
    'private.can_manage_friend_relationship_preference(uuid)'::regprocedure
  ) INTO v_definition;
  IF v_definition NOT LIKE '%auth.uid()%'
     OR v_definition NOT LIKE '%friendship.status IN (''pending'', ''accepted'')%'
     OR v_definition NOT LIKE '%friendship.user_id = auth.uid()%'
     OR v_definition NOT LIKE '%friendship.friend_id = auth.uid()%' THEN
    RAISE EXCEPTION 'Phase 4.4 check failed: helper must allow only the current user and a pending/accepted participant';
  END IF;

  SELECT pg_get_functiondef(
    'private.cleanup_friend_relationship_preferences()'::regprocedure
  ) INTO v_definition;
  IF v_definition NOT LIKE '%SECURITY DEFINER%'
     OR v_definition NOT LIKE '%row_security%'
     OR v_definition NOT LIKE '%NEW.status = ''declined''%'
     OR v_definition NOT LIKE '%OLD.friend_id%' THEN
    RAISE EXCEPTION 'Phase 4.4 check failed: cleanup must remove both directions on decline/delete';
  END IF;

  SELECT count(*) INTO v_count
  FROM pg_trigger
  WHERE tgrelid = 'public.friendships'::regclass
    AND tgname = 'trg_cleanup_friend_relationship_preferences'
    AND NOT tgisinternal;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Phase 4.4 check failed: friendship cleanup trigger is missing';
  END IF;

  IF has_table_privilege('anon', 'public.friend_relationship_preferences', 'SELECT')
     OR has_table_privilege('anon', 'public.friend_relationship_preferences', 'INSERT')
     OR NOT has_table_privilege('authenticated', 'public.friend_relationship_preferences', 'SELECT')
     OR NOT has_table_privilege('authenticated', 'public.friend_relationship_preferences', 'INSERT') THEN
    RAISE EXCEPTION 'Phase 4.4 check failed: preference table grants do not match authenticated-only access';
  END IF;

  RAISE NOTICE 'All Phase 4.4 relationship preference structure checks passed';
END
$$;
