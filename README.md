# Memory Forest

A personal memory journal that grows memories as leaves on a 3D tree, and shared memories as independent trees in a Social Forest.

## Stack

- React, TypeScript, and Vite
- Tailwind CSS
- Three.js and React Three Fiber
- Supabase Authentication, PostgreSQL, and private media storage

## Local setup

1. Install Node.js 20 or newer and npm.
2. Install dependencies:

```sh
npm install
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

1. `supabase/migrations/20261201000001_phase2a_rls_security_hardening.sql`
2. `supabase/migrations/20261201000002_private_memory_media_storage.sql`
3. `supabase/migrations/20261201000003_phase4_3_personal_memory_placements.sql`
4. `supabase/migrations/20261202000001_phase4_4_friend_relationship_preferences.sql`

After Phase 4.3 and Phase 4.4, the matching scripts in `supabase/tests/` can be run as read-only structure checks.

## Scripts

```sh
npx tsc --noEmit -p tsconfig.app.json
npm run lint
npm test
npm run build
npm audit --omit=dev
```

`npm test` uses mocked Supabase calls. It does not sign in or touch a live database.

## Deployment

The production build is a static Vite SPA. `vercel.json` and `netlify.toml` rewrite unknown paths to `index.html` so React Router routes such as `/tree` and `/about` work on refresh.

Set the same three `VITE_SUPABASE_*` variables in the host's environment. Do not set a service-role key. Build with `npm run build` and publish the `dist` directory.

`/tree-preview` is registered only when `import.meta.env.DEV` is true. Production builds do not expose that route.

Do not deploy until the four migrations above are present on the target database. This repository does not deploy itself.

## Routes

- `/` — introduction
- `/about` — about the project
- `/tree` — authenticated memory forest
- `/tree-preview` — development-only synthetic 3D preview
