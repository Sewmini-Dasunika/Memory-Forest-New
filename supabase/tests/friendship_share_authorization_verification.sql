-- Phase 1 friendship/share authorization regression verification.
-- Apply 20261210000001_friendship_share_authorization.sql to a disposable or
-- test Supabase database first. This script uses synthetic rows in one
-- transaction and rolls them back; it does not call the Storage signing API.
-- Run in the Supabase SQL Editor as postgres, or with an equivalent psql role.

BEGIN;

DO $$
DECLARE
  v_owner_id       uuid := '8a100000-0000-4000-8000-000000000001';
  v_recipient_id   uuid := '8a100000-0000-4000-8000-000000000002';
  v_reverse_owner  uuid := '8a100000-0000-4000-8000-000000000003';
  v_reverse_friend uuid := '8a100000-0000-4000-8000-000000000004';
  v_other_owner    uuid := '8a100000-0000-4000-8000-000000000005';
  v_other_friend   uuid := '8a100000-0000-4000-8000-000000000006';
  v_stranger_id    uuid := '8a100000-0000-4000-8000-000000000007';
  v_approved_id    uuid := '8a200000-0000-4000-8000-000000000001';
  v_pending_id     uuid := '8a200000-0000-4000-8000-000000000002';
  v_rejected_id    uuid := '8a200000-0000-4000-8000-000000000003';
  v_reverse_mem_id uuid := '8a200000-0000-4000-8000-000000000004';
  v_unrelated_id   uuid := '8a200000-0000-4000-8000-000000000005';
  v_friendship_id  uuid;
  v_new_tag_id     uuid;
  v_count          integer;
  v_rows           integer;
  v_failed         boolean;
  v_owner_media    text;
  v_pending_media  text;
  v_rejected_media text;
  v_reverse_media text;
  v_other_media    text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'trg_cleanup_memory_shares_on_friendship_delete'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'Friendship cleanup trigger is missing; apply the Phase 1 migration first';
  END IF;

  INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
  VALUES
    (v_owner_id,       '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'phase1-owner@example.test',       'x', now(), now(), now()),
    (v_recipient_id,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'phase1-recipient@example.test',   'x', now(), now(), now()),
    (v_reverse_owner,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'phase1-reverse-owner@example.test','x', now(), now(), now()),
    (v_reverse_friend, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'phase1-reverse-friend@example.test','x', now(), now(), now()),
    (v_other_owner,    '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'phase1-other-owner@example.test', 'x', now(), now(), now()),
    (v_other_friend,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'phase1-other-friend@example.test','x', now(), now(), now()),
    (v_stranger_id,    '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'phase1-stranger@example.test',   'x', now(), now(), now());

  INSERT INTO public.friendships (user_id, friend_id, status)
  VALUES
    (v_owner_id, v_recipient_id, 'accepted'),
    (v_reverse_friend, v_reverse_owner, 'accepted'),
    (v_other_owner, v_other_friend, 'accepted');

  INSERT INTO public.memories (id, user_id, image_url, description, emotion, memory_date, event_name)
  VALUES
    (v_approved_id, v_owner_id, 'memory-media/approved.jpg', 'Authorized share test', 'Happy', '2025-01-01', 'Approved'),
    (v_pending_id, v_owner_id, 'memory-media/pending.jpg', 'Pending share test', 'Normal', '2025-01-02', 'Pending'),
    (v_rejected_id, v_owner_id, 'memory-media/rejected.jpg', 'Rejected share test', 'Sad', '2025-01-03', 'Rejected'),
    (v_reverse_mem_id, v_reverse_owner, 'memory-media/reverse.jpg', 'Reciprocal friendship test', 'Special', '2025-01-04', 'Reverse'),
    (v_unrelated_id, v_other_owner, 'memory-media/unrelated.jpg', 'Unrelated friendship test', 'Happy', '2025-01-05', 'Unrelated');

  INSERT INTO public.memory_tags (memory_id, user_id, status)
  VALUES
    (v_approved_id, v_recipient_id, 'approved'),
    (v_pending_id, v_recipient_id, 'pending'),
    (v_rejected_id, v_recipient_id, 'rejected'),
    (v_reverse_mem_id, v_reverse_friend, 'approved'),
    (v_unrelated_id, v_other_friend, 'approved');

  INSERT INTO public.personal_memory_placements (user_id, memory_id)
  VALUES
    (v_recipient_id, v_approved_id),
    (v_reverse_friend, v_reverse_mem_id),
    (v_other_friend, v_unrelated_id);

  v_owner_media := v_owner_id::text || '/' || v_approved_id::text || '/owner.jpg';
  v_pending_media := v_owner_id::text || '/' || v_pending_id::text || '/pending.jpg';
  v_rejected_media := v_owner_id::text || '/' || v_rejected_id::text || '/rejected.jpg';
  v_reverse_media := v_reverse_owner::text || '/' || v_reverse_mem_id::text || '/reverse.jpg';
  v_other_media := v_other_owner::text || '/' || v_unrelated_id::text || '/unrelated.jpg';
  INSERT INTO storage.objects (bucket_id, name)
  VALUES
    ('memory-media', v_owner_media),
    ('memory-media', v_pending_media),
    ('memory-media', v_rejected_media),
    ('memory-media', v_reverse_media),
    ('memory-media', v_other_media);

  -- Owner reads remain available regardless of sharing state.
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id::text, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id = v_approved_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Owner cannot read their own memory';
  END IF;
  SELECT COUNT(*) INTO v_count FROM storage.objects WHERE bucket_id = 'memory-media' AND name = v_owner_media;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Owner cannot read their own private media';
  END IF;

  -- Approved sharing works only with an accepted friendship; pending and
  -- rejected invitations do not expose memory, media, or tree placement.
  PERFORM set_config('request.jwt.claim.sub', v_recipient_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_recipient_id::text, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id = v_approved_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Approved recipient with an accepted friendship cannot read the shared memory';
  END IF;
  SELECT COUNT(*) INTO v_count FROM storage.objects WHERE bucket_id = 'memory-media' AND name = v_owner_media;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Approved recipient with an accepted friendship cannot read shared media';
  END IF;
  SELECT COUNT(*) INTO v_count FROM public.personal_memory_placements WHERE memory_id = v_approved_id AND user_id = v_recipient_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Approved recipient placement is not visible';
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id IN (v_pending_id, v_rejected_id);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Pending or rejected invitation exposed a memory';
  END IF;
  SELECT COUNT(*) INTO v_count
  FROM storage.objects
  WHERE bucket_id = 'memory-media' AND name IN (v_pending_media, v_rejected_media);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Pending or rejected invitation exposed private media';
  END IF;

  v_failed := false;
  BEGIN
    INSERT INTO public.personal_memory_placements (user_id, memory_id)
    VALUES (v_recipient_id, v_pending_id);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := true;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Pending invite was allowed to create a Personal Tree placement';
  END IF;

  -- A user without a share cannot read private media.
  PERFORM set_config('request.jwt.claim.sub', v_stranger_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_stranger_id::text, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count FROM storage.objects WHERE bucket_id = 'memory-media' AND name = v_owner_media;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Unrelated user read private memory media';
  END IF;

  -- Owner removes the friendship row in its stored direction. Tags of all
  -- statuses and recipient placements must be invalidated in both directions.
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id::text, 'role', 'authenticated')::text, true);
  DELETE FROM public.friendships
  WHERE user_id = v_owner_id AND friend_id = v_recipient_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'Friendship owner could not remove the friendship';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_recipient_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_recipient_id::text, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id IN (v_approved_id, v_pending_id, v_rejected_id);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Former friend still reads previously tagged memories after removal';
  END IF;
  SELECT COUNT(*) INTO v_count
  FROM storage.objects
  WHERE bucket_id = 'memory-media' AND name IN (v_owner_media, v_pending_media, v_rejected_media);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Former friend still reads private media after removal';
  END IF;
  SELECT COUNT(*) INTO v_count FROM public.personal_memory_placements WHERE memory_id = v_approved_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Revoked Personal Tree placement remains visible';
  END IF;
  SELECT COUNT(*) INTO v_count FROM public.get_pending_tag_notifications();
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Friendship removal did not invalidate pending sharing invitations';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id::text, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count FROM public.memories
  WHERE id IN (v_approved_id, v_pending_id, v_rejected_id);
  IF v_count <> 3 THEN
    RAISE EXCEPTION 'Friendship removal deleted or hid memories from their owner';
  END IF;
  SELECT COUNT(*) INTO v_count
  FROM storage.objects
  WHERE bucket_id = 'memory-media'
    AND name IN (v_owner_media, v_pending_media, v_rejected_media);
  IF v_count <> 3 THEN
    RAISE EXCEPTION 'Friendship removal deleted or hid owner-uploaded media';
  END IF;

  -- Re-establishing friendship does not restore the deleted tag. A new
  -- invitation must remain pending until the recipient approves it.
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id::text, 'role', 'authenticated')::text, true);
  INSERT INTO public.friendships (user_id, friend_id, status)
  VALUES (v_owner_id, v_recipient_id, 'pending')
  RETURNING id INTO v_friendship_id;

  PERFORM set_config('request.jwt.claim.sub', v_recipient_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_recipient_id::text, 'role', 'authenticated')::text, true);
  UPDATE public.friendships SET status = 'accepted' WHERE id = v_friendship_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'Recipient could not accept the re-established friendship';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id::text, 'role', 'authenticated')::text, true);
  INSERT INTO public.memory_tags (memory_id, user_id, status)
  VALUES (v_approved_id, v_recipient_id, 'pending')
  RETURNING id INTO v_new_tag_id;

  PERFORM set_config('request.jwt.claim.sub', v_recipient_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_recipient_id::text, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id = v_approved_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Re-established friendship or pending invitation restored old memory access';
  END IF;
  SELECT COUNT(*) INTO v_count FROM storage.objects WHERE bucket_id = 'memory-media' AND name = v_owner_media;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Re-established friendship or pending invitation restored old media access';
  END IF;
  UPDATE public.memory_tags SET status = 'approved' WHERE id = v_new_tag_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'Recipient could not approve fresh sharing consent';
  END IF;
  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id = v_approved_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Fresh approved share did not restore authorized memory access';
  END IF;

  -- The recipient can also remove the friendship. This verifies deletion
  -- authorization when initiated from the other participant's account.
  DELETE FROM public.friendships
  WHERE user_id = v_owner_id AND friend_id = v_recipient_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'Recipient could not remove the friendship';
  END IF;
  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id = v_approved_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Recipient-initiated removal did not revoke shared access';
  END IF;

  -- The reverse-stored friendship row is also cleaned. Its owner initiates
  -- deletion while the row columns are friend_id/user_id in reverse order.
  PERFORM set_config('request.jwt.claim.sub', v_reverse_friend::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_reverse_friend::text, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id = v_reverse_mem_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Reciprocal-direction approved share was not readable before removal';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', v_reverse_owner::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_reverse_owner::text, 'role', 'authenticated')::text, true);
  DELETE FROM public.friendships
  WHERE user_id = v_reverse_friend AND friend_id = v_reverse_owner;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'Friendship removal in reciprocal row direction failed';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_reverse_friend::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_reverse_friend::text, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id = v_reverse_mem_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Reverse-direction former friend still reads the shared memory';
  END IF;
  SELECT COUNT(*) INTO v_count FROM storage.objects WHERE bucket_id = 'memory-media' AND name = v_reverse_media;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Reverse-direction former friend still reads shared media';
  END IF;
  SELECT COUNT(*) INTO v_count FROM public.personal_memory_placements WHERE memory_id = v_reverse_mem_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Reverse-direction revoked placement remains visible';
  END IF;

  -- Deleting either relationship must not affect unrelated friendships,
  -- approved shares, media, or placements.
  PERFORM set_config('request.jwt.claim.sub', v_other_friend::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_other_friend::text, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count FROM public.friendships
  WHERE status = 'accepted'
    AND ((user_id = v_other_owner AND friend_id = v_other_friend)
      OR (user_id = v_other_friend AND friend_id = v_other_owner));
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Unrelated accepted friendship was changed';
  END IF;
  SELECT COUNT(*) INTO v_count FROM public.memories WHERE id = v_unrelated_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Unrelated approved memory share was changed';
  END IF;
  SELECT COUNT(*) INTO v_count FROM storage.objects WHERE bucket_id = 'memory-media' AND name = v_other_media;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Unrelated approved media share was changed';
  END IF;
  SELECT COUNT(*) INTO v_count FROM public.personal_memory_placements
  WHERE memory_id = v_unrelated_id AND user_id = v_other_friend;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Unrelated Personal Tree placement was changed';
  END IF;

  RESET ROLE;
  RAISE NOTICE 'Friendship/share authorization verification passed. All synthetic rows will roll back.';
END
$$;

ROLLBACK;
