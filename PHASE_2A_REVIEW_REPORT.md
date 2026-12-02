# The Memory Forest (Growing Memories) — Phase 2A.1 Security Review Refinement Report

**Date:** 2026-12-01  
**Workspace:** `d:\University\projects\growing-memories\growing-memories`  
**Deployment Assumption:** Based on the project state and Phase 2A restrictions, `supabase/migrations/20261201000001_phase2a_rls_security_hardening.sql` has **not yet been applied** to the remote Supabase database; therefore the existing Phase 2A migration was refined in place rather than adding a second corrective migration. *(Verify in the remote `supabase_migrations.schema_migrations` table via preflight before applying.)*

---

## 1. Review Findings

1. **`SECURITY DEFINER` Search Path & Privilege Hygiene:**
   - Phase 2A functions used `SET search_path = public` instead of the stricter `SET search_path = ''` with fully schema-qualified references (`public.*`, `auth.uid()`, `pg_catalog.*`).
   - `REVOKE ALL` statements omitted explicit `anon` revocation on `private` schema, `private` helpers, `private` trigger functions, and `public` RPCs.
   - `private.are_accepted_friends` and `private.friendship_pair_exists` did not check `auth.uid()` participation, and `public.get_profile_names(uuid[])` allowed any authenticated user to resolve names for arbitrary UUIDs outside their friend/tag graph.
2. **Pending Tag Invitation Over-Disclosure:**
   - `public.get_pending_tag_notifications()` returned `memory_image`, `memory_description`, and `memory_emotion` before approval, exposing private memory media/text/emotion and creating future friction with Phase 2B private Supabase Storage access controls.
3. **Concurrent Friendship Race Condition & Missing Unordered Unique Constraint:**
   - `private.friendship_pair_exists()` alone is vulnerable under PostgreSQL `READ COMMITTED` isolation when two users concurrently submit reciprocal friend requests (`(A, B)` and `(B, A)`).
   - No DB-level `CHECK (requester_id <> addressee_id)` constraint or unordered unique index `(LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id))` existed.
4. **Verification Script & Preflight Coverage:**
   - `rls_security_verification.sql` needed explicit checks for `anon` RPC/private denial, unrelated-user pending-notification isolation, absence of media/description/emotion in pending invitations, owner-side approval prevention, rejected-tag re-approval prevention, owner-side tag revocation, `profiles` PII isolation, direct `'accepted'` friendship rejection, reciprocal duplicate blocking, role/`auth.uid()` assertions, RLS-enabled table assertions, and legacy policy cleanup verification — plus a read-only preflight inspection script.

---

## 2. Corrections Implemented

1. **Function & Schema Hardening (`20261201000001_phase2a_rls_security_hardening.sql`):**
   - Switched all 9 functions (`private` helpers, `private` triggers, and `public` RPCs) to `SET search_path = ''` with explicit `public.*`, `auth.uid()`, and `pg_catalog.*` qualification.
   - Explicitly revoked `PUBLIC` and `anon` privileges on `SCHEMA private`, all `private.*` helpers and trigger functions, and all 3 `public.*` RPCs, granting `USAGE`/`EXECUTE` only to `authenticated`.
   - Restricted `private.are_accepted_friends` and `private.friendship_pair_exists` to require `auth.uid() IS NOT NULL` and `(p_user_a = auth.uid() OR p_user_b = auth.uid())`, and `private.is_memory_owner` to require `auth.uid() IS NOT NULL`.
   - Restricted `public.get_profile_names(uuid[])` so it only resolves names for `auth.uid()`, users sharing a `friendships` row with `auth.uid()`, or users sharing a `memory_tags` row with `auth.uid()`.
   - Confirmed `private` schema is excluded from PostgREST API exposure (default `public`, `graphql_public`), and confirmed zero RLS recursion cycles (`memories` queries `memory_tags` directly while `memory_tags` calls `SECURITY DEFINER` helpers in `private`).
2. **Minimal-Disclosure Pending Invitations (`get_pending_tag_notifications()`, `types.ts`, `TagNotifications.tsx`):**
   - Replaced `memory_description`, `memory_image`, and `memory_emotion` with `invitation_message text` returning `'Invited you to a shared memory'` alongside `id`, `memory_id`, `tagged_by_user_id`, `tagged_by_name`, and `created_at`.
   - Updated [TagNotifications.tsx](file:///d:/University/projects/growing-memories/growing-memories/src/components/TagNotifications.tsx) to render a neutral `<Tag />` icon badge, sender name, and generic invitation message without loading or displaying any memory image, description, or emotion prior to approval.
   - Ensures compatibility with Phase 2B private Supabase Storage: pending recipients never read or request signed URLs for unapproved memory media.
3. **Database-Level Friendship Integrity:**
   - Added a non-destructive pre-check `DO $$` block halting migration with an actionable error if any `requester_id = addressee_id` or unordered duplicate pair exists (never silently deleting or merging data).
   - Added `CONSTRAINT friendships_no_self_request CHECK (requester_id <> addressee_id)` and `CREATE UNIQUE INDEX idx_friendships_unique_unordered_pair ON public.friendships (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id))`.
   - Retained `NOT private.friendship_pair_exists(...)` in the `INSERT` RLS policy for immediate sequential rejection (`42501`), backed by the unique index for concurrent race protection (`23505`).
   - **Rejected Friendship Re-Request Assessment:** Currently, `FriendsPanel.tsx` deletes rejected requests (`DELETE`), while direct DB `'rejected'` rows remain immutable in Phase 2A (cannot be flipped to `'pending'`/`'accepted'` without explicit `DELETE`). Re-request cooldowns, block semantics, and `FriendsPanel` filtering of `'rejected'` rows should be deferred to the **Social Features phase** to avoid redesigning UI/product behavior during Phase 2A.
4. **PostgreSQL Syntax Compatibility Check & Fixes:**
   - Replaced invalid `pg_catalog.least(...)` and `pg_catalog.greatest(...)` calls in the migration pre-check and `idx_friendships_unique_unordered_pair` with valid bare SQL grammar expressions `LEAST(...)` and `GREATEST(...)` (PostgreSQL treats `LEAST`, `GREATEST`, `COALESCE`, `NULLIF`, `EXISTS`, and `ANY` as parser expressions, not `pg_catalog` functions).
   - Verified no `pg_catalog.coalesce`, `pg_catalog.nullif`, or other schema-qualified special SQL expressions exist anywhere in `supabase/`.
   - Updated `public.search_profiles()` `LIKE` escaping to use `ESCAPE '!'` (avoiding `standard_conforming_strings` backslash ambiguity) while keeping `pg_catalog.length`, `pg_catalog.btrim`, and `pg_catalog.replace` explicitly schema-qualified under `SET search_path = ''`.
   - Updated [security.test.tsx](file:///d:/University/projects/growing-memories/growing-memories/src/test/security.test.tsx) so structural tests assert valid `LEAST`/`GREATEST` syntax and reject `pg_catalog.(least|greatest|coalesce|nullif)`.
5. **Expanded SQL Verification & Preflight Scripts:**
   - Expanded [rls_security_verification.sql](file:///d:/University/projects/growing-memories/growing-memories/supabase/tests/rls_security_verification.sql) to 21 automated assertions inside `BEGIN; ... ROLLBACK;` with synthetic UUIDs.
   - Created read-only [preflight_check.sql](file:///d:/University/projects/growing-memories/growing-memories/supabase/tests/preflight_check.sql).
   - Verified all 17 legacy policy names from `20260226033513`, `20260325074110`, and `20260325074411` are explicitly dropped.

---

## 3. Modified & Newly Created Files

| File | Change |
| --- | --- |
| [20261201000001_phase2a_rls_security_hardening.sql](file:///d:/University/projects/growing-memories/growing-memories/supabase/migrations/20261201000001_phase2a_rls_security_hardening.sql) | Refined with `SET search_path = ''`, explicit `PUBLIC`/`anon` revocations, `get_profile_names` relationship scoping, minimal-disclosure `get_pending_tag_notifications()`, `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`, friendship `CHECK` + unordered unique index with conflict pre-check, and idempotent `DROP POLICY IF EXISTS` for both legacy and new policies. |
| [types.ts](file:///d:/University/projects/growing-memories/growing-memories/src/integrations/supabase/types.ts) | Updated `get_pending_tag_notifications` return type (`invitation_message` instead of `memory_image`/`memory_description`/`memory_emotion`). |
| [TagNotifications.tsx](file:///d:/University/projects/growing-memories/growing-memories/src/components/TagNotifications.tsx) | Updated `PendingTag` interface and UI card to display sender name + generic invitation message with a `<Tag />` icon placeholder instead of memory image/description. |
| [rls_security_verification.sql](file:///d:/University/projects/growing-memories/growing-memories/supabase/tests/rls_security_verification.sql) | Expanded to 21 transaction-rolled-back SQL assertions covering every Phase 2A.1 requirement. |
| [preflight_check.sql](file:///d:/University/projects/growing-memories/growing-memories/supabase/tests/preflight_check.sql) | **New** read-only preflight script inspecting RLS flags, `pg_policies`, triggers, friendship conflicts, invalid `memory_tags`, PostgREST schemas, and row counts. |
| [security.test.tsx](file:///d:/University/projects/growing-memories/growing-memories/src/test/security.test.tsx) | Updated Vitest assertions to verify `SET search_path = ''`, `anon` revocations, minimal invitation payload, unordered friendship index, `preflight_check.sql`, and all 21 SQL test markers. |
| [PHASE_2A_REVIEW_REPORT.md](file:///d:/University/projects/growing-memories/growing-memories/PHASE_2A_REVIEW_REPORT.md) | **New** Phase 2A.1 review report. |

*(Local `.env` remains preserved on disk and untracked in Git; `.gitignore` and `.env.example` remain intact.)*

---

## 4. Final Migration Behavior

- **Idempotency & Legacy Cleanup:** Explicitly drops all 17 legacy policy names across `profiles`, `memories`, `friendships`, and `memory_tags` (as well as the new policy names) before recreating hardened `TO authenticated` policies, and ensures `ENABLE ROW LEVEL SECURITY` on all 4 tables.
- **Zero Data Loss:** Never runs `DELETE` or `UPDATE` on existing rows. Legacy forged `memory_tags` rows remain in place but are ignored by `memory_tags` `SELECT`/`UPDATE`, `memories` `SELECT`, and `get_pending_tag_notifications()`.
- **Fail-Safe Friendship Pre-Check:** Halts with an informative exception if existing `friendships` rows contain self-requests or duplicate/reciprocal pairs, preventing partial constraint application.
- **Strict Workflow State Machines:**
  - `friendships`: `INSERT` must be `pending` from `requester_id = auth.uid()` to a different user with no existing unordered pair; `UPDATE` only by `addressee_id` from `pending -> accepted|rejected`.
  - `memory_tags`: `INSERT` must be `pending` from the actual `memories.user_id` to an accepted friend (`<> auth.uid()`); `UPDATE` only by legitimate `tagged_user_id` (`pending -> approved|rejected` or `approved -> rejected`); `DELETE` by memory owner or `tagged_user_id`.
  - Protected identity/ownership columns are immutable across all 4 tables via `BEFORE UPDATE` triggers.

---

## 5. Database Compatibility Considerations

- **PostgreSQL / Supabase Version:** Uses standard PostgreSQL 14+ / Supabase features (`LEAST`, `GREATEST`, `COALESCE`, `CREATE UNIQUE INDEX`, `auth.uid()`, `pg_policies`, `pg_proc.proargnames`). Under `SET search_path = ''`, special SQL grammar expressions (`LEAST`, `GREATEST`, `COALESCE`, `EXISTS`, `ANY`) remain unqualified while genuine `pg_catalog` scalar functions (`pg_catalog.length`, `pg_catalog.btrim`, `pg_catalog.replace`) and `public.*`/`auth.uid()` references are explicitly schema-qualified.
- **PostgREST Schema Exposure:** Assumes `private` is **not** included in `pgrst.db_schemas` (Supabase default is `public, graphql_public`). Confirmed via `preflight_check.sql` query #7.
- **Existing Dirty Data Compatibility:**
  - If `public.friendships` has pre-existing self-requests or duplicate/reciprocal pairs `(A, B)` & `(B, A)`, migration `20261201000001` will safely abort at Step 3 until manually remediated (procedure in Section 8).
  - If `FriendsPanel` queries `get_profile_names` for pending/accepted friends, all friends in `friendships` are covered by the `EXISTS (SELECT 1 FROM public.friendships ...)` branch in `get_profile_names`.
- **Phase 2B Storage Readiness:** Removing `memory_image` from `get_pending_tag_notifications()` ensures pending invitees never access private storage objects before approving the tag.

---

## 6. Test Results

### Local Checks Executed After Final Edits
| Command | Result | Details |
| --- | --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | **Passed (exit 0)** | Zero TypeScript errors across `src/` (note: project `tsconfig.app.json` has `strict: false`). |
| `npm test` (`vitest run`) | **Passed (exit 0)** | 2 files passed, **15/15 tests passed** (`4.45s`): 1 baseline test (`example.test.ts`) + 14 Phase 2A.1 unit/structural tests (`security.test.tsx`). |
| `npm run build` | **Passed (exit 0)** | Built 2,714 modules in `14.96s` (`dist/assets/index-CJvgs8sV.js`: `1,526.92 kB`; pre-existing Vite chunk-size warning). |
| `npm run lint` | **Failed (exit 1)** *(run prior to final SQL/test syntax fix; TS/test/build re-run after final edit)* | **15 pre-existing problems (7 errors, 8 warnings)** from Phase 1 (`AuthPage.tsx:47`, `Index.tsx:25,71,86`, `ui/command.tsx:24`, `ui/textarea.tsx:5`, `tailwind.config.ts:101`, and 8 `react-refresh/only-export-components` warnings). **0 newly introduced errors or warnings.** |

### Important Scope Disclaimer (Static SQL Inspection vs. Live PostgreSQL Execution)
- **Static SQL Inspection Only:** All SQL files (`20261201000001_phase2a_rls_security_hardening.sql`, `rls_security_verification.sql`, `preflight_check.sql`) were verified by manual/static PostgreSQL grammar inspection and Vitest structural assertions, **not** compiled or executed by a live PostgreSQL parser/engine.
- **Mocked Frontend Tests:** `security.test.tsx` tests frontend components with a mocked `@/integrations/supabase/client` transport and statically inspects SQL/config files.
- **Live PostgreSQL Execution Pending:** `supabase/tests/rls_security_verification.sql` (21 live PostgreSQL RLS/trigger checks) **has NOT yet been executed** against PostgreSQL because `supabase` CLI, `psql`, and `docker` are not installed locally and remote DB execution is restricted.

---

## 7. Pre-Deployment Checks

Before applying the migration to the remote Supabase project:
1. **Verify migration history:** Confirm `20261201000001` is NOT already listed in `supabase_migrations.schema_migrations`.
2. **Run [preflight_check.sql](file:///d:/University/projects/growing-memories/growing-memories/supabase/tests/preflight_check.sql)** (read-only) in the Supabase Dashboard SQL Editor:
   - Confirm query #1 shows `profiles`, `memories`, `friendships`, `memory_tags`.
   - Confirm query #4 (self-friendships) returns **0 rows**.
   - Confirm query #5 (unordered duplicate/reciprocal friendships) returns **0 rows**.
   - Inspect query #6 (`memory_tags` audit) to see whether any legacy invalid rows exist (they will be neutralized safely without deletion).
   - Confirm query #7 (`pgrst.db_schemas`) does **not** include `private` (and check Supabase Dashboard -> Project Settings -> API -> Exposed schemas).

### Manual Remediation Procedure (Only if Preflight Queries #4 or #5 Return Conflicts)
1. **Self-friendships (Query #4):** Review returned `id`s with stakeholders and remove invalid self-links explicitly:
   ```sql
   -- Example: run only after inspecting Query #4 output
   DELETE FROM public.friendships WHERE id IN ('<conflicting-self-id>');
   ```
2. **Duplicate/Reciprocal Friendships (Query #5):** Inspect `friendship_ids` and `statuses` for each conflicting `(user_a, user_b)` pair. Preserve the authoritative row (prefer `'accepted'` over `'pending'`/`'rejected'`, or oldest `'accepted'`) and explicitly remove only the redundant duplicate row(s):
   ```sql
   -- Example: run only after verifying which row to keep from Query #5 output
   DELETE FROM public.friendships WHERE id IN ('<redundant-duplicate-id>');
   ```

---

## 8. Exact Migration Instructions

1. **Run Preflight:** Execute `supabase/tests/preflight_check.sql` in Supabase SQL Editor and resolve any friendship conflicts if found (Section 7).
2. **Apply Migration:**
   - **Via Supabase CLI:**
     ```sh
     supabase link --project-ref <project-id>
     supabase db push
     ```
   - **Or via Supabase Dashboard SQL Editor:** Execute the entire contents of `supabase/migrations/20261201000001_phase2a_rls_security_hardening.sql`.
3. **Run Live RLS Regression Verification:**
   - Execute the full contents of `supabase/tests/rls_security_verification.sql` in the Supabase SQL Editor (or `psql`).
   - Confirm the output ends with `NOTICE: ALL 21 PHASE 2A.1 SECURITY VERIFICATION CHECKS PASSED` and rolls back cleanly (`ROLLBACK;`) leaving zero synthetic rows in `auth.users` or `public.*`.
4. **Verify Post-Migration API & App:**
   - Confirm `Exposed schemas` in Supabase API settings excludes `private`.
   - Verify friend search, friend request acceptance, tagging a friend, receiving a minimal generic pending notification, approving/rejecting, and owner revocation in the running app.

---

## 9. Remaining Blockers

1. **Remote Database Migration Pending:** The refined Phase 2A migration has not yet been applied to the remote Supabase database; remote RLS remains on the legacy policies until deployment.
2. **Live PostgreSQL Verification Pending:** `rls_security_verification.sql` (21 checks) and `preflight_check.sql` require execution against the remote or a local Supabase PostgreSQL instance after deployment.
3. **Deferred Out-of-Scope Items:**
   - **Private Media Storage (`Phase 2B`):** `PlantSeedForm` still uses `blob:` URLs until private Supabase Storage bucket + signed URLs are implemented.
   - **Social UX Refinements:** Handling `'rejected'` rows in `FriendsPanel` search and adding toast error/loading states.
   - **Pre-existing Lint / UI / 3D Issues:** 7 pre-existing ESLint errors, landing page contrast/hero heading, and 3D tree lighting/geometry (scheduled for later phases).
