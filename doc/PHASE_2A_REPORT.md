# The Memory Forest (Growing Memories) — Phase 2A Report: Security & Configuration

**Date:** 2026-12-01  
**Workspace:** `d:\University\projects\growing-memories\growing-memories`  
**Scope:** Phase 2A database RLS security hardening, privacy-preserving pending tag notifications, environment/Git hygiene, and security regression tests. Existing migrations, user accounts, database records, UI layouts, and 3D tree code were preserved untouched.

---

## 1. Security Issues Addressed

1. **Critical — `memory_tags` RLS Privilege Escalation / IDOR:** Any authenticated user could insert a `memory_tags` row referencing another user's `memory_id` with `tagged_by_user_id = auth.uid()` and `tagged_user_id = auth.uid()`, approve it (or insert directly with `status = 'approved'`), and gain full `SELECT` access to private memories.
2. **Broken & Privacy-Sensitive Pending Tag Notifications:** `TagNotifications.tsx` directly queried `public.memories` for pending tags, which failed under the `status = 'approved'` RLS policy (leaving description/image empty), while relaxing `memories` `SELECT` to `pending` would have leaked full private memory records before acceptance.
3. **Immutable Field & Status-Transition Bypass on `memory_tags`, `friendships`, `memories`, and `profiles`:** Missing `BEFORE UPDATE` guards and missing `WITH CHECK` clauses allowed potential mutation of identity/ownership columns (`memory_id`, `tagged_by_user_id`, `tagged_user_id`, `requester_id`, `addressee_id`, `user_id`) and pre-accepted friend requests.
4. **Overly Broad `profiles` PII Exposure:** `"Authenticated users can search profiles"` allowed any authenticated user to `SELECT` every user's `birthdate` and `connections` array.
5. **Environment File Tracked in Git:** `.env` was tracked in the Git index and absent from `.gitignore`.

---

## 2. Root Causes

- **Unvalidated Tag Ownership & Friendship (`20260325074110_5d830494-9bb0-4592-87cf-d3e540cb1f27.sql`):** `memory_tags` `INSERT` only checked `auth.uid() = tagged_by_user_id`, omitting checks on `memories.user_id`, friendship status, self-tagging, and initial `status = 'pending'`.
- **Legacy Forged-Tag Exposure (`20260325074411_b6757901-205d-40ad-b7a2-4883d5f8c748.sql`):** `memories` `SELECT` only checked `memory_tags.status = 'approved'`, without verifying `tagged_by_user_id = memories.user_id` and `tagged_user_id <> memories.user_id`.
- **Direct Table Queries from Frontend Components:** `TagNotifications.tsx` queried `memories` and `profiles` directly instead of a scoped preview RPC; `FriendsPanel.tsx` and `FriendTagPicker.tsx` queried `profiles` directly (`SELECT` on the whole table).
- **Lack of `BEFORE UPDATE` Row Guards:** PostgreSQL RLS `WITH CHECK` cannot compare `NEW.*` against `OLD.*`, so identity columns required a trigger guard.
- **Missing `.gitignore` Rules:** `.env` was committed before `.gitignore` included `.env` / `.env.*` exclusions.

---

## 3. Modified and Newly Created Files

### Newly Created Files
- [20261201000001_phase2a_rls_security_hardening.sql](file:///d:/University/projects/growing-memories/growing-memories/supabase/migrations/20261201000001_phase2a_rls_security_hardening.sql) — New non-destructive migration hardening RLS policies, triggers, non-recursive `private` helpers, privacy-preserving RPCs, and indexes.
- [.env.example](file:///d:/University/projects/growing-memories/growing-memories/.env.example) — Safe placeholder template documenting required frontend environment variables.
- [rls_security_verification.sql](file:///d:/University/projects/growing-memories/growing-memories/supabase/tests/rls_security_verification.sql) — Transaction-wrapped (`BEGIN; ... ROLLBACK;`) SQL verification script covering all 9 RLS test scenarios.
- [security.test.tsx](file:///d:/University/projects/growing-memories/growing-memories/src/test/security.test.tsx) — Vitest regression test suite verifying repo/env hygiene, migration invariants, and RPC-based `TagNotifications`, `FriendsPanel`, and `FriendTagPicker` behavior.
- [PHASE_2A_REPORT.md](file:///d:/University/projects/growing-memories/growing-memories/PHASE_2A_REPORT.md) — This report.

### Modified Files
- [.gitignore](file:///d:/University/projects/growing-memories/growing-memories/.gitignore) — Added `.env`, `.env.*`, and `!.env.example` (plus untracked `.env` via `git rm --cached .env`).
- [types.ts](file:///d:/University/projects/growing-memories/growing-memories/src/integrations/supabase/types.ts) — Added typed signatures for `get_pending_tag_notifications`, `get_profile_names`, and `search_profiles` under `Database['public']['Functions']`.
- [TagNotifications.tsx](file:///d:/University/projects/growing-memories/growing-memories/src/components/TagNotifications.tsx) — Switched pending invitation loading to `supabase.rpc('get_pending_tag_notifications')`, added `.eq('tagged_user_id', userId)` and error checking on approve/reject updates.
- [FriendsPanel.tsx](file:///d:/University/projects/growing-memories/growing-memories/src/components/FriendsPanel.tsx) — Switched friend display names and user search to `get_profile_names` and `search_profiles` RPCs.
- [FriendTagPicker.tsx](file:///d:/University/projects/growing-memories/growing-memories/src/components/FriendTagPicker.tsx) — Switched friend display names lookup to `get_profile_names` RPC.
- [Index.tsx](file:///d:/University/projects/growing-memories/growing-memories/src/pages/Index.tsx) — Extracted `loadMemories` via `useCallback`, replaced `window.location.reload()` on tag approval with `loadMemories()`, explicitly passed `status: 'pending'` on tag insert, and added tag-insert error logging.

*(Note: Existing files in `supabase/migrations/` from Phase 1 were NOT modified.)*

---

## 4. Database Migration Details

Migration file: `supabase/migrations/20261201000001_phase2a_rls_security_hardening.sql`

- **Non-Recursive Helper Schema (`private`):**
  - Created `private` schema (`REVOKE ALL ON SCHEMA private FROM PUBLIC; GRANT USAGE ON SCHEMA private TO authenticated;`), which PostgREST does not expose via `/rest/v1/rpc/*`.
  - `private.is_memory_owner(p_memory_id uuid, p_user_id uuid)` (`SECURITY DEFINER`, `SET search_path = public`) checks ownership on `public.memories` without triggering `memories` -> `memory_tags` -> `memories` RLS recursion.
  - `private.are_accepted_friends(p_user_a uuid, p_user_b uuid)` (`SECURITY DEFINER`, `SET search_path = public`) verifies `'accepted'` friendship in either direction.
  - `private.friendship_pair_exists(p_user_a uuid, p_user_b uuid)` (`SECURITY DEFINER`, `SET search_path = public`) prevents reverse-direction duplicate friend requests.
- **Row Immutability & Workflow Triggers:**
  - `private.guard_memory_tags_update()` on `public.memory_tags` (`BEFORE UPDATE`): rejects any change to `id`, `memory_id`, `tagged_by_user_id`, `tagged_user_id`, or `created_at`, and allows only `pending -> approved|rejected` or `approved -> rejected` (revoke).
  - `private.guard_friendships_update()` on `public.friendships` (`BEFORE UPDATE`): rejects changes to `id`, `requester_id`, `addressee_id`, `created_at` and restricts status transitions to `pending -> accepted|rejected`.
  - `private.guard_owned_record_update()` on `public.memories` and `public.profiles` (`BEFORE UPDATE`): rejects changes to `id`, `user_id`, `created_at`.
- **Privacy-Preserving `public` RPCs (`SECURITY DEFINER`, `SET search_path = public`, `GRANT EXECUTE TO authenticated` only):**
  - `public.get_pending_tag_notifications()`: returns only `(id, memory_id, tagged_by_user_id, tagged_by_name, memory_description [truncated at 140 chars], memory_image, memory_emotion, created_at)` for `mt.tagged_user_id = auth.uid()` where `mt.status = 'pending'`, `mt.tagged_by_user_id = m.user_id`, and `mt.tagged_user_id <> m.user_id`.
  - `public.search_profiles(search_term text)`: escapes `%`/`_`/`\` wildcards and returns only `(user_id, name)` (max 10, excluding `auth.uid()`).
  - `public.get_profile_names(user_ids uuid[])`: returns only `(user_id, name)` for requested UUIDs.
- **Indexes Added:** `idx_memories_user_id`, `idx_memory_tags_tagged_user_status`, `idx_memory_tags_memory_id`, `idx_friendships_addressee_status`.

---

## 5. Updated RLS Policy Behavior

| Table | Operation | Updated Behavior |
| --- | --- | --- |
| `public.memory_tags` | `SELECT` | Authenticated user can view only legitimate tags (`tagged_user_id <> tagged_by_user_id` AND `private.is_memory_owner(memory_id, tagged_by_user_id)`) where they are `tagged_user_id` or `tagged_by_user_id`. Invalid legacy tags remain stored without being exposed. |
| `public.memory_tags` | `INSERT` | Authenticated user must be `tagged_by_user_id`, must own `memory_id`, `tagged_user_id <> auth.uid()`, `status = 'pending'`, and `tagged_user_id` must be an accepted friend. |
| `public.memory_tags` | `UPDATE` | Only legitimate `tagged_user_id` (where `tagged_by_user_id` is memory owner) can update `status` to `'approved'` or `'rejected'`. Trigger blocks altering identity fields or re-approving rejected tags. |
| `public.memory_tags` | `DELETE` | Allowed for memory owner (`private.is_memory_owner`) or `tagged_user_id` (revoking/removing tag). |
| `public.memories` | `SELECT` | Owner (`auth.uid() = user_id`), OR `tagged_user_id = auth.uid()` with an `'approved'` tag where `mt.tagged_by_user_id = memories.user_id` and `mt.tagged_user_id <> memories.user_id`. Pending, rejected, revoked, or forged tags grant zero access. |
| `public.memories` | `INSERT` / `UPDATE` / `DELETE` | Owner only (`auth.uid() = user_id`), with `WITH CHECK` + trigger locking `id`, `user_id`, `created_at`. |
| `public.friendships` | `SELECT` / `INSERT` / `UPDATE` / `DELETE` | `INSERT` enforces `requester_id = auth.uid()`, `requester_id <> addressee_id`, `status = 'pending'`, and no existing reverse pair. `UPDATE` restricted to `addressee_id` while `status = 'pending'`, transitioning only to `'accepted'` or `'rejected'`. |
| `public.profiles` | `SELECT` / `INSERT` / `UPDATE` | `SELECT` restricted strictly to `auth.uid() = user_id` (protecting `birthdate` and `connections` PII). Cross-user name search/lookup uses `search_profiles` and `get_profile_names`. |

---

## 6. Environment Configuration Changes

- **Inspected `.env` keys (values never printed or exposed):**
  - `VITE_SUPABASE_PROJECT_ID` — public Supabase project reference ID.
  - `VITE_SUPABASE_URL` — public Supabase API base URL.
  - `VITE_SUPABASE_PUBLISHABLE_KEY` — public Supabase anon/publishable client key (intended for browser bundles and enforced via RLS).
  - Confirmed **zero** `service_role` keys, database passwords, or backend secrets exist in `.env` or `src/`.
- **Git & Ignore Changes:**
  - Executed `git rm --cached .env` so `.env` is no longer tracked by Git (`git ls-files .env` returns empty), while preserving the local `.env` file (`Test-Path .env` is `True`) so `npm run dev` continues connecting to Supabase normally.
  - Updated `.gitignore` with `.env`, `.env.*`, and `!.env.example`.
  - Created `.env.example` with variable names and placeholder values only.
- **Credential Rotation Assessment:**
  - **Immediate rotation is NOT strictly required** for `VITE_SUPABASE_PUBLISHABLE_KEY` because it is a public client-side anon key designed to be shipped in frontend JavaScript, and no `service_role` key or database password was ever present in `.env` or Git.
  - However, because the remote database still enforces the old permissive `memory_tags` RLS policies until `20261201000001_phase2a_rls_security_hardening.sql` is applied, **applying the migration immediately is mandatory**. Optional rotation of the anon key can be performed in Supabase Dashboard afterward if desired, and `.env` history cleanup (e.g., `git filter-repo`) is optional given only public client keys were committed.

---

## 7. Security Test Results

### Executed Locally (`vitest run` — 2 test files, 13/13 passed)
- `src/test/example.test.ts` (1/1 passed): Baseline smoke test.
- `src/test/security.test.tsx` (12/12 passed):
  - **Environment & Repo Hygiene (3 tests):** Verified `.gitignore` excludes `.env`/`.env.*` while allowing `!.env.example`; verified `.env.example` has placeholders only and no JWT/service-role tokens; verified `src/` contains zero `service_role` references.
  - **Migration & RLS Structural Verification (5 tests):** Verified `20261201000001_phase2a_rls_security_hardening.sql` enforces ownership, accepted friendship, non-self-tag, `status = 'pending'`, `private` schema `SECURITY DEFINER` helpers with `SET search_path = public`, `BEFORE UPDATE` immutability triggers, forged-tag neutralization without `DELETE`, and presence of all 9 SQL test scenarios in `rls_security_verification.sql`.
  - **Frontend RPC & Notification Behavior (4 tests, mocked Supabase client transport):** Verified `TagNotifications` calls `get_pending_tag_notifications` RPC without querying `memories`/`profiles` directly, retains items when `.update()` returns an error, invokes `onTagApproved` on success, and verified `FriendsPanel` and `FriendTagPicker` use `get_profile_names` / `search_profiles` RPCs.

### Requiring a Configured Supabase / PostgreSQL Environment (Not Executed Locally)
- `supabase/tests/rls_security_verification.sql` covers all 9 live PostgreSQL RLS & trigger scenarios (`[Test 1]` through `[Test 9]`, plus forged-tag neutralization and `profiles` PII protection) inside `BEGIN; ... ROLLBACK;`.
- **Not executed locally** because `supabase` CLI, `psql`, and `docker` are not installed on this workstation and remote database modifications are prohibited without explicit approval.

---

## 8. Build and Lint Results

| Check | Command | Result | Details |
| --- | --- | --- | --- |
| **TypeScript** | `npx tsc --noEmit` | **Passed (exit 0)** | 0 errors. |
| **Unit Tests** | `npm test` | **Passed (exit 0)** | 2 files passed, 13/13 tests passed (`3.82s`). |
| **Production Build** | `npm run build` | **Passed (exit 0)** | Built 2,714 modules in `13.41s` (`dist/assets/index-CtU4mQIX.js`: `1,527.02 kB`; pre-existing Three.js chunk size warning). |
| **ESLint** | `npm run lint` | **Failed (exit 1)** | **15 problems (7 errors, 8 warnings)** — **0 new errors/warnings** introduced in Phase 2A. All 15 items are pre-existing from Phase 1 (`AuthPage.tsx:47`, `Index.tsx:25,71,86`, `ui/command.tsx:24`, `ui/textarea.tsx:5`, `tailwind.config.ts:101`, and 8 `react-refresh/only-export-components` warnings). |

---

## 9. Manual Supabase Migration Instructions

Because remote database changes must be approved and applied explicitly, follow these steps to deploy `20261201000001_phase2a_rls_security_hardening.sql`:

1. **Back up / inspect any existing `memory_tags` rows (optional diagnostic, read-only):**
   Run in Supabase SQL Editor to see if any legacy invalid tags exist:
   ```sql
   SELECT mt.id, mt.memory_id, mt.tagged_by_user_id, mt.tagged_user_id, mt.status
   FROM public.memory_tags mt
   LEFT JOIN public.memories m ON m.id = mt.memory_id
   WHERE m.id IS NULL OR mt.tagged_by_user_id <> m.user_id OR mt.tagged_user_id = mt.tagged_by_user_id;
   ```
2. **Apply the Phase 2A migration:**
   - **Option A (Supabase CLI):** Run `supabase link --project-ref <project-id>` followed by `supabase db push`.
   - **Option B (Supabase Dashboard SQL Editor):** Paste the full contents of `supabase/migrations/20261201000001_phase2a_rls_security_hardening.sql` and execute it.
3. **Run the non-destructive SQL verification script:**
   - Paste `supabase/tests/rls_security_verification.sql` into the Supabase SQL Editor (or execute via `psql`) and confirm it prints `NOTICE: ALL 9 PHASE 2A SECURITY VERIFICATION CHECKS PASSED` and rolls back cleanly.
4. **Verify live app behavior:**
   - Sign in as two friend accounts, plant a memory tagging the friend, verify the friend sees the pending notification preview (without full memory access), approve/reject it, and verify shared memory visibility.

---

## 10. Remaining Blockers and Unresolved Security Concerns

1. **Remote Migration Not Yet Applied:** Until `20261201000001_phase2a_rls_security_hardening.sql` is applied to the remote Supabase project, the live database remains on the old permissive RLS policies.
2. **Untested Live Database Execution:** `rls_security_verification.sql` could not be executed against a live Postgres engine locally due to missing `supabase`/`psql`/`docker` tools.
3. **Out-of-Scope Issues Deferred to Later Phases:**
   - **Media Storage & `blob:` URLs:** Ephemeral `blob:` URLs and missing Supabase Storage bucket/RLS policies (Phase 2B/3).
   - **Dependency Vulnerabilities:** `npm audit` still reports 30 vulnerabilities (16 in production dependencies) — deferred per Phase 2A restriction against upgrading dependencies.
   - **Frontend Bugs & Visual Issues:** Landing page contrast/missing heading, 3D tree lighting/geometry, `MemoryModal` stale carousel & tagged-delete UI button, and pre-existing 7 ESLint errors (Phases 3–4).
   - **Friendship Edge Cases:** `FriendsPanel.tsx` still marks `'rejected'` friendships as `"Already connected"` in search and lacks UI error/loading feedback (deferred to social/UI polish phase).
