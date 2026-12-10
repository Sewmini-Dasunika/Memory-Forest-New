# Phase 3 — 3D Tree and UI Transformation

## High-realism transformation follow-up

- **Rendering/material architecture:** kept the interactive procedural tree rather than adding an unverified third-party model. No redistributable local tree model or bark assets were available. Generated a locally rendered bark material with color, normal, bump, and roughness maps; trunk, roots, and branch tubes use UVs and tapered curved geometry. Decorative leaves use shared curved 3D geometry with a raised ridge, back face, instanced placement, and instanced vein ribbons. No external asset or license dependency was added.
- **Memory growth and emotion:** added an emotion-specific twig from each memory's parent month/event branch to its leaf. The exact requested Normal/Happy/Sad/Special palette is shared by branch geometry, stems, leaf backs/edges, and markers; uploaded photo pixels remain untinted on the front surface. A newly created memory twig grows in and its branch/leaf edges receive a short-lived highlight. Existing emotion edits are reflected through the updated memory state and rebuilt tree plan.
- **Crown, camera, and environment:** retained the independent upper scaffold and tapered crown; bounds include trunk, roots, branches, decorative instances, and photo leaves. Camera distance now checks all eight Box3 corners against the vertical/horizontal camera frustum, viewport aspect, top safe area, and padding. Fit/reset continue to use those bounds. Day/night and terrain/far-forest colors were shifted toward brighter natural greens and blue-green atmosphere.
- **Scene labels:** removed persistent Drei HTML year, focus, hover-description, and health labels. Chronological navigation remains in the dashboard controls.
- **Development preview:** `/tree-preview` is registered only in development and renders the production `MemoryTree3D` with four synthetic emotions and generated local SVG data-URL textures. Preview texture access requires both development mode and an explicit prop; it does not request Supabase media or write synthetic records. The local WebGL preview was inspected: the crown and roots were visible, and a manual drag changed the viewing angle. The authenticated `/tree` experience and real uploaded-photo visibility were not verified.
- **Remaining visual limits:** this is still a procedural, stylized tree and distant forest, not a photorealistic scanned/GLB asset. The preview does not establish how real uploaded photos read at normal use distances, nor does it measure mobile frame rate, touch interaction, or performance on representative hardware. No claim of photorealistic visual success is made.

## Final photographic-leaf redesign

- Replaced the HTML photo cards with Three.js leaf meshes: pointed botanical silhouettes, curved surfaces with a raised ridge, a shallow double-sided edge, and a short stem. Authorized photo URLs from `getSignedMemoryMediaUrl` are mapped to the leaf UVs; tree textures are shared, capped at 512 pixels per side where `createImageBitmap` is available, and released when no rendered leaf references them. Failed image loads retry once with a refreshed signed URL. Videos remain leaf-shaped previews with a play glyph and play only in `MemoryModal`.
- Primary photo leaves are 0.19 × 0.27 world units; collection companions are 0.15 × 0.21. Emotion accents are subtle surface/edge lighting rather than rings. Collection leaves are connected by small curved vines. Nearby photos replace, rather than duplicate, their instanced fallback markers; detailed photo rendering is capped at 31 nearest leaves, with the recent memory kept visible.
- Reworked the shared curved leaf geometry for decorative foliage and photo textures. Decorative leaf transforms are generated once and reused by rendering and bounds measurement. Per-cluster decorative counts were reduced by about 58–60% from the immediately preceding tree model; the empty-tree scaffold was simplified from 31 to 24 branches while retaining three connected upper leader/twig pairs independent of memory count.
- Extended `THREE.Box3` bounds to include trunk, roots, all branches, the exact decorative-leaf instance transforms, and photo/collection silhouettes. The existing FOV/aspect/safe-viewport camera fit, reset, resize, orbit, modal, and authorization paths remain in place.
- No dashboard redesign, database/migration change, Supabase deployment, or storage-authorization change was made. The dev preview provides visual evidence for the production tree component, but authenticated real-media behavior remains unverified.

## Completed

- **Visual correction follow-up:** replaced the sparse, orange-first presentation with a fuller, broad-canopied fantasy tree. The deterministic scaffold supports moderate decorative foliage independent of memory count, including extra upper-crown structure. Memory thumbnail frames and markers were reduced, emotion glows softened, and default framing switched to a more spacious full-tree fit. Trunk and branch geometry, exposed roots, forest terrain, moss/ground details, and distant silhouettes were enriched; spring-green foliage remains the default with optional seasonal presentation.
- **Critical rendering follow-up:** corrected Drei HTML leaf sizing, fitted the scene from tree-only geometry bounds, made OrbitControls input explicit and cancellable during camera transitions, and moved the accessible MemoryModal into a Radix body portal above a bounded scene-overlay z-index range.
- Replaced the old spherical canopy/vine layout with a deterministic procedural tree plan: tapered trunk and roots, curved hierarchical branches, distributed foliage, ground details, and age- and memory-based growth.
- Organized real memory records chronologically into year, season, month, named-event, and individual-memory branches. Duplicate memory IDs are ignored; memories are not duplicated in the tree.
- Added emotion-colored memory twigs, clickable photo leaves, collection clusters, subtle hover highlighting, recent-memory growth animation, and distance-based detail rendering. Photographs use authorized textures on curved 3D geometry; distant views use lightweight instanced leaf markers.
- Added Day, Night, and Auto lighting; emotion filtering; focus selection for years, seasons, months, events, and memories; orbit/touch navigation; and reset/fit camera controls.
- Added season palettes, readable night lighting, subtle wind, falling leaves, fireflies, sad-memory rain, birthday blooms, and a WebGL/canvas fallback. Persistent floating tree labels were removed.
- Improved dashboard responsiveness and loading presentation, added accessible labels and scrollbar styling, and strengthened public-page text contrast. The landing hero heading was already present and remains in place.
- Deferred loading the 3D scene until the authenticated tree view is opened. Existing authentication, memory CRUD, friendship, tagging, and media authorization paths were not intentionally changed.
- Added deterministic hierarchy, filtering, placement, and geometry tests.

## Phase 3 files

- `src/components/MemoryTree3D.tsx`
- `src/components/MemoryLeaf.tsx`
- `src/components/MemoryModal.tsx`
- `src/components/MemoryMedia.tsx`
- `src/components/TreeEffects.tsx`
- `src/components/MemoryMedia.tsx`
- `src/components/LeafNode.tsx`
- `src/lib/treeModel.ts`
- `src/lib/treeColors.ts`
- `src/lib/treeGeometry.ts`
- `src/lib/treeCamera.ts`
- `src/lib/memoryLeafSizing.ts`
- `src/lib/memoryTextureCache.ts`
- `src/lib/seasonTheme.ts`
- `src/pages/Index.tsx`
- `src/pages/Home.tsx`
- `src/pages/About.tsx`
- `src/index.css`
- `src/test/treeModel.test.ts`
- `src/test/treeGeometry.test.ts`
- `src/test/treeCamera.test.ts`
- `src/test/memoryTextureCache.test.ts`
- `src/test/MemoryModal.test.tsx`

`src/components/MemoryTree.tsx` remains unchanged; the authenticated dashboard uses `MemoryTree3D`.

## Critical rendering and interaction fixes

- **Oversized photo leaves:** the earlier HTML thumbnail sizing fix was an interim state and is superseded by the final redesign above. Photo media now follows a curved leaf mesh at consistent world-space sizes; no full-size HTML image is rendered in the tree.
- **Clipped crown/roots:** framing previously used a fixed multiplier of tree height, ignoring actual branch/root/canopy extents, camera FOV, aspect ratio, and the dashboard’s top overlay. A tree-only `THREE.Box3` unions generated trunk, roots, branches, decorative instances, and photo/collection silhouettes. The fitter projects all eight bounds corners against the camera frustum, viewport aspect, and safe top area, then updates on resize. Geometry changes do not override a user-adjusted view; Fit/Reset use current bounds.
- **Rotation and zoom:** camera transitions could continue correcting camera position during a drag, while mouse/touch mappings were implicit. Left-drag rotation, wheel zoom, one-finger rotate, two-finger pinch, and unrestricted azimuth are now explicit. User input cancels camera transitions; drag-distance checks prevent a gesture from opening a memory. Camera animations run on initial framing, explicit camera actions, or viewport resize. Unfocused geometry changes before user manipulation update the initial fit directly; after manual movement they do not snap the camera back.
- **Scene overlays above the modal:** Drei HTML labels and hover descriptions were removed. The modal uses Radix Dialog’s body portal, focus management, and Escape handling at bounded layers 70/80. The dashboard passes modal state to the tree, which hides memory markers and thumbnails and disables OrbitControls until close.

## Verification

| Command | Result |
|---|---|
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 10 test files, 56 tests. Geometry, hierarchy, camera, and resource-cache tests are static/unit tests; no live database or storage tests ran. Existing test output includes jsdom and mocked-RLS stderr, but the suite passes. |
| `npm run build` | Passed; Vite reports stale Browserslist data and large chunks (724.57 KB main, 872.19 KB 3D before gzip). |
| Visual preview | Development `/tree-preview` rendered the production tree component with synthetic fixtures. Crown/roots were visible and manual orbit changed the view. Authenticated real-media, touch, and representative-device performance were not verified. |

No Supabase requests, database changes, migrations, or storage authorization changes were made. Automated tests are static/mocked and do not verify a live Supabase project.

## Deployment and data safety

- No database schema, policy, or Supabase migration changes were made for Phase 3; no Supabase deployment action is required.
- Deploy the application source through the project's normal frontend release process after reviewing the visual result. Do not run `supabase db push` or a database reset for this phase.
- Existing memories, media objects, accounts, friendships, and tags were not modified.

## Known limitations and remaining review

- Review the authenticated 3D scene and real private-media textures; the dev preview uses synthetic local images and does not verify signed media in the authenticated flow.
- Validate touch controls, modal layering, WebGL fallback, and frame-rate/performance on representative desktop and mobile devices.
- Verify authenticated flows and approved shared-memory media against the live project separately; they were not exercised in this phase.
- Add a dedicated annual-summary presentation if desired; year branches currently provide chronological focus and memory counts.
- The production build still emits large-chunk and stale Browserslist warnings. The landing bundle is reduced by lazy-loading the 3D view, but the tree chunk remains sizeable.
- The two full-repository lint errors are in untouched UI primitives and remain blockers for a clean repository-wide lint run.
