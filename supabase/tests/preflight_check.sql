-- Phase 2A.2 / Phase 2B Read-Only Preflight Check Script
-- Execute in Supabase SQL Editor (or psql) BEFORE applying
-- the reviewed Phase 2A.2 and Phase 2B migrations.
-- Contains SELECT queries only — makes zero modifications.

-- 1. Verify expected tables exist and whether RLS is currently enabled
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('profiles', 'memories', 'friendships', 'memory_tags')
ORDER BY c.relname;

-- 1b. Verify columns expected by the reconciled client and migration
SELECT
  table_name,
  column_name,
  data_type,
  is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    (table_name = 'friendships' AND column_name IN ('user_id', 'friend_id', 'status'))
    OR (table_name = 'memory_tags' AND column_name IN ('memory_id', 'user_id', 'status'))
    OR (table_name = 'memories' AND column_name IN ('user_id', 'event_name'))
  )
ORDER BY table_name, ordinal_position;

-- 2. Inspect all currently active RLS policies on target tables
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('profiles', 'memories', 'friendships', 'memory_tags')
ORDER BY tablename, cmd, policyname;

-- 2b. Inspect storage bucket settings and ALL policies. Existing permissive
-- policies can broaden access, so review them together with the Phase 2B
-- restrictive policies before deployment.
SELECT
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
FROM storage.buckets
WHERE id = 'memory-media';

SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
ORDER BY cmd, policyname;

-- 3. Inspect existing triggers and functions on public schema
SELECT
  event_object_table AS table_name,
  trigger_name,
  action_timing,
  event_manipulation,
  action_statement
FROM information_schema.triggers
WHERE event_object_schema = 'public'
  AND event_object_table IN ('profiles', 'memories', 'friendships', 'memory_tags')
ORDER BY event_object_table, trigger_name;

-- 4. Check for self-friendship rows (would block friendships_no_self_request CHECK constraint)
SELECT
  id,
  user_id,
  friend_id,
  status,
  created_at
FROM public.friendships
WHERE user_id = friend_id;

-- 5. Check for duplicate or reciprocal unordered friendship pairs (would block idx_friendships_unique_unordered_pair)
SELECT
  LEAST(user_id, friend_id) AS user_a,
  GREATEST(user_id, friend_id) AS user_b,
  COUNT(*) AS row_count,
  ARRAY_AGG(id ORDER BY created_at) AS friendship_ids,
  ARRAY_AGG(status ORDER BY created_at) AS statuses
FROM public.friendships
GROUP BY 1, 2
HAVING COUNT(*) > 1;

-- 6. Inspect observable tag integrity only (non-destructive).
-- The exported schema has no tag-sender column, so stored rows cannot prove
-- who created a historical tag or whether friendship existed when it was made.
SELECT
  mt.id,
  mt.memory_id,
  mt.user_id AS tag_recipient_user_id,
  m.user_id AS memory_owner_id,
  mt.status,
  mt.created_at,
  CASE
    WHEN m.id IS NULL THEN 'missing_memory'
    WHEN mt.user_id = m.user_id THEN 'self_tag'
    WHEN NOT EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.status = 'accepted'
        AND (
          (f.user_id = m.user_id AND f.friend_id = mt.user_id)
          OR (f.friend_id = m.user_id AND f.user_id = mt.user_id)
        )
    ) THEN 'not_currently_accepted_friends'
    ELSE 'currently_accepted_friends'
  END AS current_integrity_observation
FROM public.memory_tags mt
LEFT JOIN public.memories m ON m.id = mt.memory_id
ORDER BY mt.created_at DESC;

-- 7. Check PostgREST exposed schemas (verify `private` is NOT exposed)
SELECT current_setting('pgrst.db_schemas', true) AS postgrest_exposed_schemas;

-- 8. Row count baseline summary
SELECT 'profiles' AS table_name, COUNT(*) AS row_count FROM public.profiles
UNION ALL
SELECT 'memories', COUNT(*) FROM public.memories
UNION ALL
SELECT 'friendships', COUNT(*) FROM public.friendships
UNION ALL
SELECT 'memory_tags', COUNT(*) FROM public.memory_tags;

-- 9. Check whether the project migration ledger is available. If it exists,
-- inspect it separately for versions 20261201000001 and 20261201000002 before
-- applying the matching migrations.
SELECT to_regclass('supabase_migrations.schema_migrations') AS migration_ledger;
