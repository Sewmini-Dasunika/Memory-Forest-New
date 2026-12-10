-- Phase 4.3 placement policy structure checks.
-- Run after the reviewed Phase 4.3 migration. This script uses no user or
-- memory fixtures and does not modify production rows.

DO $$
DECLARE
  v_count integer;
  v_definition text;
BEGIN
  SELECT count(*) INTO v_count
  FROM pg_class
  WHERE oid = 'public.personal_memory_placements'::regclass
    AND relrowsecurity;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Phase 4.3 check failed: placements must have RLS enabled';
  END IF;

  SELECT count(*) INTO v_count
  FROM pg_constraint
  WHERE conrelid = 'public.personal_memory_placements'::regclass
    AND contype = 'p'
    AND pg_get_constraintdef(oid) LIKE '%(user_id, memory_id)%';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Phase 4.3 check failed: placements must be unique per user and memory';
  END IF;

  SELECT count(*) INTO v_count
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'personal_memory_placements'
    AND policyname IN (
      'Users can view current authorized tree placements',
      'Users can place currently authorized memories on their tree',
      'Users can remove their own tree placements'
    );
  IF v_count <> 3 THEN
    RAISE EXCEPTION 'Phase 4.3 check failed: expected exactly three owner-scoped placement policies';
  END IF;

  SELECT pg_get_functiondef('private.can_place_memory(uuid)'::regprocedure)
  INTO v_definition;
  IF v_definition NOT LIKE '%status = ''approved''%'
     OR v_definition NOT LIKE '%tag.user_id = auth.uid()%'
     OR v_definition LIKE '%status = ''pending''%' THEN
    RAISE EXCEPTION 'Phase 4.3 check failed: placement helper must allow only the owner or approved recipient';
  END IF;

  IF has_table_privilege('anon', 'public.personal_memory_placements', 'SELECT')
     OR has_table_privilege('anon', 'public.personal_memory_placements', 'INSERT')
     OR has_table_privilege('authenticated', 'public.personal_memory_placements', 'UPDATE') THEN
    RAISE EXCEPTION 'Phase 4.3 check failed: placement table grants are too broad';
  END IF;

  RAISE NOTICE 'All Phase 4.3 placement structure checks passed';
END
$$;
