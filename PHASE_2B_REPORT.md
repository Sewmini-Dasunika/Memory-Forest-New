# Phase 2B — Core Functionality Report

**Branch:** `development`  
**Supabase project reference:** `mgjobzbslvpqzclyfumu`  
**Deployment status:** Local implementation only. No Supabase project was contacted or changed.

## Delivered

### Private, persistent media

- Added [`20261201000002_private_memory_media_storage.sql`](./supabase/migrations/20261201000002_private_memory_media_storage.sql) for a private `memory-media` bucket, limited to 50 MB per object and JPEG, PNG, WebP, GIF, MP4, and WebM.
- Object keys use `<owner-user-id>/<memory-id>/<random-file-id>.<extension>`. New `memories.image_url` and `image_urls` values are persistent paths, not browser blob URLs or expiring signed URLs.
- Added owner-folder upload/update/delete rules and restrictive storage policies. They limit media reads to the owner or a distinct recipient with an **approved** tag matching the memory owner and memory ID. Restrictive policies prevent unrelated permissive policies from widening access to this bucket.
- Added file MIME, extension, size, and content-signature validation; an eight-item collection limit; per-file upload feedback; duplicate-submit prevention; cleanup of uploaded objects when a memory insert/update fails; five-minute signed URLs, periodic refresh at four minutes, and a refresh attempt after media-load errors.
- Temporary object URLs are revoked when drafts are removed, cleared, or unmounted.

### Memory management and legacy media

- Added owner-scoped repository operations for create, update, and delete. Updates and deletes are filtered by both memory ID and owner ID; the UI also hides edit/delete actions for shared memories.
- Editing supports description, date, emotion, event name, and adding/removing/replacing collection media. Deletion requires confirmation.
- Database failures do not remove or overwrite the existing memory in local state. Storage cleanup failures are surfaced separately after a successful database operation.
- Legacy `blob:` and unavailable media render a recovery-safe placeholder. Owners can remove unavailable media and upload replacements; expired browser blob contents are not claimed to be recoverable.
- Tree leaves, thumbnails, the modal, and timeline use signed private-media URLs.

### UI and authentication

- Defined missing `forest-dark` and `forest-light` Tailwind colors; the landing hero heading and marketing-page contrast now have usable colors.
- Fixed the modal carousel reset, file-input reselection, and the shared-memory Delete action.
- Added password-reset email and recovery-session flows with explicit loading and error feedback.

### SQL and tests

- Updated the read-only preflight to inspect the bucket and all storage-object policies.
- Extended `rls_security_verification.sql` with catalog checks for the bucket and restrictive read/write policy configuration (24 checks total).
- Added mocked unit/component tests for file validation/signatures, storage paths and signed URLs, legacy fallback, CRUD cleanup/ownership, shared-memory UI restrictions, and password reset.

## Manual deployment — not performed

The Phase 2A security migration is understood to have been applied remotely based on the user’s statement. The new Phase 2B migration has **not** been applied.

1. Back up the target database and verify the Dashboard project reference is `mgjobzbslvpqzclyfumu`.
2. Run [`preflight_check.sql`](./supabase/tests/preflight_check.sql) against that project. Review the existing `memory-media` bucket (if any) and every `storage.objects` policy. Stop if bucket settings conflict or an existing restrictive policy needs a reviewed adjustment.
3. Confirm the Phase 2A.2 migration is already applied; do not replay historical migrations. Historical migration files are intentionally preserved and conflict with the audited live schema.
4. In the Supabase SQL Editor for the verified project, review and manually execute [`20261201000002_private_memory_media_storage.sql`](./supabase/migrations/20261201000002_private_memory_media_storage.sql). Do **not** run `supabase db push` or a database reset.
5. Run [`rls_security_verification.sql`](./supabase/tests/rls_security_verification.sql) in the approved SQL environment and confirm its transaction rolls back and all 24 checks pass. The new storage checks validate live catalog configuration; they do not simulate actual Storage API object reads.
6. With separate authenticated test accounts, manually verify owner upload/manage/delete, pending and rejected recipients denied, approved recipients allowed, and revocation immediately preventing new signed URLs. Test each supported media type and size limit.
7. Manual SQL Editor application may not update the Supabase CLI migration ledger. Reconcile the ledger through an approved process before any future CLI migration deployment; do not use `db push` as a shortcut.

## Verification results

Commands were run individually after implementation:

| Command | Result | Notes |
|---|---|---|
| `npx tsc --noEmit -p tsconfig.app.json` | **Passed** | Exit code 0. |
| `npm test` | **Passed** | 6 test files; 35 tests passed. Supabase and Storage behavior is mocked, and SQL checks inspect migration/script structure. |
| `npm run build` | **Passed** | Existing stale Browserslist data and large-chunk warnings remain. |
| `npm run lint` | **Failed** | Two errors remain in unchanged `src/components/ui/command.tsx:24` and `src/components/ui/textarea.tsx:5`; eight existing Fast Refresh warnings remain. No reported lint diagnostics in Phase 2B files. |

**Live database/API verification:** Not performed. The SQL verification and manual account/storage checks above remain deployment blockers. Test stderr includes an expected mocked RLS-denial message and a jsdom `window.scrollTo` warning; neither failed the test suite.

## Data preservation and limitations

- No existing memory, tag, friendship, or profile rows are changed by the new migration. No remote database operation was performed.
- Expired `blob:` media cannot be reconstructed. Rows and their descriptions, emotions, dates, and event names remain available; owners must upload replacement files.
- If database deletion succeeds but storage cleanup fails, the UI reports the cleanup error. The database row stays deleted; the orphaned object remains in the owner’s private folder until manually cleaned up.
- Static/mock tests do not establish live RLS or Storage API behavior. The migration and verification SQL require review and execution in the intended Supabase environment.
- An already-issued signed URL remains a bearer URL until its five-minute expiry; restrictive policies prevent new URLs after tag revocation, but cannot invalidate a URL already issued.

## Worktree note

The local `.env` file still exists and was not edited. Git continues to report its pre-existing staged deletion (`D .env`); that worktree state was not changed. The branch remains `development`.
