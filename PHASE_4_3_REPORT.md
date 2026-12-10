# Phase 4.3 — Independent Trees and Explicit Shared-Memory Placement

## Completed

- Removed the physical paths between trees. Each Social Forest tree now has its own deterministic tree plan, trunk, and relationship branches inside the existing single Three.js canvas.
- A friend’s tree displays only the relationship memories for that friend: the current user's outgoing pending or approved tags, and the friend’s incoming approved tags. Incoming pending tags, rejected tags, revoked tags, unrelated memories, and duplicate memory UUIDs are excluded.
- Sender-side pending memories remain identifiable in the recipient tree with an amber marker and a separate pending-invitation list. Relationship totals and emotion statistics count approved memories only.
- The recipient's Personal Tree now contains their own memories plus approved shared memories they explicitly place there. Add/remove actions are available from the shared-memory modal; the shared memory and media are not duplicated.
- Shared memory details show the owner's display name when the existing profile-name RPC returns it. Shared-memory edit and delete controls remain owner-only.
- Added focused tests for personal-tree filtering, directional pending/approved tag selection, UUID identity/self-exclusion, multiple friend selection, deduplication, and add/remove placement actions.

## 3D forest and data flow

The forest continues to use one `<Canvas>` and shared rendering resources. Each user UUID receives an independent tree plan and unique trunk/branch geometry; photographs are loaded as signed media textures only for visible, detailed leaves. Terrain, lighting, controls, and camera framing remain shared across the scene.

Data selection is deliberately per tree. A memory tagged to multiple friends is represented separately in each relevant relationship tree, but deduplicated within each tree. Selecting a friend opens the existing authorized relationship panel and leaf interaction.

## Memory placement migration

Added [`supabase/migrations/20261201000003_phase4_3_personal_memory_placements.sql`](./supabase/migrations/20261201000003_phase4_3_personal_memory_placements.sql).

It creates `personal_memory_placements` with a `(user_id, memory_id)` primary key and cascading foreign keys. RLS permits a user to read or insert only their own placement when they own the memory or currently have an approved memory tag. A user may delete their own placement even after authorization is revoked so stale placement rows can be cleaned up. The table does not grant memory or media access; the existing memory and storage policies remain authoritative.

Added [`supabase/tests/phase4_3_placements_verification.sql`](./supabase/tests/phase4_3_placements_verification.sql), a non-mutating SQL structure/grant check for manual execution after the migration.

**The migration has not been applied to any database.** Before deployment, verify the existing reconciled security and private-media migrations are present, review this migration, apply it through the approved manual process, then run the placement verification SQL. Do not use `supabase db push` or reset the database as part of this phase.

## Modified files

- `src/components/MemoryLeaf.tsx`
- `src/components/MemoryModal.tsx`
- `src/components/SocialForest3D.tsx`
- `src/components/SocialForestView.tsx`
- `src/integrations/supabase/types.ts`
- `src/lib/socialForest.ts`
- `src/pages/Index.tsx`
- `src/test/MemoryModal.test.tsx`
- `src/test/phase4Features.test.ts`
- `src/types/memory.ts`
- `supabase/migrations/20261201000003_phase4_3_personal_memory_placements.sql` (new)
- `supabase/tests/phase4_3_placements_verification.sql` (new)

## Verification

- `npx tsc --noEmit -p tsconfig.app.json` — passed.
- `npm test` — passed: 11 test files, 69 tests. The test environment emitted a non-failing JSDOM `window.scrollTo` warning.
- `npm run build` — passed. Vite reported existing large-chunk warnings for the main and 3D tree bundles.
- The initial test run exposed an incorrect pending-tag test fixture; the fixture was corrected and the final full test run passed.
- Automated tests use mocked frontend/database calls. No live Supabase queries or SQL verification were run; remote database access was intentionally not performed.
- No browser/Playwright verification was run.

## Manual two-account test

1. Apply the reviewed placement migration only after checking deployment order and backing up the database. Run `phase4_3_placements_verification.sql` in the SQL editor using a privileged verification role.
2. With account A, create a memory and tag accepted account B. Confirm A still sees the memory on A's Personal Tree and sees a pending marker/list entry on B's relationship tree.
3. With account B, verify the pending notification contains no memory description or media. Reject it and confirm the memory is absent from B's Social Forest and Personal Tree.
4. Create a different memory and invite B again. Approve with B; refresh both accounts. Verify the approved memory appears on the relationship tree in both Social Forests, but not on B's Personal Tree by default.
5. From B's authorized memory details, choose **Add to My Tree**. Verify the memory persists there after reload. Choose **Remove from My Tree** and verify it disappears without deleting the original.
6. As A, revoke the approved share. Refresh B and verify the memory disappears from B's Social Forest and Personal Tree, and that B can no longer open the photo or obtain a new authorized media URL.

## Remaining limitations

- Personal Tree placement actions require the new migration. Until it is manually applied, the application reports placement-load failures and cannot persist add/remove actions; existing approved relationship sharing remains governed by the existing policies.
- Social Forest updates after user actions and explicit refreshes; no realtime subscription was added for changes made in another account.
- SQL policy structure checks are supplied but have not been executed against a live or local database.
