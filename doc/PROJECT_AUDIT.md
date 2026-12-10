# The Memory Forest (Growing Memories) — Phase 1 Project Audit

**Audit Date:** 2026-12-01  
**Workspace:** `d:\University\projects\growing-memories\growing-memories`  
**Scope:** Read-only full-stack audit of frontend, 3D visualization, Supabase schema/RLS, dependencies, tooling, and known visual/functional defects. No application source code, database state, or dependencies were modified.

---

## 1. Existing Architecture

### 1.1 Tech Stack & Build Setup
- **Framework & Bundler:** React `^18.3.1`, TypeScript `^5.8.3`, Vite `^5.4.19` (`@vitejs/plugin-react-swc`), running dev server on port `8080`.
- **UI & Styling:** Tailwind CSS `^3.4.17`, `tailwindcss-animate`, `class-variance-authority`, shadcn/ui (Radix UI primitives in `src/components/ui/`), `lucide-react`, `framer-motion` `^12.34.2`.
- **3D Rendering:** `three` `^0.160.1`, `@types/three` `^0.160.0`, `@react-three/fiber` `^8.18.0`, `@react-three/drei` `^9.122.0`.
- **Backend / BaaS:** Supabase (`@supabase/supabase-js` `^2.97.0`) configured via `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (`src/integrations/supabase/client.ts`), project ref in `supabase/config.toml`.
- **State & Routing:** `react-router-dom` `^6.30.1`, `@tanstack/react-query` `^5.83.0` (provider mounted in `src/App.tsx`, though data fetching currently uses raw `useEffect` + `useState` rather than React Query hooks).
- **Testing & Linting:** Vitest `^3.2.4` (`jsdom`), `@testing-library/react`, ESLint `^9.32.0` + `typescript-eslint`.

### 1.2 Folder Structure & Routing
```text
growing-memories/
├── public/                     # Static assets (logo.jpeg, logo.png, placeholder.svg, robots.txt)
├── supabase/
│   ├── config.toml             # Supabase project ID
│   └── migrations/             # 3 SQL migration files (tables, triggers, RLS)
├── src/
│   ├── App.tsx                 # QueryClientProvider, TooltipProvider, Toasters, BrowserRouter
│   ├── index.css               # Design tokens (HSL CSS variables) & utility classes
│   ├── App.css                 # Unused Vite template stylesheet
│   ├── main.tsx                # ReactDOM root mount
│   ├── types/
│   │   └── memory.ts           # Domain types (Memory, UserProfile, Emotion, Season) & date/health helpers
│   ├── integrations/supabase/
│   │   ├── client.ts           # Typed Supabase client (localStorage auth persistence)
│   │   └── types.ts            # Auto-generated Database schema types
│   ├── lib/
│   │   ├── seasonTheme.ts      # Dominant season calculation & 3D scene lighting/fog palette
│   │   ├── treeGeometry.ts     # Legacy/unused 2D SVG branch/leaf coordinates
│   │   └── utils.ts            # Tailwind `cn()` helper
│   ├── pages/
│   │   ├── Home.tsx            # Route `/` — Landing page
│   │   ├── About.tsx           # Route `/about` — Product overview page
│   │   ├── Index.tsx           # Route `/tree` — Authenticated core app shell
│   │   └── NotFound.tsx        # Route `*` — 404 fallback
│   ├── components/
│   │   ├── AuthPage.tsx        # Supabase email/password sign-in & sign-up
│   │   ├── AuthGate.tsx        # Legacy/unused local-only profile entry form
│   │   ├── PlantSeedForm.tsx   # Sidebar form for single leaf / vine collection creation
│   │   ├── MemoryTree3D.tsx    # Active Three.js/R3F 3D memory tree canvas
│   │   ├── TreeEffects.tsx     # WindEffect, FallingLeaves, useDayNightCycle
│   │   ├── LeafNode.tsx        # SVG/foreignObject leaf thumbnail + emotion glow + tooltip
│   │   ├── MemoryModal.tsx     # Memory detail modal, image carousel, delete trigger
│   │   ├── TimelineView.tsx    # Filterable chronological list view
│   │   ├── FriendsPanel.tsx    # Friend search, requests, accept/reject/remove modal
│   │   ├── FriendTagPicker.tsx # Friend tag selector inside PlantSeedForm
│   │   ├── TagNotifications.tsx# Polling notification bell for pending memory tags
│   │   ├── NavLink.tsx         # Unused React Router NavLink wrapper
│   │   └── ui/                 # 48 shadcn/ui component primitives
│   └── test/
│       ├── setup.ts            # Vitest jsdom + matchMedia mock
│       └── example.test.ts     # Single placeholder test
```

### 1.3 Data Flow & State Architecture
- `src/pages/Index.tsx` acts as the monolithic controller for `/tree`: it subscribes to `supabase.auth.onAuthStateChange`, loads/creates the user's `profiles` row, loads owned `memories` plus approved `memory_tags` memories, and holds local React state for `memories`, `selectedMemory`, `recentMemory`, `viewMode` (`'tree' | 'timeline'`), `sidebarOpen`, and `showFriends`.
- `PlantSeedForm` captures form inputs and temporary browser `blob:` URLs, passing them up to `Index.handlePlant`, which inserts rows into `memories` and `memory_tags`.
- `MemoryTree3D` groups memories by `Year -> Season -> Memory` and renders procedural 3D meshes (`Trunk`, `Branch`, `CanopyCluster`, `ExposedRoots`, `Ground`, `Sprout`, `VineCollection`) plus `@react-three/drei` `<Html>` DOM overlays (`LeafNode`, year/season/day-night labels).

---

## 2. Feature Inventory

| Feature | Classification | Notes |
| --- | --- | --- |
| Landing & About Marketing Pages (`/`, `/about`) | **Broken** | Hero heading invisible (`text-transparent` + undefined `forest-dark` token); widespread white-on-white / dark-on-dark contrast failures across `Home.tsx` and `About.tsx`. |
| 404 Page (`NotFound.tsx`) | **Partially implemented** | Renders fallback UI, but uses `<a href="/">` causing full page reload instead of `<Link>`. |
| Supabase Authentication (`AuthPage`, `Index`) | **Implemented but unverified** | Sign-up (with `name` + `birthdate` metadata), sign-in, session persistence, and sign-out implemented via Supabase Auth. Live auth flows were not executed against remote Supabase during this static audit. Lacks password reset. |
| User Profile Management | **Partially implemented** | Profile row is auto-created in `public.profiles` on first login and used for age/birthday calculation. No UI or mutation flow exists to view/edit profile details, manage `connections`, or delete account. |
| Memory Creation (`PlantSeedForm` + `Index.handlePlant`) | **Partially implemented** | Persists description, emotion, `memory_date`, `is_collection`, and friend tags to `memories` & `memory_tags`. Media uses non-persistent `blob:` URLs; `connections` prop & `toggleConnection` are dead code. |
| Media Uploads & Persistence (Supabase Storage) | **Not implemented** | No storage bucket or policies exist in migrations; `supabase.storage` is never called; `URL.createObjectURL()` breaks after session/refresh/sharing. |
| Memory Viewing (`MemoryModal`, bottom strip) | **Partially implemented** | Displays carousel, emotion badge, date, description. `currentImage` index is not reset when switching memories; no image `onError` fallback; shows Delete button on tagged memories. |
| Memory Editing | **Not implemented** | No edit button, modal state, or `supabase.from('memories').update(...)` handler exists. |
| Memory Deletion (`Index.handleDelete`, `MemoryModal`) | **Partially implemented** | Owned memories delete from DB and state. For tagged memories (`isTagged`), Delete button still renders, DB RLS blocks deletion silently, and local state still removes the memory. |
| 3D Tree Generation, Lighting, Materials & Camera (`MemoryTree3D`) | **Broken** | Scene appears near-black at dusk/night/winter; trunk & roots float above ground for `userAge < 30`; render-time `Math.random()` teleports ground debris; disconnected geometry; `<Html>` 2D leaf billboards; unused `Environment` import. |
| 2D SVG Tree (`MemoryTree`, `treeGeometry.ts`) | **Implemented but unverified** | Complete legacy 2D SVG implementation exists in repo, but is unused/unmounted in all routes. |
| Timeline & Seasonal Hierarchy (`TimelineView`, `seasonTheme.ts`) | **Partially implemented** | Timeline filtering by Emotion and Season and reverse-chronological sorting work in UI, and `Year -> Season` grouping works, but thumbnails fail for `blob:` URLs. |
| Emotional Memory Effects (`LeafNode`, `TreeEffects`) | **Partially implemented** | Emotion badges/glows (`Happy`, `Sad`, `Special`, `Normal`) work in `LeafNode` CSS; `WindEffect`, `FallingLeaves`, `Fireflies3D`, `BirthdayBlooms3D`, and `useDayNightCycle` exist. `isTreeHealthy()` is computed in `MemoryTree3D` and never applied. |
| Friend Search & Friendships (`FriendsPanel`, `friendships`) | **Partially implemented** | Search profiles by name, send/accept/reject/remove implemented. Missing loading/error feedback, realtime updates, bidirectional uniqueness; `'rejected'` rows show as "Already connected". |
| Memory Friend Tagging & Notifications (`FriendTagPicker`, `TagNotifications`, `memory_tags`) | **Broken** | Critical RLS security flaw allows arbitrary users to self-tag and read private memories; pending tag notifications cannot read memory title/image due to `status = 'approved'` RLS policy; approval triggers `window.location.reload()`. |
| Automated Testing | **Partially implemented** | Vitest + jsdom configured, but only 1 trivial placeholder test (`expect(true).toBe(true)`) exists. |
| Build, Lint & Type Checking | **Partially implemented** | `tsc --noEmit` (with `strict: false`) and `vite build` succeed; `eslint .` fails with 7 errors and 8 warnings. |

---

## 3. Database Schema Overview

Defined across three migrations in `supabase/migrations/`:
1. `20260226033513_10436e41-bddc-407a-9301-9fbcaa21f742.sql`
2. `20260325074110_5d830494-9bb0-4592-87cf-d3e540cb1f27.sql`
3. `20260325074411_b6757901-205d-40ad-b7a2-4883d5f8c748.sql`

### 3.1 Tables & Triggers

| Table | Columns | Constraints / Triggers | RLS Policies |
| --- | --- | --- | --- |
| `public.profiles` | `id` (uuid PK), `user_id` (uuid UNIQUE FK -> `auth.users`), `name` (text), `birthdate` (text), `connections` (text[]), `created_at`, `updated_at` | `update_profiles_updated_at` trigger via `update_updated_at_column()` | `SELECT` (all authenticated users via `"Authenticated users can search profiles"`), `INSERT` (`auth.uid() = user_id`), `UPDATE` (`auth.uid() = user_id`). *No `DELETE` policy.* |
| `public.memories` | `id` (uuid PK), `user_id` (uuid FK -> `auth.users`), `image_url` (text), `image_urls` (text[]), `is_collection` (bool), `description` (text), `emotion` (text), `memory_date` (text), `connections` (text[]), `created_at`, `updated_at` | `update_memories_updated_at` trigger | `SELECT` (`auth.uid() = user_id` **OR** `EXISTS` approved `memory_tags` for `auth.uid()`), `INSERT` (`auth.uid() = user_id`), `UPDATE` (`auth.uid() = user_id`), `DELETE` (`auth.uid() = user_id`). |
| `public.friendships` | `id` (uuid PK), `requester_id` (uuid FK -> `auth.users`), `addressee_id` (uuid FK -> `auth.users`), `status` (text: `'pending'\|'accepted'\|'rejected'`), `created_at`, `updated_at` | `UNIQUE(requester_id, addressee_id)`, `update_friendships_updated_at` trigger | `SELECT` (`requester_id` or `addressee_id`), `INSERT` (`auth.uid() = requester_id`), `UPDATE` (`auth.uid() = addressee_id`), `DELETE` (`requester_id` or `addressee_id`). |
| `public.memory_tags` | `id` (uuid PK), `memory_id` (uuid FK -> `memories`), `tagged_user_id` (uuid FK -> `auth.users`), `tagged_by_user_id` (uuid FK -> `auth.users`), `status` (text: `'pending'\|'approved'\|'rejected'`), `created_at` | `UNIQUE(memory_id, tagged_user_id)` | `SELECT` (`tagged_user_id` or `tagged_by_user_id`), `INSERT` (`auth.uid() = tagged_by_user_id`), `UPDATE` (`auth.uid() = tagged_user_id`), `DELETE` (`auth.uid() = tagged_by_user_id`). |

### 3.2 Storage Buckets & Indexes
- **Storage Buckets:** **None defined** in migrations (`storage.buckets` and `storage.objects` policies are completely absent).
- **Indexes:** Only PK and `UNIQUE` constraint indexes exist. Missing foreign-key/query indexes on `memories(user_id)`, `memories(memory_date)`, `memory_tags(tagged_user_id, status)`, `friendships(addressee_id, status)`, and `profiles(name)` for `ILIKE` search.

---

## 4. Identified Bugs and Root Causes

### 4.1 Known Visual Issues — Root Causes

1. **The 3D tree and ground appear almost black.**
   - **Root Cause A (Compounded Lighting Attenuation):** `useDayNightCycle()` (`src/components/TreeEffects.tsx:89-141`) returns very low light values for `Night` (`19:00–05:00`: `ambientIntensity: 0.15`, `directionalIntensity: 0.2`, `skyColor: '#0d1117'`, `fogColor: '#0a0f1a'`) as well as `Dawn`/`Dusk` (`0.4`/`0.5`). `TreeScene` (`src/components/MemoryTree3D.tsx:447-461`) **multiplies** `dayNight` intensities by `theme` intensities (`src/lib/seasonTheme.ts`: e.g., `Spring` `ambientIntensity: 0.6`, `Winter` `0.4`). At night this drops effective ambient light to `0.072–0.108` and directional light to `0.16–0.24`, while the fill light (`0.0225`), canopy point light (`0.045`), and hemisphere light (`#0d1117` / `#1a1208`) contribute negligible illumination.
   - **Root Cause B (Near-Black Base Albedos + `roughness={1}` + No IBL):** Bark (`#3d2b14`, `#2e1f0e`), ground (`#1a3318`, `#1a3010`, `#2a1e0e`, `#151a22`, mound `#1a2a12`), and canopy spheres (`hsl(..., 16-28% lightness)`) have very low albedo with `roughness: 0.92–1.0`. `<Environment>` is imported in `MemoryTree3D.tsx:3` but never rendered, so PBR materials receive zero environment lighting, and overlapping `castShadow` canopy spheres shadow the trunk and ground underneath.

2. **Existing memory image thumbnails appear broken.**
   - **Root Cause A (Ephemeral `blob:` URLs saved to DB):** `PlantSeedForm.tsx:36` calls `URL.createObjectURL(file)` and passes `blob:http://localhost:8080/...` URLs to `Index.handlePlant()` (`src/pages/Index.tsx:154-155`), which inserts them directly into PostgreSQL `memories.image_url` and `memories.image_urls`. No Supabase Storage upload exists. `blob:` URLs become invalid on page reload, across sessions/browsers, and for tagged friends.
   - **Root Cause B (Pending Tag Notification RLS Block):** `TagNotifications.tsx:37` queries `memories` for `pending` tags, but RLS (`20260325074411_...sql:3-12`) only allows reading tagged memories when `status = 'approved'`. Thus `mem` is undefined and `memory_image` / `memory_description` render empty.
   - **Root Cause C (Missing `onError` Fallback & Memory Leak):** Neither `LeafNode`, `TimelineView`, `MemoryModal`, nor `Index` strip handle failed image loads, and `URL.revokeObjectURL` is never called.

3. **Landing page hero heading appears to be missing.**
   - **Root Cause:** `src/pages/Home.tsx:36` styles the `<h1>` with:
     `bg-gradient-to-r from-forest-dark to-forest-normal bg-clip-text text-transparent`.
     In `tailwind.config.ts:50-60`, `forest.dark` (and `forest.light`) are **not defined**. Because `from-forest-dark` generates no CSS class, `--tw-gradient-stops` is undefined, `bg-gradient-to-r` produces no visible gradient, and `text-transparent` makes `"Your Memories, Growing Together"` completely invisible.

4. **Some UI elements have poor contrast.**
   - **Root Cause A (Undefined `forest-dark` / `forest-light` Tokens on Marketing Pages):** In `Home.tsx` (`lines 8, 14, 45, 76, 98, 104, 105, 121, 122, 132`) and `About.tsx` (`lines 8, 14, 35, 36, 52, 54, 68, 70, 72–81, 95, 108, 109, 126, 128, 143, 144, 154`), undefined `text-forest-dark*` and `from-forest-light` classes fall back to `body` defaults (`--background: 150 18% 8%`, `--foreground: 60 20% 88%`). Light cream text (`88%` lightness) is rendered inside `bg-white` / `bg-white/80` / `bg-white/50` containers (including ghost nav buttons `"About"` / `"Home"` and all `About.tsx` cards). `border-forest-normal text-forest-normal` (`Home.tsx:65`) also places dark green text on dark forest background.
   - **Root Cause B (`text-accent-foreground` on Semi-Transparent Dark Containers):** `src/index.css:32-33` defines `--accent-foreground: 30 40% 15%` (very dark brown, intended for solid amber `bg-accent`), but `MemoryModal.tsx:139` and `FriendTagPicker.tsx:61` apply `bg-accent/15 text-accent-foreground` and `bg-accent/20 text-accent-foreground` over near-black backgrounds.
   - **Root Cause C (Invalid / Low-Opacity Utilities):** `MemoryModal.tsx:124` uses `bg-white/8` (not a built-in Tailwind v3 opacity step); `MemoryTree3D.tsx:512,577` and `PlantSeedForm.tsx:180` use low-opacity text over dark backgrounds without contrast pills.

5. **Memory leaves are positioned in unnatural vertical arrangements.**
   - **Root Cause A (2D Screen-Space `<Html>` Billboards with Hardcoded `rotation={0}`):** `MemoryTree3D.tsx:557-561` renders every leaf inside `@react-three/drei`'s `<Html center>` with `rotation={0}` (unlike 2D `MemoryTree.tsx:630`), causing every leaf to stand identically upright facing the camera at fixed pixel size regardless of branch angle or zoom.
   - **Root Cause B (Vertical Vine Drop-Lines):** `VineCollection` (`MemoryTree3D.tsx:198-229`) drops a nearly vertical tube straight down from `seasonEnd` (`startPos.y - vineLength` where `vineLength = 0.5 + N * 0.3`), placing leaves in a vertical column that can clip through lower branches or below the ground plane.
   - **Root Cause C (Planar Leaf Offsets & Flattened Direction Vector):** `MemoryTree3D.tsx:550` zeroes `y` in `leafDir` and fans leaves by `leafAngleOffset * 0.2` along `y` at the tip of `seasonEnd` instead of distributing 3D foliage organically along sub-branches and crown volume.

6. **Tree visualization needs significant visual improvement.**
   - **Root Cause A (Floating Trunk & Roots):** `Trunk` (`MemoryTree3D.tsx:49-75`) spans `y = [-trunkHeight/2, +trunkHeight/2]`, where `trunkHeight = 3.5 + min(userAge * 0.05, 1.5)` (`1.75` to `2.5` half-height). `Ground` (`MemoryTree3D.tsx:236`) is hardcoded at `y = -2.5`. For every user with `userAge < 30`, the trunk bottom (`-1.75` to `-2.49`) and `ExposedRoots` float visibly in mid-air above the ground!
   - **Root Cause B (Disconnected Geometry Layers):** `canopyPositions` cluster near `trunkTop`, `structuralBranches` sit at `t = 0.3..0.8` with unrelated angles/lengths, `branchLayouts` sit at `t = 0.3..0.8` below the crown with bare sticks, and `Sprout` (`trunkTop + 0.15`) is buried inside `CanopyCluster` spheres.
   - **Root Cause C (Render-Time `Math.random()` & Non-Deterministic `useMemo`):** `MemoryTree3D.tsx:469-478` calls `Math.random()` directly inside JSX render, causing ground debris to jump position/size on every re-render. `CanopyCluster`, `ExposedRoots`, `structuralBranches`, and `canopyPositions` also call `Math.random()` inside `useMemo` instead of a seeded PRNG.
   - **Root Cause D (Primitive Geometry & Materials):** `CanopyCluster` uses low-poly overlapping spheres (`12x10` segments), `Ground` is a flat solid-color circle, `Trunk` lacks bark/normal textures, and `BirthdayBlooms3D` spawns 20 separate `<mesh>` draw calls instead of `<instancedMesh>`.

### 4.2 Additional Functional & Code-Quality Bugs
- **`MemoryModal.tsx:24` — Stale Carousel Index:** `currentImage` state is never reset when `memory` changes; viewing image #3 of a collection and then opening a single-image memory renders `images[2]` (`undefined`).
- **`Index.tsx:198-201` & `MemoryModal.tsx:150` — False Deletion of Tagged Memories:** `onDelete` is passed even when `isTagged === true`; RLS rejects the DB `DELETE`, yet `setMemories` still filters it out of UI state.
- **`Index.tsx:318-321` — Full Page Reload on Tag Approval:** `onTagApproved` calls `window.location.reload()` instead of re-fetching memories.
- **`FriendsPanel.tsx:84-88` — Rejected Friendships Block Re-Search:** `loadFriends()` fetches all rows including `'rejected'` (if present in DB), causing `friendUserIds` in `handleSearch` to label rejected users as `"Already connected"`.
- **`PlantSeedForm.tsx:166,235` — Duplicate File Input & Re-Select Bug:** Two separate `<input ref={fileInputRef}>` branches exist; `handleFileChange` does not reset `e.target.value`, preventing re-selection of a removed file.
- **`src/index.css:105` — Invalid CSS Property:** `.leaf-special` contains `ring: 2px hsl(38 70% 80%);` (`ring` is not a valid CSS property).
- **`MemoryTree3D.tsx:353` — Unused Health State:** `isTreeHealthy(memories)` is computed (`healthy`) but never affects visuals.
- **Dead / Unused Files & Props:** `src/components/MemoryTree.tsx`, `src/lib/treeGeometry.ts`, `src/components/AuthGate.tsx`, `src/components/NavLink.tsx`, `src/App.css`, and `PlantSeedForm` `connections` / `toggleConnection`.
- **TypeScript Strictness Disabled:** `tsconfig.json` and `tsconfig.app.json` set `strict: false`, `strictNullChecks: false`, `noImplicitAny: false`, masking null/type defects (including undeclared `isTagged` property on `Memory` in `Index.tsx:139`).

---

## 5. Security Concerns

1. **Critical — RLS Privilege Escalation / IDOR on `memory_tags` (`supabase/migrations/20260325074110_...sql:50-56` & `20260325074411_...sql:3-12`):**
   - `"Users can insert tags they create"` only checks `WITH CHECK (auth.uid() = tagged_by_user_id)` — it **does not verify** that `auth.uid()` owns `memory_id` (`memories.user_id`) or that `tagged_user_id` is an accepted friend.
   - `"Tagged users can update their tags"` allows `tagged_user_id` to set `status = 'approved'`.
   - `"Tagged users can view tagged memories"` grants `SELECT` on `memories` whenever an approved `memory_tags` row exists for `auth.uid()`.
   - **Impact:** Any authenticated user who obtains or guesses a `memory_id` UUID can insert a `memory_tags` row with `tagged_by_user_id = auth.uid()`, `tagged_user_id = auth.uid()`, approve it (or insert with `status = 'approved'` directly!), and read any other user's private memory.

2. **High — `.env` Tracked in Git & Missing from `.gitignore`:**
   - `git ls-files .env` confirms `.env` is committed/tracked in Git, and `.gitignore` has no `.env` or `.env.*` entry. Even though `VITE_SUPABASE_PUBLISHABLE_KEY` is a client-side anon key, tracking `.env` creates risk of leaking environment config or future secrets across git history.

3. **Medium — Overly Broad `profiles` SELECT Policy (`20260325074110_...sql:68-70`):**
   - `"Authenticated users can search profiles"` grants `SELECT` on **all columns** of `public.profiles` (`USING (true)`), exposing every user's `birthdate` and `connections` list to any authenticated user rather than limiting search to `user_id` and `name` via a view or `SECURITY DEFINER` RPC.

4. **Medium — Missing `WITH CHECK` & Relationship Integrity on `friendships` / `memories` / `profiles`:**
   - `friendships` lacks `CHECK (requester_id <> addressee_id)` (self-friending) and lacks bidirectional uniqueness (`UNIQUE(LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id))`).
   - `UPDATE` policies on `friendships`, `memories`, `profiles`, and `memory_tags` omit `WITH CHECK` clauses (e.g., an addressee updating a friendship could mutate `requester_id`/`addressee_id` or columns other than `status`).

5. **Medium — Client-Side Validation & Image Integrity Gaps:**
   - `PlantSeedForm` advertises `"JPG, PNG, GIF up to 20MB"` (`line 181`) but performs no file size limit check or magic-byte/MIME validation (SVGs or huge files could be selected if `image/*` matches `image/svg+xml`).
   - No `auth` password strength feedback, rate-limit handling, or email confirmation state handling beyond raw Supabase error messages.

6. **Low — Supply-Chain & Template Hygiene:**
   - `npm audit` reports **30 total vulnerabilities** (16 in production dependencies: 1 critical, 12 high, 3 moderate) — notably `react-router-dom` (`@remix-run/router` <=1.23.2 XSS/open redirect), `zod` (<4.6.6 DoS), `ws`, `postcss`, `cross-spawn`.
   - `index.html` retains template `og:image` pointing to `lovable.dev`.

---

## 6. Missing Functionality

1. **Persistent Media Storage Pipeline:** Supabase Storage bucket (e.g., `memory-images`), private/signed URL or owner+friend-scoped storage RLS policies, client upload with progress/compression, and storage object cleanup on memory delete/edit.
2. **Memory Editing:** Edit modal/drawer for updating description, emotion, memory date, photos (add/remove in collections), and tagged friends.
3. **User Profile Management:** Profile settings modal/page to edit `name`, `birthdate`, avatar, default `connections`, password change, and account deletion.
4. **Auth Lifecycle Completions:** Forgot-password / reset-password flow, resend confirmation email, and proper handling when Supabase auto-logs-in on sign-up.
5. **Real-Time Sync & State Management:** Use `@tanstack/react-query` (already mounted) and/or Supabase Realtime subscriptions for friend requests, tag notifications, and shared memories instead of 30s polling and `window.location.reload()`.
6. **3D Tree UX & Controls:** Camera focus/zoom-to-branch or leaf on click, season/year filter or camera preset buttons, lighting/time-of-day toggle (auto vs. manual preview), proper 3D leaf meshes/billboard sprites with photo textures, and visual representation of `isTreeHealthy()`.
7. **Error Handling & Accessibility:** React Error Boundary (especially around WebGL `<Canvas>`), toast notifications on Supabase query/mutation failures, keyboard navigation, and ARIA labels on icon buttons.
8. **Automated Test Coverage:** Unit tests (`memory.ts`, `seasonTheme.ts`, tree layout math), component tests (`PlantSeedForm`, `MemoryModal`, `FriendsPanel`), and lint/typecheck CI gates.

---

## 7. Recommended Development Roadmap

- **Phase 2 — Security, Database & Storage Foundations:**
  - Fix critical `memory_tags` RLS privilege escalation (`INSERT` restricted to memory owner + accepted friend; restrict `UPDATE` columns/transitions via trigger or policy; allow tagged users with `pending` status to preview limited memory metadata via RPC/view for notifications).
  - Harden `friendships`, `profiles` (restricted search RPC/view hiding `birthdate`), and `memories` RLS + add DB indexes.
  - Provision Supabase Storage bucket + RLS policies for memory images; remove `.env` from git tracking and add to `.gitignore`.
- **Phase 3 — Core Bug Fixes & Styling Repair:**
  - Define missing Tailwind/CSS tokens or fix `Home.tsx` / `About.tsx` contrast & hero heading.
  - Fix `text-accent-foreground` contrast bugs, `MemoryModal` `currentImage` reset, tagged-memory delete guard, `PlantSeedForm` file input & upload to Supabase Storage, `NotFound.tsx` `<Link>`, and ESLint errors.
- **Phase 4 — 3D Tree Overhaul (`MemoryTree3D`):**
  - Anchor trunk/roots to ground dynamically (`y = 0` ground plane, trunk base at `y = 0`); replace random render-time calls with deterministic seeded PRNG.
  - Rebalance day/night lighting, hemisphere/fill lights, `<Environment>` IBL, and material albedos so tree and ground are rich and legible at all hours.
  - Redesign hierarchical branching (`Trunk -> Primary Year Branches -> Seasonal Sub-branches -> 3D Foliage & Leaf Sprites/Meshes`) with organic canopy placement and curved/clustered vine collections instead of vertical drop columns.
  - Wire `isTreeHealthy()` visuals, camera focus transitions, and WebGL ErrorBoundary.
- **Phase 5 — Missing Product Features & Real-Time Polish:**
  - Implement Memory Editing, User Profile Management, Password Reset, React Query + Realtime subscriptions (eliminating `window.location.reload()`), and toast error handling.
- **Phase 6 — Code Splitting, Testing & Hardening:**
  - Enable TypeScript `strict` incrementally, remove dead legacy files (`MemoryTree.tsx`, `treeGeometry.ts`, `AuthGate.tsx`, `App.css`) once confirmed unneeded, code-split Three.js chunk, add Vitest unit/component tests, and evaluate safe non-breaking `npm audit fix`.

---

## 8. Prioritized Implementation Backlog

| Priority | Item | Area | Rationale |
| --- | --- | --- | --- |
| **P0** | Fix `memory_tags` RLS privilege escalation & pending-tag notification preview | Security / DB | Prevents unauthorized access to any user's private memories and fixes empty tag notifications. |
| **P0** | Untrack `.env`, add `.env*` to `.gitignore` | Security / Repo | Stops environment file exposure in version control. |
| **P0** | Implement Supabase Storage bucket, policies, and upload/signed-URL flow in `PlantSeedForm` | Media / DB | Fixes broken memory thumbnails across sessions, reloads, and shared memories. |
| **P1** | Fix `Home.tsx` & `About.tsx` missing `forest-dark`/`forest-light` tokens & contrast | UI / Visual | Restores invisible hero heading and unreadable white-on-white cards/buttons. |
| **P1** | Fix `MemoryTree3D` lighting/day-night multiplier, `<Environment>`, and material albedos | 3D / Visual | Fixes near-black tree and ground at night/dusk/winter. |
| **P1** | Anchor trunk/roots to ground (`y=0`) and replace `Math.random()` in render/memo with seeded PRNG | 3D / Visual | Eliminates floating tree and teleporting debris. |
| **P1** | Fix `MemoryModal` `currentImage` reset, `isTagged` delete guard, and `text-accent-foreground` contrast | Core UX | Prevents blank modal images, misleading deletes, and unreadable tags. |
| **P2** | Redesign 3D branch hierarchy, canopy clusters, and 3D/natural leaf & vine arrangement | 3D / Visual | Fixes vertical leaf/vine columns and elevates overall tree aesthetics. |
| **P2** | Restrict `profiles` public search columns, harden `friendships` constraints & rejected re-requests | Security / Social | Protects user `birthdate` PII and prevents friendship edge-case bugs. |
| **P2** | Replace `window.location.reload()` with React Query / state refetch & error toasts | Architecture / UX | Smooth UX for tag approval, friends, and error recovery. |
| **P3** | Add Memory Editing, Profile Settings UI, and Forgot Password flow | Features | Completes core CRUD and account lifecycle. |
| **P3** | Fix ESLint errors (7), invalid CSS `ring` rule, `NotFound` `<Link>`, and dead code cleanup | Code Quality | Achieves clean lint/build baseline. |
| **P4** | Code-split 3D bundle (`1.53 MB` JS), enable TS strictness, add Vitest tests, review `npm audit fix` | Quality / Perf | Improves load performance, type safety, and regression coverage. |

---

## 9. Relevant Source File References

- **Routing & App Shell:** `src/App.tsx`, `src/pages/Home.tsx`, `src/pages/About.tsx`, `src/pages/Index.tsx`, `src/pages/NotFound.tsx`
- **Styling & Config:** `src/index.css`, `tailwind.config.ts`, `vite.config.ts`, `tsconfig.json`, `tsconfig.app.json`, `eslint.config.js`, `index.html`, `.gitignore`
- **Domain & Utilities:** `src/types/memory.ts`, `src/lib/seasonTheme.ts`, `src/lib/treeGeometry.ts` (unused), `src/lib/utils.ts`
- **3D Visualization:** `src/components/MemoryTree3D.tsx`, `src/components/TreeEffects.tsx`, `src/components/LeafNode.tsx`, `src/components/MemoryTree.tsx` (unused)
- **Memory & Social Features:** `src/components/PlantSeedForm.tsx`, `src/components/MemoryModal.tsx`, `src/components/TimelineView.tsx`, `src/components/FriendsPanel.tsx`, `src/components/FriendTagPicker.tsx`, `src/components/TagNotifications.tsx`
- **Auth & Supabase:** `src/components/AuthPage.tsx`, `src/components/AuthGate.tsx` (unused), `src/integrations/supabase/client.ts`, `src/integrations/supabase/types.ts`, `supabase/config.toml`, `supabase/migrations/20260226033513_10436e41-bddc-407a-9301-9fbcaa21f742.sql`, `supabase/migrations/20260325074110_5d830494-9bb0-4592-87cf-d3e540cb1f27.sql`, `supabase/migrations/20260325074411_b6757901-205d-40ad-b7a2-4883d5f8c748.sql`
- **Tests:** `vitest.config.ts`, `src/test/setup.ts`, `src/test/example.test.ts`

---

## 10. Verification Results

All non-destructive checks were executed against the unmodified workspace:

| Check | Command | Result | Details |
| --- | --- | --- | --- |
| **Lint** | `npm run lint` | **Failed (exit 1)** | **15 problems (7 errors, 8 warnings)**: `@typescript-eslint/no-explicit-any` in `src/components/AuthPage.tsx:47` and `src/pages/Index.tsx:25,114,129`; `@typescript-eslint/no-empty-object-type` in `src/components/ui/command.tsx:24` and `src/components/ui/textarea.tsx:5`; `@typescript-eslint/no-require-imports` in `tailwind.config.ts:101`; 8 `react-refresh/only-export-components` warnings (`TreeEffects.tsx` + UI primitives). |
| **Type Check** | `npx tsc --noEmit` | **Passed (exit 0)** | Zero errors under current permissive config (`strict: false`, `strictNullChecks: false`, `noImplicitAny: false`). |
| **Unit Tests** | `npm test` (`vitest run`) | **Passed (1/1)** | `src/test/example.test.ts` (1 placeholder test) passed in `2.95s` (`3ms` test time). No real application coverage. |
| **Production Build** | `npm run build` | **Passed (exit 0)** | Built 2,714 modules in `14.63s`. Emits chunk size warning: `dist/assets/index-1hgKNMwF.js` is `1,527.22 kB` (`435.51 kB` gzip) because Three.js/R3F/drei are bundled in the main chunk. |
| **Dependency Audit (All)** | `npm audit` | **30 vulnerabilities** | `1 low, 8 moderate, 18 high, 3 critical`. |
| **Dependency Audit (Prod)** | `npm audit --omit=dev` | **16 vulnerabilities** | `0 low, 3 moderate, 12 high, 1 critical` (including `@remix-run/router` / `react-router-dom`, `zod`, `ws`, `postcss`, `cross-spawn`, `lodash`, `glob`, `nanoid`, `fflate`, `brace-expansion`, `minimatch`). |
| **Git Secret Hygiene** | `git ls-files .env` | **Exposed in Git** | `.env` is tracked by Git and absent from `.gitignore`. |
