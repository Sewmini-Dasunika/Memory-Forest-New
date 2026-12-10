# Phase 2A.2 — Database Schema Reconciliation Report

**Date:** 2026-12-01  
**Branch:** `development`  
**Supabase project reference:** `mgjobzbslvpqzclyfumu`  
**Deployment status:** Local changes only; no remote Supabase database was modified.

## Summary

The five exported files in `database-audit/` were treated as authoritative. They confirm:

- `friendships` uses `user_id` and `friend_id`; its allowed statuses are `pending`, `accepted`, and `declined`.
- `memory_tags` uses `user_id` for the tagged recipient, has no `tagged_by_user_id` column, and allows `pending`, `approved`, and `rejected`.
- `memories` contains the nullable `event_name` column.
- `memory_tags` and `friendships` both have `updated_at` columns. The exports also show existing identity/timestamp triggers, helper functions, and multiple permissive/restrictive policies.

The exports reviewed were `database_constraints.csv`, `database_functions.csv`, `database_functions..csv`, `database_functions...csv`, and `database_triggers.csv`. This report supersedes conflicting schema and deployment assumptions in the earlier Phase 2A reports; those historical reports were left unchanged.
The existing `supabase/config.toml` project reference matches `mgjobzbslvpqzclyfumu`.

The prior Phase 2A migration and client code used incompatible original-source column names. Those references are reconciled below. The three historical migrations were not edited.

## Changes made

### TypeScript and Supabase queries

- Updated `Database` table types in `src/integrations/supabase/types.ts` to use the exported friendship and tag columns, include `memory_tags.updated_at`, and include nullable `memories.event_name` in Row/Insert/Update shapes.
- Updated `FriendsPanel` and `FriendTagPicker` friendship queries and inserts to use `user_id`/`friend_id`. Friend status typing now includes `declined`.
- Updated tag loading, inserts, and notification approval/rejection filters to use `memory_tags.user_id`. New tags no longer attempt to write a sender column; the database derives the sender from the memory owner.
- Kept the notification RPC's `tagged_by_user_id` output as a derived response field (`memories.user_id`), not a physical table column.

### Pending migration

Updated `supabase/migrations/20261201000001_phase2a_rls_security_hardening.sql` in place to:

- Fail before schema changes when the audited columns or existing security-definer helper functions are absent.
- Use live columns and valid status transitions throughout the friendship and tag policies, helper functions, uniqueness checks, and indexes.
- Remove all existing policies on the four protected tables before recreating the explicit allowlist. This prevents leftover permissive policies from widening access through PostgreSQL's policy combination rules.
- Restrict tag creation to the memory owner, an accepted friend, a non-self recipient, and an initial `pending` state. The sender is derived from memory ownership.
- Limit approved memory reads to the owner or the non-owner recipient with an approved tag; pending tags do not grant memory-row access.
- Enforce immutable identities and valid status transitions through update triggers. Friendship responses use `accepted`/`declined`; tag responses use `approved`/`rejected`.
- Add a self-friendship check and unordered unique index to block reciprocal duplicates. The migration stops rather than deleting records if existing friendships conflict.
- Preserve existing update-time and identity triggers. Existing public definer helpers `mf_has_approved_tag` and `mf_owns_memory` are retained but no longer executable by API roles.
- Keep profile search/name lookup and pending notification RPCs privacy-scoped. The pending RPC returns only identifiers, the memory-owner-derived sender name, and a generic message—no memory description, image, or emotion.

### SQL scripts and tests

- Updated `supabase/tests/preflight_check.sql` for the exported columns. It reports row counts, friendship conflicts, current tag/memory relationships, active policies/triggers, PostgREST schemas, and migration-ledger availability. It explicitly notes that current rows cannot establish historical tag authorship or friendship state at creation time.
- Updated `supabase/tests/rls_security_verification.sql` to use the live schema, including `event_name`, and to exercise RLS, RPC privacy, tag approval/revocation, friendship constraints, and identity/status protections in a transaction that rolls back.
- Updated `src/test/security.test.tsx` with schema/type, migration, preflight, RPC, and frontend query checks. Frontend transport is mocked; SQL checks are structural, not PostgreSQL execution.

## Historical tag evidence limitation

The audited `memory_tags` schema contains no sender column. The preflight can compare the current memory owner, recipient, current status, and current friendship state, but it **cannot prove who created a historical row or whether a friendship existed when it was created**. This report does not classify historical tags as forged or claim they can be reliably identified. No existing tags or other records were deleted or rewritten.

## Historical migration compatibility and deployment safety

The preserved Phase 1 migrations define the original `requester_id`/`addressee_id` and sender/recipient tag columns and use a friendship terminal state that differs from the exported live schema. Replaying those files against a fresh database will not recreate the exported schema. This work intentionally does not rewrite migration history.

Before any deployment:

1. Back up the target database and run the read-only `supabase/tests/preflight_check.sql` against project `mgjobzbslvpqzclyfumu`.
2. Verify the actual columns/status constraints, RLS flags, policies, triggers, row counts, and whether migration `20261201000001` is already recorded in `supabase_migrations.schema_migrations`.
3. If any self-friendship or reciprocal/duplicate pair is reported, stop. The migration will halt; do not remove or merge existing friendships without an explicit, reviewed data-remediation decision.
4. If the migration ledger is incomplete or would replay historical migrations, do not run `supabase db push`. First agree on a baseline/ledger reconciliation procedure for the existing live database. For the audited live schema, apply the reviewed Phase 2A.2 SQL only through an approved deployment process after the preflight succeeds.
5. After deployment, run `supabase/tests/rls_security_verification.sql` and confirm its transaction rolls back, then perform authenticated smoke tests for friend requests, tagging, notification approval/rejection, and approved shared-memory reads.

**Remaining deployment blocker:** The live preflight, migration-ledger status, and the PostgreSQL verification script have not been run. Remote application is intentionally left for review and approval.

## Verification results

Commands were run individually from the repository root:

| Command | Result | Notes |
|---|---|---|
| `npx tsc --noEmit -p tsconfig.app.json` | **Passed** | Exit code 0. |
| `npm test` | **Passed** | 2 test files, 19 tests passed. Component tests use mocked Supabase calls; SQL tests assert file structure only. Mocked RLS-error and jsdom animation warnings appeared on stderr but did not fail tests. |
| `npm run build` | **Passed** | Exit code 0. Existing large-chunk and stale Browserslist-data warnings remain. |
| `npm run lint` | **Failed** | 7 errors and 8 warnings, in existing `AuthPage.tsx`, `Index.tsx` (`any` annotations), UI components, `tailwind.config.ts`, and React Fast Refresh warnings. No diagnostics were reported in the edited friendship/tag components or security test. |

### Not run

- `supabase/tests/preflight_check.sql` was not run against a database.
- `supabase/tests/rls_security_verification.sql` was not executed by PostgreSQL.
- No remote migration, `supabase db push`, or database reset was run.
- No credentials were inspected or printed, and `.env` was not modified.

## Worktree note

The repository was already on `development` with Phase 2A files and other local changes present before this work. Those changes were preserved. The pre-existing `.env` deletion shown by Git status was not altered or restored.
