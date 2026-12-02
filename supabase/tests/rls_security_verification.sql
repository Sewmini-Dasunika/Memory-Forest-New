-- Phase 2A.2 Comprehensive Security Regression Verification Script
-- Non-destructive: executes inside a transaction and rolls back at the end.
-- Uses isolated synthetic UUIDs only (never modifies real user records).
-- Run via Supabase SQL Editor (postgres role) or `psql` after applying
-- the reviewed Phase 2A.2 and Phase 2B migrations.

BEGIN;

DO $$
DECLARE
  v_owner_id      uuid := '11111111-1111-4111-8111-111111111111';
  v_friend_id     uuid := '22222222-2222-4222-8222-222222222222';
  v_stranger_id   uuid := '33333333-3333-4333-8333-333333333333';
  v_memory_id     uuid := '44444444-4444-4444-8444-444444444444';
  v_memory2_id    uuid := '55555555-5555-4555-8555-555555555555';
  v_memory3_id    uuid := '77777777-7777-4777-8777-777777777777';
  v_tag_id        uuid;
  v_tag2_id       uuid;
  v_tag3_id       uuid;
  v_count         integer;
  v_updated       integer;
  v_deleted       integer;
  v_failed        boolean;
  v_inv_msg       text;
  v_bad_policies  text;
  v_storage_count integer;
BEGIN
  -- -------------------------------------------------------------------------
  -- [Test 21] Verify RLS is enabled on all core tables and no legacy policies remain
  -- -------------------------------------------------------------------------
  SELECT COUNT(*) INTO v_count
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname IN ('profiles', 'memories', 'friendships', 'memory_tags')
    AND c.relrowsecurity = true;

  IF v_count <> 4 THEN
    RAISE EXCEPTION 'Test 21 failed: expected RLS enabled on all 4 tables, found %', v_count;
  END IF;

  SELECT string_agg(tablename || '.' || policyname, ', ') INTO v_bad_policies
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename IN ('profiles', 'memories', 'friendships', 'memory_tags')
    AND policyname NOT IN (
      'Participants can view legitimate memory tags',
      'Memory owners can tag eligible friends',
      'Tagged users can respond to legitimate tags',
      'Owners or tagged users can remove tags',
      'Users can view own memories',
      'Tagged users can view approved legitimate tagged memories',
      'Users can insert own memories',
      'Users can update own memories',
      'Users can delete own memories',
      'Users can view own friendships',
      'Users can insert pending friend requests',
      'Addressee can respond to pending friendships',
      'Users can delete own friendships',
      'Users can view own profile',
      'Users can insert own profile',
      'Users can update own profile'
    );

  IF v_bad_policies IS NOT NULL THEN
    RAISE EXCEPTION 'Test 21 failed: unexpected/legacy RLS policies active: %', v_bad_policies;
  END IF;

  -- [Test 22] Verify the private media bucket configuration and supported MIME set
  SELECT COUNT(*) INTO v_storage_count
  FROM storage.buckets
  WHERE id = 'memory-media'
    AND public = false
    AND file_size_limit = 52428800
    AND allowed_mime_types @> ARRAY[
      'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'
    ]::text[]
    AND ARRAY[
      'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'
    ]::text[] @> allowed_mime_types;

  IF v_storage_count <> 1 THEN
    RAISE EXCEPTION 'Test 22 failed: memory-media must be private, limited to 50 MB, and use only the six supported MIME types';
  END IF;

  -- [Test 23] Ensure the SELECT restriction cannot be bypassed by another
  -- permissive storage policy and only approved tagged recipients may share.
  SELECT COUNT(*) INTO v_storage_count
  FROM pg_policies
  WHERE schemaname = 'storage'
    AND tablename = 'objects'
    AND policyname = 'Memory media access is owner or approved tag only'
    AND permissive = 'RESTRICTIVE'
    AND 'public' = ANY(roles)
    AND cmd = 'SELECT'
    AND qual LIKE '%approved%'
    AND qual LIKE '%memory-media%';

  IF v_storage_count <> 1 THEN
    RAISE EXCEPTION 'Test 23 failed: restrictive owner/approved-tag media SELECT policy is missing or incomplete';
  END IF;

  -- [Test 24] Require restrictive owner-folder gates for every storage write.
  SELECT COUNT(*) INTO v_storage_count
  FROM pg_policies
  WHERE schemaname = 'storage'
    AND tablename = 'objects'
    AND permissive = 'RESTRICTIVE'
    AND 'public' = ANY(roles)
    AND policyname IN (
      'Memory media uploads require owner folder',
      'Memory media updates require owner folder',
      'Memory media deletes require owner folder'
    );

  IF v_storage_count <> 3 THEN
    RAISE EXCEPTION 'Test 24 failed: one or more restrictive owner-folder storage write policies are missing';
  END IF;

  -- [Test 12] Verify get_pending_tag_notifications() output columns exclude private media/description/emotion
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'get_pending_tag_notifications'
      AND (
        'memory_image' = ANY(p.proargnames)
        OR 'memory_description' = ANY(p.proargnames)
        OR 'memory_emotion' = ANY(p.proargnames)
      )
  ) THEN
    RAISE EXCEPTION 'Test 12 failed: get_pending_tag_notifications still declares private memory columns';
  END IF;

  -- -------------------------------------------------------------------------
  -- Seed isolated synthetic users, profiles, accepted friendship, and memories
  -- -------------------------------------------------------------------------
  INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
  VALUES
    (v_owner_id,    '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'audit-owner@example.test',    'x', now(), now(), now()),
    (v_friend_id,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'audit-friend@example.test',   'x', now(), now(), now()),
    (v_stranger_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'audit-stranger@example.test', 'x', now(), now(), now());

  INSERT INTO public.profiles (user_id, name, birthdate, connections)
  VALUES
    (v_owner_id,    'Audit Owner',    '1995-05-10', ARRAY['PrivateConn1']),
    (v_friend_id,   'Audit Friend',   '1996-07-15', ARRAY['PrivateConn2']),
    (v_stranger_id, 'Audit Stranger', '1997-08-20', ARRAY['PrivateConn3']);

  INSERT INTO public.friendships (user_id, friend_id, status)
  VALUES (v_owner_id, v_friend_id, 'accepted');

  INSERT INTO public.memories (id, user_id, image_url, description, emotion, memory_date, event_name)
  VALUES
    (v_memory_id,  v_owner_id, 'private-bucket/secret1.jpg', 'Secret mountain hike details', 'Happy',   '2025-06-01', 'Hike'),
    (v_memory2_id, v_owner_id, 'private-bucket/secret2.jpg', 'Secret birthday dinner notes', 'Special', '2025-07-01', 'Birthday'),
    (v_memory3_id, v_owner_id, 'private-bucket/secret3.jpg', 'Secret revocable memory',      'Sad',     '2025-08-01', 'Private event');

  -- -------------------------------------------------------------------------
  -- [Test 10 & Test 20] Verify anon role restrictions
  -- -------------------------------------------------------------------------
  PERFORM set_config('role', 'anon', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);

  IF current_user <> 'anon' OR auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'Test 20 failed: expected role=anon and auth.uid() IS NULL (got role=%, uid=%)', current_user, auth.uid();
  END IF;

  v_failed := false;
  BEGIN
    PERFORM * FROM public.get_pending_tag_notifications();
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Test 10a failed: anon executed get_pending_tag_notifications()';
  END IF;

  v_failed := false;
  BEGIN
    PERFORM * FROM public.search_profiles('Audit');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Test 10b failed: anon executed search_profiles()';
  END IF;

  v_failed := false;
  BEGIN
    PERFORM * FROM public.get_profile_names(ARRAY[v_owner_id]);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Test 10c failed: anon executed get_profile_names()';
  END IF;

  v_failed := false;
  BEGIN
    PERFORM private.is_memory_owner(v_memory_id, v_owner_id);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Test 10d failed: anon accessed private.is_memory_owner()';
  END IF;

  -- -------------------------------------------------------------------------
  -- Switch to Owner (User A) + [Test 20] identity verification
  -- -------------------------------------------------------------------------
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id::text, 'role', 'authenticated')::text, true);

  IF current_user <> 'authenticated' OR auth.uid() IS DISTINCT FROM v_owner_id THEN
    RAISE EXCEPTION 'Test 20 failed: expected authenticated owner %, got role=% uid=%', v_owner_id, current_user, auth.uid();
  END IF;

  -- [Test 1] Memory owner can tag an eligible connected user (Friend) with pending status
  INSERT INTO public.memory_tags (memory_id, user_id, status)
  VALUES (v_memory_id, v_friend_id, 'pending')
  RETURNING id INTO v_tag_id;

  IF v_tag_id IS NULL THEN
    RAISE EXCEPTION 'Test 1 failed: owner could not tag accepted friend';
  END IF;

  -- [Test 3] Tag cannot be created with pre-approved status (even by owner)
  v_failed := false;
  BEGIN
    INSERT INTO public.memory_tags (memory_id, user_id, status)
    VALUES (v_memory2_id, v_friend_id, 'approved');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Test 3 failed: pre-approved tag insert was not blocked';
  END IF;

  -- Owner cannot tag non-friend Stranger
  v_failed := false;
  BEGIN
    INSERT INTO public.memory_tags (memory_id, user_id, status)
    VALUES (v_memory2_id, v_stranger_id, 'pending');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Owner was able to tag non-friend';
  END IF;

  -- Seed two additional legitimate pending tags for rejection & owner-revocation tests
  INSERT INTO public.memory_tags (memory_id, user_id, status)
  VALUES (v_memory2_id, v_friend_id, 'pending')
  RETURNING id INTO v_tag2_id;

  INSERT INTO public.memory_tags (memory_id, user_id, status)
  VALUES (v_memory3_id, v_friend_id, 'pending')
  RETURNING id INTO v_tag3_id;

  -- [Test 13] Memory owner cannot approve an invitation on behalf of its recipient
  UPDATE public.memory_tags SET status = 'approved' WHERE id = v_tag_id;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated <> 0 THEN
    RAISE EXCEPTION 'Test 13 failed: memory owner approved invitation on behalf of recipient';
  END IF;

  -- -------------------------------------------------------------------------
  -- Switch to Stranger (User C) + [Test 20] identity verification
  -- -------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claim.sub', v_stranger_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_stranger_id::text, 'role', 'authenticated')::text, true);

  IF current_user <> 'authenticated' OR auth.uid() IS DISTINCT FROM v_stranger_id THEN
    RAISE EXCEPTION 'Test 20 failed: expected authenticated stranger %, got role=% uid=%', v_stranger_id, current_user, auth.uid();
  END IF;

  -- [Test 2] Unrelated user cannot tag themselves in another user's memory
  v_failed := false;
  BEGIN
    INSERT INTO public.memory_tags (memory_id, user_id, status)
    VALUES (v_memory2_id, v_stranger_id, 'pending');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Test 2 failed: unrelated user tagged themselves in private memory';
  END IF;

  -- [Test 19] A user with no approved tag cannot read another user's memory or tag row
  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id = v_memory_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Test 19a failed: unapproved tag granted private memory access';
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.memory_tags WHERE id = v_tag_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Test 19b failed: unrelated user read another user tag';
  END IF;

  -- [Test 11] Unrelated authenticated user cannot access pending invitations
  SELECT COUNT(*) INTO v_count FROM public.get_pending_tag_notifications();
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Test 11 failed: unrelated user saw pending invitations (%)', v_count;
  END IF;

  -- [Test 6] Unrelated user cannot modify or approve another user's tag
  UPDATE public.memory_tags SET status = 'approved' WHERE id = v_tag_id;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated <> 0 THEN
    RAISE EXCEPTION 'Test 6 failed: unrelated user modified another user tag';
  END IF;

  -- [Test 16] Profile search/lookup does not expose birthdates or private profile fields
  SELECT COUNT(*) INTO v_count FROM public.profiles WHERE user_id = v_owner_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Test 16a failed: stranger selected another user profile row directly';
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.get_profile_names(ARRAY[v_owner_id]);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Test 16b failed: stranger enumerated unrelated profile via get_profile_names';
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.search_profiles('Audit Owner') WHERE user_id = v_owner_id AND name = 'Audit Owner';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Test 16c failed: search_profiles did not return expected public display name';
  END IF;

  -- [Test 17] Friendship requests cannot be inserted directly with accepted status or self-request
  v_failed := false;
  BEGIN
    INSERT INTO public.friendships (user_id, friend_id, status)
    VALUES (v_stranger_id, v_owner_id, 'accepted');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Test 17a failed: friend request inserted directly with accepted status';
  END IF;

  v_failed := false;
  BEGIN
    INSERT INTO public.friendships (user_id, friend_id, status)
    VALUES (v_stranger_id, v_stranger_id, 'pending');
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Test 17b failed: self-friendship request was allowed';
  END IF;

  -- -------------------------------------------------------------------------
  -- Switch to Friend (User B) + [Test 20] identity verification
  -- -------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claim.sub', v_friend_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_friend_id::text, 'role', 'authenticated')::text, true);

  IF current_user <> 'authenticated' OR auth.uid() IS DISTINCT FROM v_friend_id THEN
    RAISE EXCEPTION 'Test 20 failed: expected authenticated friend %, got role=% uid=%', v_friend_id, current_user, auth.uid();
  END IF;

  -- [Test 18] Duplicate reciprocal friendship request is blocked by RLS and unique index
  v_failed := false;
  BEGIN
    INSERT INTO public.friendships (user_id, friend_id, status)
    VALUES (v_friend_id, v_owner_id, 'pending');
  EXCEPTION WHEN insufficient_privilege OR unique_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Test 18a failed: reciprocal duplicate friendship insert was allowed under RLS';
  END IF;

  -- [Test 4 & Test 12] Legitimate tagged user sees generic invitation only, not private memory
  SELECT COUNT(*), MAX(invitation_message) INTO v_count, v_inv_msg
  FROM public.get_pending_tag_notifications()
  WHERE id = v_tag_id AND tagged_by_name = 'Audit Owner';
  IF v_count <> 1 OR v_inv_msg <> 'Invited you to a shared memory' THEN
    RAISE EXCEPTION 'Test 4/12 failed: unexpected pending invitation payload (count=%, msg=%)', v_count, v_inv_msg;
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id = v_memory_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Test 4 failed: pending tag granted direct memories table access';
  END IF;

  -- [Test 9] Users cannot alter protected tag identity fields
  v_failed := false;
  BEGIN
    UPDATE public.memory_tags SET memory_id = v_memory2_id WHERE id = v_tag_id;
  EXCEPTION WHEN raise_exception OR insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Test 9a failed: memory_id was mutated';
  END IF;

  v_failed := false;
  BEGIN
    UPDATE public.memory_tags SET user_id = v_stranger_id WHERE id = v_tag_id;
  EXCEPTION WHEN raise_exception OR insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
      RAISE EXCEPTION 'Test 9b failed: memory_tags.user_id was mutated';
  END IF;

  -- [Test 5] Legitimate tagged user can approve tag 1 & tag 3, and reject tag 2
  UPDATE public.memory_tags SET status = 'approved' WHERE id = v_tag_id;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated <> 1 THEN
    RAISE EXCEPTION 'Test 5a failed: friend could not approve tag 1';
  END IF;

  UPDATE public.memory_tags SET status = 'approved' WHERE id = v_tag3_id;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated <> 1 THEN
    RAISE EXCEPTION 'Test 5b failed: friend could not approve tag 3';
  END IF;

  UPDATE public.memory_tags SET status = 'rejected' WHERE id = v_tag2_id;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated <> 1 THEN
    RAISE EXCEPTION 'Test 5c failed: friend could not reject tag 2';
  END IF;

  -- [Test 14] Rejected invitations cannot be re-approved through unauthorized status changes
  v_failed := false;
  BEGIN
    UPDATE public.memory_tags SET status = 'approved' WHERE id = v_tag2_id;
  EXCEPTION WHEN raise_exception THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Test 14 failed: rejected invitation was re-approved';
  END IF;

  -- [Test 7] Approved tagged user can access shared memory 1
  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id = v_memory_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Test 7 failed: approved tagged user could not access shared memory';
  END IF;

  -- [Test 8] Rejected tag does not grant private memory 2 access
  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id = v_memory2_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Test 8a failed: rejected tag granted memory access';
  END IF;

  -- Recipient-side revocation (approved -> rejected) removes access immediately
  UPDATE public.memory_tags SET status = 'rejected' WHERE id = v_tag_id;
  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id = v_memory_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Test 8b failed: recipient-revoked tag still granted memory access';
  END IF;

  -- [Test 15] Memory owner can revoke shared access on tag 3 (delete tag -> friend loses access)
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id::text, 'role', 'authenticated')::text, true);
  IF auth.uid() IS DISTINCT FROM v_owner_id THEN
    RAISE EXCEPTION 'Test 20 failed: expected owner role restoration';
  END IF;

  DELETE FROM public.memory_tags WHERE id = v_tag3_id;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 1 THEN
    RAISE EXCEPTION 'Test 15a failed: memory owner could not delete tag to revoke access';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_friend_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_friend_id::text, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id = v_memory3_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Test 15b failed: friend still accessed memory after owner revoked tag';
  END IF;

  -- [Test 18b] Verify database unique index blocks concurrent reciprocal friendship race even bypassing RLS
  RESET ROLE;
  v_failed := false;
  BEGIN
    INSERT INTO public.friendships (user_id, friend_id, status)
    VALUES (v_friend_id, v_owner_id, 'pending');
  EXCEPTION WHEN unique_violation THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Test 18b failed: idx_friendships_unique_unordered_pair did not block reciprocal duplicate';
  END IF;

  RAISE NOTICE 'ALL 24 PHASE 2A.2 / PHASE 2B SECURITY VERIFICATION CHECKS PASSED';
END $$;

ROLLBACK;
