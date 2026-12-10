# Phase 4.1 — Interactive 3D Social Forest and Friend Tagging

## Completed

- Replaced the Social Forest card map and separate tree preview with one Three.js / React Three Fiber `Canvas` containing the user's tree and one tree per accepted friend.
- Positioned trees deterministically from UUIDs, excluding self and duplicate friendship rows. Distant friends use shared neutral geometry; only the selected friend's approved shared memories are expanded into detailed branches and photographic leaves.
- Reused the existing bark, branch, botanical leaf, terrain, tree-plan, camera-bounds, and `MemoryLeaf` implementations. The selected relationship tree renders approved shared photos, video indicators, collection leaves, emotion-colored branches, and clickable memories.
- Added clickable emotion-accented vine connections, friend labels, shared counts, relationship focus, fit/reset/focus controls, pan/rotate/zoom, touch controls, and Day/Night/Auto lighting.
- Added relationship details with chronological shared memories, total, first/latest dates, emotion counts, and authorized gallery. Either participant can remove their own approved tag connection through the existing RLS-protected delete policy.
- Added accepted-friend search and removable multi-select chips to Plant a Seed. The picker uses `get_profile_names`; self and duplicate selections are excluded.
- Added pending tag creation using the audited `memory_tags(memory_id, user_id, status)` schema. Friendship status is rechecked before insertion. The unique `(memory_id, user_id)` constraint is used with conflict-ignore semantics so retries do not duplicate rows or overwrite an existing approval decision.
- If memory creation succeeds but invitation insertion fails, the saved memory is retained and a retry action is shown; retry sends invitations only, never creates another memory.
- Social Forest refreshes after local tag approval/rejection, friend changes, planting, and revocation. The Plant a Seed sidebar collapses when entering Social Forest.

## Modified files

- `src/components/SocialForest3D.tsx` — new unified forest scene and controls.
- `src/components/SocialForestView.tsx` — 3D forest data loading, relationship details, refresh and revoke flow.
- `src/components/FriendTagPicker.tsx` — accepted-friend loading, search, selection chips, and error/empty states.
- `src/components/PlantSeedForm.tsx` — safe multi-friend selection integration.
- `src/components/FriendsPanel.tsx` — mutation error feedback and refresh callback.
- `src/components/TagNotifications.tsx` — refresh callback for approval and rejection.
- `src/components/MemoryTree3D.tsx` — exports reusable forest terrain/details for the unified Canvas.
- `src/lib/treeGeometry.ts` — seed-matched terrain elevation helper.
- `src/lib/socialForest.ts` — accepted-friend filtering, tag-row construction, authorization filtering, relationship summaries, and deterministic layout.
- `src/pages/Index.tsx` — invitation retry, social refresh wiring, and default sidebar collapse.
- `src/test/phase4Features.test.ts`, `src/test/security.test.tsx` — focused helper and notification workflow coverage.

## Architecture and security

- The Social Forest mounts one WebGL `Canvas`; it does not mount a `MemoryTree3D` Canvas per friend.
- Accepted friendships come from `friendships.user_id/friend_id/status`; names come only from the restricted profile-name RPC. Friend birthdates and private memory counts are not queried.
- Shared memories are selected from the current user's already-authorized memory set and approved tag rows visible under RLS. A relationship includes both a friend's memory approved for the current user and the current user's memory approved for that friend. Pending, rejected, missing/revoked tags are excluded.
- Shared media continues through existing `MemoryLeaf`/`MemoryMedia` signed-URL authorization, and opening a recipient-owned memory is rechecked by the existing Index handler. Recipients retain no edit/delete controls.
- Pending invitations expose only the existing generic notification RPC output; the frontend does not fetch private memory descriptions or media for pending tags.
- No migration or database permission change was required. No remote Supabase database was modified.

## Verification results

- `npx tsc --noEmit -p tsconfig.app.json` — passed.
- `npm test` — passed: 11 test files, 65 tests. These are unit/component tests with mocked/static database interactions, not live Supabase tests. One existing jsdom `window.scrollTo` warning appeared during a passing test.
- `npm run build` — passed. Vite reported stale Browserslist data and existing large-chunk warnings; the build completed successfully.
- `npm run lint` — still exits non-zero because of two errors in untouched UI files: `src/components/ui/command.tsx:24` and `src/components/ui/textarea.tsx:5` (`no-empty-object-type`). The Social Forest warning found during the first lint run was corrected; the final run reports eight remaining warnings in other files.
- No live database verification or browser/Playwright session was run. No SQL verification script was applied or executed against Supabase.

## Manual two-account verification

1. Sign in as User A and User B in separate browser sessions. Add each other and accept the friendship request.
2. As User A, plant a single-image, video, or collection memory and select User B in Tag Friends. Confirm the form shows selected removable chips and an invitation confirmation.
3. As User B, open Tag Notifications. Confirm the pending item shows only the sender name and generic invitation text—no photo or description. Approve it.
4. Open Social Forest in both sessions and refresh. Confirm each sees the other accepted friend's tree and the approved shared-memory connection. Select the connection/tree and open the shared memory; verify authorized media loads and User B has no edit/delete controls.
5. Repeat with another memory and reject the invitation as User B. Confirm it does not appear as shared and does not create a connection.
6. Revoke an approved share from the relationship details. Refresh both sessions and confirm the corresponding shared memory and connection are removed.
7. Test friend search, selecting multiple friends, removing a selection, and camera rotation, zoom, pan, fit, reset, My Tree focus, dropdown focus, and lighting modes.

## Remaining limitations

- Invitation retries are held in client session state; they survive view changes but not a full reload or sign-out. A failed retry remains visible until it succeeds or the session ends.
- There is no realtime subscription for changes made in another session. Use Refresh Forest; recipients also receive the existing notification polling updates.
- Removing a tag prevents new authorized reads/signature generation, but a signed URL already issued may remain usable until it expires.
- Browser/WebGL performance and the two-account flow still require manual verification on representative student laptops and a live test project.
