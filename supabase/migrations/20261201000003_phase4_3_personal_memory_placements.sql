-- Phase 4.3: explicitly place approved shared memories on a recipient's tree.
-- Applying this migration does not copy memories or media and grants no access
-- beyond the existing memory/tag policies.

DO $$
BEGIN
  IF to_regclass('public.memories') IS NULL OR to_regclass('public.memory_tags') IS NULL THEN
    RAISE EXCEPTION 'Phase 4.3 placements require the reconciled memories and memory_tags tables';
  END IF;
END
$$;

CREATE TABLE public.personal_memory_placements (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  memory_id uuid NOT NULL REFERENCES public.memories(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT personal_memory_placements_pkey PRIMARY KEY (user_id, memory_id)
);

CREATE INDEX personal_memory_placements_memory_id_idx
ON public.personal_memory_placements (memory_id);

ALTER TABLE public.personal_memory_placements ENABLE ROW LEVEL SECURITY;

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
              AND tag.user_id <> memory.user_id
              AND tag.status = 'approved'
          )
        )
    );
$$;

REVOKE ALL ON FUNCTION private.can_place_memory(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_place_memory(uuid) TO authenticated;

REVOKE ALL ON public.personal_memory_placements FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.personal_memory_placements TO authenticated;

CREATE POLICY "Users can view current authorized tree placements"
ON public.personal_memory_placements
FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND private.can_place_memory(memory_id)
);

CREATE POLICY "Users can place currently authorized memories on their tree"
ON public.personal_memory_placements
FOR INSERT TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND private.can_place_memory(memory_id)
);

CREATE POLICY "Users can remove their own tree placements"
ON public.personal_memory_placements
FOR DELETE TO authenticated
USING (user_id = (SELECT auth.uid()));
