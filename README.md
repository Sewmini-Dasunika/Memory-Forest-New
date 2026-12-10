# Memory Forest

A personal memory journal that grows memories as leaves on a 3D tree, and shared memories as independent trees in a Social Forest.

## Stack

- React, TypeScript, and Vite
- Tailwind CSS
- Three.js and React Three Fiber
- Supabase Authentication, PostgreSQL, and private media storage

## Application Screenshots

### Landing Page

Begin your journey of preserving meaningful memories.

![Landing Page](doc/screenshots/landing-page.png)

### Personal Memory Tree

Explore personal memories through an interactive 3D tree that grows with your life experiences.

![Personal Memory Tree](doc/screenshots/personal-tree.png)

### Photographic Leaves and Vine Collections

Visualize memories as photographic leaves and event-based vine collections.

![Photographic Leaves](doc/screenshots/photographic-leaves.png)

### Social Forest

Explore meaningful relationships represented by individual trees within an immersive 3D forest.

![Social Forest](doc/screenshots/social-forest.png)

### Relationship Groves

Organize friends and family members into personalized relationship categories.

![Relationship Groves](doc/screenshots/relationship-groves.png)

### Year in Memories

Reflect on past experiences through annual memory statistics, emotional classifications and monthly activity charts.

![Annual Summary](doc/screenshots/annual-summary.png)

## Local setup

1. Install Node.js 20 or newer and npm.
2. Install dependencies:

```sh
npm ci
```

3. Copy the public client configuration:

```sh
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

4. In the Supabase project settings, copy the project URL and the anon (publishable) key into `.env`:

```
VITE_SUPABASE_PROJECT_ID
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
```

Use only the public anon key. Do not put a service-role key, database password, or any other secret in `.env` or in a `VITE_` variable. `.env` is listed in `.gitignore`.

5. Start the app:

```sh
npm run dev
```

The dev server runs at `http://localhost:8080`.

## Database

Apply reviewed SQL manually in the Supabase SQL editor. Do not reset the database and do not run `supabase db push` against a project that already has data.

Required migrations, in order:

1. `supabase/migrations/20260226033513_10436e41-bddc-407a-9301-9fbcaa21f742.sql`
2. `supabase/migrations/20260325074110_5d830494-9bb0-4592-87cf-d3e540cb1f27.sql`
3. `supabase/migrations/20260325074411_b6757901-205d-40ad-b7a2-4883d5f8c748.sql`
4. `supabase/migrations/20261201000001_phase2a_rls_security_hardening.sql`
5. `supabase/migrations/20261201000002_private_memory_media_storage.sql`
6. `supabase/migrations/20261201000003_phase4_3_personal_memory_placements.sql`
7. `supabase/migrations/20261202000001_phase4_4_friend_relationship_preferences.sql`
8. `supabase/migrations/20261210000001_friendship_share_authorization.sql`

The project owner reports that migration 8 was applied and `supabase/tests/friendship_share_authorization_verification.sql` passed. Confirm the target project's migration history and test result; do not replay migrations or reset the database. Live two-account verification is still required. After Phase 4.3 and Phase 4.4, the matching scripts in `supabase/tests/` can be run as read-only structure checks.

## Scripts

```sh
npx tsc --noEmit -p tsconfig.app.json
npm run lint
npm test
npm run build
npm audit --omit=dev
```

`npm test` uses mocked Supabase calls. It does not sign in or touch a live database.

## Authentication redirects

In Supabase Authentication URL Configuration, set the Site URL to the production app origin. Allow the production root and `/tree` paths, plus `http://localhost:8080/` and `http://localhost:8080/tree` for local testing. Sign-up redirects to the current origin; password recovery redirects to `/tree?reset-password=true`. Add only explicitly approved Vercel preview origins when preview authentication is needed. The app currently uses email/password authentication and does not configure an OAuth provider callback.

## Deployment

The production build is a static Vite SPA. `vercel.json` rewrites unknown paths to `index.html` so React Router routes such as `/tree` and `/about` work on refresh.

Use npm and the committed `package-lock.json`; the tracked Bun lockfiles are outdated and must not be used for deployment. In Vercel, configure the three `VITE_SUPABASE_*` variables for the Production environment (and Preview only if needed), run `npm ci` and `npm run build`, and publish the `dist` directory. Do not set a service-role key.

`/tree-preview` is registered only when `import.meta.env.DEV` is true. Production builds do not expose that route.

Do not deploy until all eight migrations above are present on the target database. This repository does not deploy itself.

## Routes

- `/` — introduction
- `/about` — about the project
- `/tree` — authenticated memory forest
- `/tree-preview` — development-only synthetic 3D preview
