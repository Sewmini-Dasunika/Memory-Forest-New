# Memory Forest — Final MVP Report

This report summarizes the existing application and the current Social Forest landscape integration. No database migrations were rerun, remote Supabase was changed, the database was reset, or a deployment was made.

Automated tests mock Supabase. They are not live authenticated integration tests. No two-account session was run in this pass.

## 3D label and signboard removal

Removed the Social Forest's category nameplates, signboard meshes, and support poles. Added back only a minimal camera-facing owner name above each user tree, using existing profile names and private friend nicknames; the current user's name includes “· You”. Labels track tree height, stay screen-sized, and do not intercept pointer input. Friend and grove selection dropdowns, tree click focusing, relationship categories, and memory-leaf interactions remain available. No physical markers were added. The Personal Tree has no 3D-anchored tree-name label; its application controls and header remain unchanged.

Modified: `src/components/SocialForest3D.tsx`, `FINAL_MVP_REPORT.md`.

Verification for this correction: TypeScript passed; `npm test` passed with 13 files and 94 tests; `npm run build` passed with the existing large-chunk warning. No browser or development server was started.

## Social Forest landscape integration

The Social Forest ground and decor use the existing Personal Tree landscape renderer, with the Social Forest terrain-height function for ground, vegetation, woodland trees, and mountains. The shared scene retains the textured terrain, seasonal palettes, sky, fog, lighting, and lightweight vegetation wind. No external assets or dependencies were added.

The protected friendship area is derived from the current grove and tree positions. Each category grove reserves a minimum area that expands to include its outermost friendship tree, with individual tree-root clearances. Larger bushes, rocks, and decorative woodland trees are kept outside the reserved zones, with additional clearance for tree canopies. Distant mountains are generated beyond the protected area and do not contribute to camera-fitting bounds.

All road, trail, footpath, and route meshes and their shared generation/rendering helpers have been removed from Personal Tree and Social Forest. Path-only vegetation/tree spacing logic and Social Forest pathway data are also gone, so environmental objects no longer leave route-shaped gaps. Relationship categories, friend placement, camera navigation, terrain, and other environment visuals remain unchanged. Decorative animal models, placement data, and movement calculations were removed earlier; no replacement animals were added.

Modified for this integration:

- `src/components/SocialForest3D.tsx`
- `src/components/PersonalForestLandscape.tsx`
- `src/components/LivingForestEnvironment.tsx`
- `src/components/MemoryTree3D.tsx`
- `src/lib/relationshipCategories.ts`
- `src/lib/livingForest.ts`
- `src/lib/treeGeometry.ts`
- `src/test/phase4_4.test.ts`
- `src/test/livingForest.test.ts`
- `src/test/treeGeometry.test.ts`
- `FINAL_MVP_REPORT.md`

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 13 files, 94 tests |
| `npm run build` | Passed; Vite reports chunks larger than 500 kB |
| Browser verification | Not performed as requested; no browser or development server was started |

Focused regressions cover dynamic protected-grove expansion, canopy clearance, mountain separation, root clearance, category reassignment, and layout-scaled environment placement. The existing procedural/local assets remain in use; there are no new third-party assets or licence requirements.

## Personal Tree landscape enhancement

The Personal Tree has a continuous 620-unit procedural landscape with locally generated, tileable ground color, normal, and roughness textures; distant clustered woodland; a mountain ring; a sky gradient; and drifting clouds. No roads or paths are rendered. Personal Tree terrain uses its own elevation function; Social Forest reuses the landscape renderer with its existing forest terrain elevation. Camera fitting remains based on meaningful tree geometry rather than decorative scenery.

The deterministic instanced environment adds dense grass, flower patches, ferns, mushrooms, bushes, fallen leaves, rocks, and moss. Plants retain their central trunk/root clearances. Grass and plants use lightweight shader wind; winter uses a pale ground palette and reduced grass/plant visibility. Spring, Summer, Autumn, Winter, and Auto remain separate from memory-date classification and memory branch colors. Auto maps March–May to Spring, June–August to Summer, September–November to Autumn, and December–February to Winter. Environment quality offers Low, Medium, and High and defaults to Medium.

Procedural animals were part of the earlier Personal Tree environment, but have now been removed from the shared environment renderer as requested. Environment meshes do not intercept memory clicks or camera controls. No third-party or remote assets and no dependencies were added; existing asset provenance is recorded in `ASSET_LICENSES.md`.

Modified for this enhancement:

- `src/components/PersonalForestLandscape.tsx`
- `src/components/LivingForestEnvironment.tsx`
- `src/components/MemoryTree3D.tsx`
- `src/lib/treeGeometry.ts`
- `src/lib/livingForest.ts`
- `src/test/livingForest.test.ts`
- `src/test/treeGeometry.test.ts`
- `src/test/treeCamera.test.ts`
- `ASSET_LICENSES.md`
- `FINAL_MVP_REPORT.md`

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm run lint` | Passed with 0 errors and 8 existing Fast Refresh warnings |
| `npm test` | Passed: 13 files, 98 tests |
| Focused wildlife regression | Passed: 7 tests after the final movement-boundary assertion |
| `npm run build` | Passed; Vite reports chunks larger than 500 kB |
| Browser verification | Not performed as requested; no browser or development server was started |

Known limitations: terrain, scenery, and animals are stylized procedural models; wildlife follows simple deterministic looping movement rather than advanced AI. Seasons change palettes and visibility without animated transitions. There is no weather simulation or environmental audio. Manual visual verification remains outstanding.

## Ground visibility camera fix

The confirmed cause was camera control, not terrain face orientation: both `OrbitControls` allowed a maximum polar angle near 180 degrees, so the camera could orbit below the surface. Panning and dolly zoom were not constrained by terrain height, and the camera rigs' smooth automatic transitions moved camera and target independently without a ground check. The terrain is an upward-facing plane with the existing single-sided standard material; it was not appropriate to make it double-sided. Its finite extent also left too little margin for the available pan/zoom range.

The shared camera helper now keeps both camera and target above the seed-specific terrain elevation. Both rigs apply it to automatic transition endpoints and on each frame after controls/collision updates, while retaining damping and all azimuth rotation. The maximum orbit polar angle is now just above the horizon, allowing ground-level views while excluding below-ground orbit. The Personal Tree now uses the 620-unit landscape described above; Social Forest terrain scales with forest extent and is at least 320 units. Terrain tessellation scales with size to preserve detail density.

Modified for this fix:

- `src/lib/treeCamera.ts`
- `src/components/MemoryTree3D.tsx`
- `src/components/SocialForest3D.tsx`
- `src/test/treeCamera.test.ts`
- `FINAL_MVP_REPORT.md`

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 12 files, 82 tests, including five camera/terrain regressions |
| `npm run build` | Passed; Vite reports the existing large-chunk warning |
| Development browser preview | Personal Tree rendered. Social Forest rendered in full-forest and focused-tree views; both camera controls remained available. |

The browser check was visual; pointer-driven orbit, pan, and wheel gestures were not separately automated. The regression tests directly exercise orbit limits, terrain clamping after pan/dolly, transition-frame clamping, and valid above-ground exploration.

## Camera zoom and free-navigation follow-up

The remaining zoom problem had two causes: Personal Tree allowed a fixed 200-unit zoom and Social Forest 400 units, while their fog distances stayed at small fixed/extent-based ranges. In Social Forest, the max zoom was also based on the currently focused tree or grove rather than the whole navigable forest. The previous target-bound clamp changed only the controls target, and its in-place vector subtraction could collapse valid horizontal targets. Scene-level double-click focus was not implemented.

The camera rigs now calculate their max distance from meaningful tree geometry and the current viewport/FOV. Social Forest computes this from the union of friend-tree bounds and every relationship-grove bound; terrain and background scenery are excluded. Pan bounds use the same full navigation area plus a proportional margin and shift camera position with the target at the boundary. The existing cursor-centered OrbitControls zoom remains enabled. A double-click on scene geometry smoothly focuses the clicked world position. Automatic frame/focus transitions retain damping and are still cancelled when OrbitControls begins manual interaction.

Fog near/far distances and perspective far clipping now scale with the calculated overview range; the close-up near clip remains 0.05. Terrain-height checks and the above-ground polar limit remain active.

Modified for this follow-up:

- `src/lib/treeCamera.ts`
- `src/components/MemoryTree3D.tsx`
- `src/components/SocialForest3D.tsx`
- `src/test/treeCamera.test.ts`
- `FINAL_MVP_REPORT.md`

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 12 files, 88 tests, including dynamic zoom, grove bounds, synchronized pan, clipping, and terrain regressions |
| `npm run build` | Passed; the existing Vite large-chunk warning remains |

**Browser verification is incomplete.** The Playwright operation was interrupted and the preview page was no longer available to close; the temporary Vite listener was stopped. No mouse-wheel, right/middle-drag, cursor-zoom, double-click-focus, reset, or fit interaction was verified in this follow-up. Please perform those checks manually in your browser.

## Shared forest style and tree scaling

The Personal Tree and Social Forest now use the same shared environment theme for terrain, ground vegetation, sky, fog, and daylight lighting. The shared Spring palette is the initial environment selection in both scenes; the Personal Tree's season selector still allows Auto and each explicit season. This environment season is independent of memory dates and does not change memory data or tree emotion colors.

The shared ground palette uses fresh greens, and the flower palette is pink `#EF75AF`, yellow `#FFD43B`, purple `#A46BDB`, orange `#F58B40`, red `#E85858`, blue `#649FE8`, and ivory-white `#FFF9E9`. Existing sky-gradient, cloud, terrain texture, and deterministic clustered vegetation renderers are reused; vegetation remains instanced and its placements leave established trunk/root clearances and open areas.

Tree plans now use a 6.4-unit base height. In Social Forest, the owner's tree retains scale 1, while friend trees are normalized by their rendered bounds to 86% of the owner's visual height, independent of plan-height variation. When no owner tree is present, the tallest friend is used as the reference. The shared grass transform is at most 0.09425 units high; the 6.4-unit base tree and 0.86 friend ratio keep the intended tree-to-grass height ratio above 50:1. Trees retain uniform XYZ scaling, so their proportions are preserved.

The prior friend sizing used a fixed 0.72 scale despite differing generated plan heights, and the Personal Tree used separate environment theme and lighting settings. Applying the shared visual theme and sizing friends from their measured bounds resolves those inconsistencies. Personal Tree season selection remains available, and the Personal Tree-specific palette and tree materials are unchanged.

Modified for this update:

- `src/lib/treeModel.ts`
- `src/lib/livingForest.ts`
- `src/components/SocialForest3D.tsx`
- `src/components/MemoryTree3D.tsx`
- `src/components/LivingForestEnvironment.tsx`
- `src/components/PersonalForestLandscape.tsx`
- `src/components/TreeEffects.tsx`
- `src/test/treeModel.test.ts`
- `src/test/livingForest.test.ts`
- `src/test/treeCamera.test.ts`
- `src/test/phase4_4.test.ts`
- `FINAL_MVP_REPORT.md`

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 13 files, 97 tests |
| `npm run build` | Passed; Vite reports chunks larger than 500 kB |
| Browser verification | Not performed; no browser or development server was started |

Focused regressions verify normalized friend heights, the greater-than-50:1 tree-to-grass ratio, the exact shared flower palette, preserved Personal Tree palette behavior, and camera framing after increasing tree size. The existing grove/vegetation test uses a 15-second timeout because its large deterministic-placement scenario can exceed Vitest's 5-second default under load.

Remaining limitation: rendered appearance and normal-distance readability were not visually inspected in a browser. The visual styling and layout are verified by code-level tests and the production build only.

## Memory tree size increase

Applied fixed, uniform multipliers relative to the prior rendered sizes: the Personal Tree is 2.0x in its standalone scene and the Social Forest owner tree; each friend tree uses 1.85x. The model plans and geometries are not mutated, so rerenders do not compound scaling. Tree trunks, roots, branches, foliage, memory leaves, and photo leaves scale together. The standalone tree scales around its existing ground-level origin; Social Forest recalculates terrain height after any overlap adjustment.

Friend trees are first normalized to a consistent 86% of the owner's unscaled rendered height, then receive the 1.85x multiplier. Relative to the owner's 2.0x scale, all friends remain approximately 79.6% of the Personal Tree height. Label anchors are inside each scaled tree group and therefore follow the new tree height automatically.

Social Forest derives camera framing, zoom limits, camera collision capsules, pan bounds, grove bounds, selection targets, and navigable terrain extent from the scaled tree bounds. A deterministic placement pass moves only trees whose canopy bounding circles overlap; it keeps the owner anchored, retains each tree's relationship category, recomputes ground elevation at adjusted positions, and lets grove/environment protection regions follow the resolved positions. Decorative background trees and all ground, vegetation, mountain, lighting, and sky rendering remain unchanged.

The maximum shared grass height remains 0.09425 world units. Focused scale tests confirm the larger Personal and friend trees remain above the required 50:1 tree-to-grass ratio and verify deterministic non-overlapping canopy placement.

Modified for this update:

- `src/lib/treeModel.ts`
- `src/components/MemoryTree3D.tsx`
- `src/components/SocialForest3D.tsx`
- `src/test/treeModel.test.ts`
- `FINAL_MVP_REPORT.md`

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 13 files, 98 tests |
| `npm run build` | Passed; Vite reports chunks larger than 500 kB |
| Browser verification | Not performed; no browser or development server was started |

## Social Forest ornamental perimeter

Added a deterministic instanced woodland-tree perimeter outside the computed protected friendship-zone boundary. Its centerline is 18 world units beyond the outer protected radius, with trees spaced at approximately 9.8 world units around the circumference, slight radial and angular variation, varied height and canopy width, a mix of evergreen and broadleaf shapes, and subtle trunk lean. The generator verifies each placement remains outside protected grove zones and aligns it to the existing terrain elevation.

The existing Social Forest outer woodland layer now starts farther out, leaving a clear lane for the new perimeter and preventing tree canopies from overlapping between the two layers. Friendship-tree positions, relationship categories, mountain geometry, and the standalone Personal Tree remain unchanged. The shared instanced renderer handles the new placements; only perimeter trees use the new lean values.

Modified:

- `src/lib/livingForest.ts`
- `src/components/PersonalForestLandscape.tsx`
- `src/test/livingForest.test.ts`
- `FINAL_MVP_REPORT.md`

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 13 files, 99 tests |
| `npm run build` | Passed; Vite reports chunks larger than 500 kB |
| Browser verification | Not performed; no browser or development server was started |

Focused tests verify deterministic placement, perimeter density, terrain alignment, variation, clearance from protected groves, and spacing between neighboring perimeter canopies. Browser inspection was not performed, so the visual enclosure has not been independently confirmed.

## Dense Social Forest woodland enclosure

The intermediate enclosure still placed its additional trees on evenly spaced concentric rows, which read as circular borders rather than natural forest. Its camera-distance foliage caps (112/56/24) also reduced distant trees to sparse canopies. This update replaces those patterns with clustered placement and denser foliage.

Ornamental trees are now distributed across the full annulus from 14 units beyond the protected clearing to 30 units inside the mountain radius. Seeded cluster centers, irregular offsets, variable spacing, and clearance checks against the existing woodland avoid visible rings and grid-like rows while retaining full 360-degree coverage. The deterministic target count scales with annulus area (300–900 added trees), while the existing quality-scaled woodland remains in place. All generated trees stay terrain-aligned and outside the protected friendship area.

Four instanced variants reuse the Personal Tree's curved trunks, scaffold/root branches, and foliage structure, without memory branches or photographic leaves. Supplemental foliage is distributed along every scaffold branch to fill the mid and upper canopy. Foliage density was increased again with camera-distance budgets of 900/720/560 leaves per tree, using compact 4×2 leaf geometry. Trees remain outside camera-fitting bounds. The standalone Personal Tree renderer, scene lighting, ground, vegetation, mountains, friendship trees, and labels are unchanged.

Social Forest protected regions continue to use each scaled tree's actual rendered canopy bounds and clearance margin. Additional ornamental-only visibility zones keep new trees outside a 28-unit buffer beyond the Personal Tree canopy and a 14-unit buffer beyond each friendship-tree canopy. These zones are applied to both clustered woodland plans, without changing vegetation, mountain bounds, memory-tree positions, or relationship categories. Focused tests cover irregular annular distribution, density variation, deterministic results, protected-area clearance, terrain alignment, and full foliage coverage in all four seeded templates.

Modified:

- `src/components/PersonalForestLandscape.tsx`
- `src/lib/livingForest.ts`
- `src/lib/relationshipCategories.ts`
- `src/lib/treeGeometry.ts`
- `src/test/livingForest.test.ts`
- `src/test/phase4_4.test.ts`
- `src/test/treeGeometry.test.ts`
- `FINAL_MVP_REPORT.md`

Verification for this refinement:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 13 files, 102 tests |
| `npm run build` | Passed; Vite reports the existing large-chunk warning |
| Browser verification | Not performed as requested |

No development server or browser session was started.

Remaining limitation: the final woodland appearance has not been visually inspected in a browser. Actual placement and instance totals vary with the protected forest extent and environment quality.

### Ornamental canopy fullness follow-up

Added more leaves along every ornamental scaffold branch and raised camera-distance instance budgets to 900 leaves nearby, 720 at mid-range, and 560 at long range. The focused geometry regression now checks at least 900 generated leaves and dense mid-to-upper canopy coverage. Functional memory-tree foliage is unchanged.

Verification for this follow-up:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test -- src/test/treeGeometry.test.ts` | Passed: 1 file, 11 tests |
| `npm run build` | Passed; existing large-chunk warning |

## Social Forest tree visual hierarchy

The owner tree keeps its existing 2.0x scale and the friendship trees keep their consistent 1.85x scale. Ornamental trees now use an 8.1–9.8 unit height range and 4.1–6.7 unit canopy width range, below the functional memory trees, and their foliage colors are softened only in the shared Social Forest renderer. Existing seeded clusters, canopy exclusion zones, instancing, and dense foliage remain in place.

Ornamental sizing verification: TypeScript passed; `npm test -- src/test/livingForest.test.ts` passed (5 tests); production build passed with the existing large-chunk warning.

The initial fit now frames all rendered memory-tree bounds around the Personal Tree's horizontal position, making it the center of the opening view while keeping friendship trees in frame. Subsequent fit, focus, and grove camera requests retain their existing bounds. Decorative woodland and mountains remain excluded from functional tree camera fitting. The owner label has a higher-contrast natural treatment; owner illumination is gently warmer/brighter, with a modest increase to the shared fill light for friendship-tree visibility. Bark, memory-tree geometry and colors, owner/friend positions, labels for friends, interactions, and environment layout are otherwise preserved.

Ornamental trunk and scaffold colors are randomly selected per tree from the requested eight-color palette: `#166821`, `#2C8B29`, `#679B31`, `#9EB444`, `#83B44B`, `#5F9950`, `#E6E6E6`, and `#5C3419`. Seeded selection keeps the result stable between renders. Ornamental material vertex colors remain disabled so the assigned tints show through while retaining the procedural bark texture. Functional memory-tree bark is unchanged.

Modified:

- `src/components/SocialForest3D.tsx`
- `src/components/PersonalForestLandscape.tsx`
- `src/lib/livingForest.ts`
- `src/lib/treeCamera.ts`
- `src/test/livingForest.test.ts`
- `src/test/treeCamera.test.ts`
- `src/lib/treeGeometry.ts`
- `src/test/treeGeometry.test.ts`
- `FINAL_MVP_REPORT.md`

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test -- src/test/treeGeometry.test.ts` | Passed: 1 file, 11 tests |
| `npm run build` | Passed; Vite reports the existing large-chunk warning |

No browser or development server was started.

## Completed MVP features

- Email authentication, profile settings, and password reset.
- Personal Tree with memory creation, editing, deletion, and photo, video, and collection uploads in private storage.
- Memory leaf selection and owner-only memory details.
- Friend requests, friend tagging, and shared-memory invitations.
- Relationship categories and private nicknames.
- Social Forest placement by relationship grove, with each tree keeping its own branches. Trees are not physically connected, and shared memories do not duplicate memory rows or media.
- Optional Personal Tree inclusion of an approved shared memory, removable by the recipient without deleting the original.
- Annual memory summaries, including tied most-active months.
- Free mouse navigation: left-drag rotate, right- or middle-drag pan, and wheel zoom.
- Development-only `/tree-preview`. The production bundle does not register that route.

## Confirmed bugs fixed

- ESLint errors from empty interfaces in `src/components/ui/command.tsx` and `src/components/ui/textarea.tsx`.
- Annual summaries now keep every month that shares the highest count, and the year view labels that set as a tie. The earliest tied month remains `mostActiveMonth`.
- Emotion colors for Happy, Sad, Normal, and Special now follow `MEMORY_EMOTION_PALETTE` in the 2D leaf glow, timeline and summary badges, and CSS tokens. Special is purple (`#B28AD9`), not amber.
- Unavailable-media placeholders clip inside their frame. Long words can break, the icon scales with the container, and small thumbnails in the timeline, recent-memory toast, and leaf strip use the compact icon-only fallback.
- The forest header can scroll instead of forcing the icon row off a narrow screen. The memory-count pill is hidden below the `sm` breakpoint. The long camera hint is hidden below `xl`.
- Icon navigation controls use tooltip content plus accessible names. The invitation bell exposes a pending count in its accessible name.
- React Router refresh paths are covered by `vercel.json` and `netlify.toml`.

## Modified files in this cleanup

- `src/components/ui/command.tsx`
- `src/components/ui/textarea.tsx`
- `src/index.css`
- `src/components/LeafNode.tsx`
- `src/components/MemoryMedia.tsx`
- `src/components/MemoryTree3D.tsx`
- `src/components/SocialForest3D.tsx`
- `src/components/TagNotifications.tsx`
- `src/components/TimelineView.tsx`
- `src/components/YearSummaryView.tsx`
- `src/lib/yearSummary.ts`
- `src/pages/Index.tsx`
- `src/test/phase4Features.test.ts`
- `README.md`
- `vercel.json`
- `netlify.toml`
- `FINAL_MVP_REPORT.md`

Earlier uncommitted application work was left in place and was not reverted.

## Verification results

Commands were run from the project root on 2 December 2026.

| Command | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed, exit 0 |
| `npm run lint` | Passed with 0 errors and 8 existing Fast Refresh warnings |
| `npm test` | Passed: 12 files, 77 tests |
| `npm run build` | Passed. Vite warned that `index` and `MemoryTree3D` chunks exceed 500 kB |
| `npm audit --omit=dev` | Exit 1: 16 vulnerabilities (3 moderate, 12 high, 1 critical) |

`git check-ignore` reports `.gitignore` line 16 ignores `.env`. A search of `src/` for `service_role` is part of the passing security tests. `.env.example` contains only public placeholder names. The production `dist` assets do not contain `tree-preview` or `TreePreview`.

Fast Refresh warnings, left as-is:

- `src/components/TreeEffects.tsx`
- `src/components/ui/badge.tsx`
- `src/components/ui/button.tsx`
- `src/components/ui/form.tsx`
- `src/components/ui/navigation-menu.tsx`
- `src/components/ui/sidebar.tsx`
- `src/components/ui/sonner.tsx`
- `src/components/ui/toggle.tsx`

`npm audit fix` and `npm audit fix --force` were not run. The critical finding is `cross-spawn` via `@react-three/drei` → `cross-env`. The installed copy is `7.1.2`, which is outside the advisory range `7.0.0–7.0.6` printed by the audit. The remaining findings are transitive, including React Router through `7.18.2` and Zod below `4.6.6`. Updating Zod would be a breaking major upgrade.

## Remaining known limitations

- No live two-account test was run. Shared-memory RLS, private media URLs, and friendship cleanup still need that manual check.
- Social Forest refreshes on user actions and the invitation poll. It does not subscribe to the other account in realtime.
- Camera collision uses approximate capsules around the trunk and major branches.
- The Legacy control still opens the earlier 2D tree. A dedicated Legacy Tree product was not added.
- Production bundles remain large. No extra chunk split was introduced.
- Dependency advisories above were reported and not force-fixed.

## Manual two-account testing

Use two real accounts after the Phase 2A, 2B, 4.3, and 4.4 migrations are already present. Do not reset the database.

1. Accept a friendship. On account A, set a category and nickname. Confirm only A sees that label and grove, and that moving one friend does not move the others.
2. As A, create a memory, attach a photo or video, and tag B. Confirm a branch appears on A's Personal Tree and a separate pending branch appears on B's named tree in A's Social Forest. Confirm B's notification shows the sender and a generic invitation, not the description or media.
3. As B, reject one invitation and confirm it disappears from B's forest and Personal Tree. Approve a second invitation. Refresh both accounts. Confirm an independent branch appears on A's named tree in B's Social Forest, and that the memory is not on B's Personal Tree until B chooses **Add to My Tree**.
4. As B, remove that personal addition. Confirm the original memory remains for A and on the relationship trees.
5. As A, revoke the share. Refresh B and confirm the memory and any new media URL are gone.
6. Open memory details from a leaf click, edit and delete only as the owner, and confirm a drag across a leaf does not open it.
7. In both 3D views, rotate, pan, zoom, fit, and reset. Change lighting and foliage season. On a phone-width window, confirm the header controls remain reachable and unavailable-media thumbnails stay inside their frames.
8. Open **Year in Memories** for a year with an equal peak in two months and confirm both months are listed as a tie.

## Production deployment

1. Confirm the four migrations listed in `README.md` are already applied. Do not rerun them blindly and do not reset the database.
2. Set only `VITE_SUPABASE_PROJECT_ID`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY` in the host. Do not set a service-role key.
3. Build with `npm run build` and publish `dist`.
4. Use the included `vercel.json` or `netlify.toml` so `/tree` and `/about` resolve to `index.html`.
5. Confirm `/tree-preview` returns the not-found page in the production build.

## Deployment readiness

The frontend is ready to build and host as a static SPA. Typecheck, lint, unit tests, and the production build succeeded. It is not ready to treat as fully verified in production until the manual two-account checklist passes against the already deployed database, and until the dependency advisories are accepted or patched without a forced major upgrade.

## Social Forest composition refinement

The previous Social Forest layout placed all seven relationship groves close to the central Personal Tree. Combined with the inner seating offsets, this made category areas feel clustered instead of distributed across the forest. The central tree also had no warm, scene-specific lighting accent.

Relationship grove centers now orbit at a wider 88-unit baseline and move farther out when a category's protected area requires more room. All seven category groves remain evenly distributed around the Personal Tree; friends retain deterministic UUID-based seating and stay clustered inside their own category area. Protected clearings size to actual tree positions and remain separated from the central tree and neighboring groves. Existing camera-fitting bounds continue to derive from the updated tree and grove bounds.

When Social Forest supplies root zones, the shared landscape planner adds modest deterministic grass, fern, moss, and flower clusters near user-tree clearings while retaining root clearance. Personal Tree supplies no Social Forest root zones, so its environment placement is unchanged. Social Forest also receives a restrained warm daytime fill, a subtle point light at the user's Personal Tree, and twelve slow-moving, pointer-transparent firefly points at night. Tree geometry, bark, memory leaves, friendship positions within categories, owner labels, relationship assignments, lighting controls, camera controls, and shared-memory behavior remain intact.

Modified for this refinement:

- `src/lib/relationshipCategories.ts`
- `src/lib/livingForest.ts`
- `src/components/SocialForest3D.tsx`
- `src/test/phase4_4.test.ts`
- `src/test/livingForest.test.ts`
- `FINAL_MVP_REPORT.md`

### Category spacing refinement

The minimum orbit radius for relationship category centers is now 88 units, keeping the seven designated category areas distributed around the forest instead of close to the Personal Tree. Same-category friends retain their deterministic local seating, and existing protected-area, camera-fitting, woodland, and mountain calculations continue to expand from the updated positions.

Focused regression coverage verifies the expanded radius and that friends remain closer to their assigned category grove than to any other grove.

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test -- src/test/phase4_4.test.ts` | Passed: 1 file, 11 tests |
| `npm run build` | Passed; Vite reports existing chunks larger than 500 kB |
| Browser verification | Not performed; no browser or development server was started |

Remaining limitation: visual appearance has not been manually inspected in a browser. The existing production bundle-size warning remains.

## Social Forest vibrant visual theme

The washed-out appearance came from Social Forest reusing the shared landscape's muted Personal Tree palettes. In December, automatic season selection also chose Winter, which applied pale gray-green terrain and foliage and hid seasonal flowers; the inherited sky, fog, and lighting colors further muted the scene.

Added a Social Forest-only visual theme configuration for seasonal terrain and vegetation colors, a blue-to-ivory daytime sky, atmospheric fog, mountain tints, and balanced warm daylight/cool moonlight. Social Forest now uses brighter green foliage and the requested coordinated flower palette in blooming seasons, while Autumn has warm seasonal foliage and Winter has bright snow-toned ground with cool evergreen scenery. Existing landscape geometry, elevation, vegetation placement, and seasonal selection behavior remain unchanged. The shared landscape and environment components default to their original Personal Tree theme, and no global materials or memory-tree materials were changed.

Modified:

- `src/lib/livingForest.ts`
- `src/components/PersonalForestLandscape.tsx`
- `src/components/LivingForestEnvironment.tsx`
- `src/components/SocialForest3D.tsx`
- `src/test/livingForest.test.ts`
- `FINAL_MVP_REPORT.md`

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed on standalone rerun: 13 files, 96 tests |
| `npm run build` | Passed; Vite reports chunks larger than 500 kB |
| Browser verification | Not performed as requested |

The first test run, concurrent with type-check and build, hit the existing 5-second timeout in a heavy grove/vegetation test; that full test suite passed when rerun without concurrent build load. No browser or development server was started.

## Social Forest ground vegetation

Added deterministic, Social Forest-only meadow patches to the existing procedural environment plan. Patches combine small irregular grass clumps, coordinated-color tiny flowers, fern undergrowth, and moss. Additional compact flower clusters grow around selected existing shrubs to create small flowering-bush groupings. New placements avoid tree-root clearances and rocks; grass retains per-clump height and color variation and receives a slight seeded lean.

Spring has the fullest flower and fresh-growth density, Summer remains lush with moderate blooms, Autumn reduces flower and ground-cover density, and Winter adds sparse ground cover with no new flowers. Existing winter visibility rules for flowers, ferns, and grass remain in force. Vegetation uses seeded placement and the existing shared InstancedMesh renderer and geometries; no new dependencies or standalone meshes were added. The plan's default theme remains Personal Tree, so its environment appearance and placement behavior are unchanged.

Modified:

- `src/lib/livingForest.ts`
- `src/components/LivingForestEnvironment.tsx`
- `src/test/livingForest.test.ts`
- `src/test/phase4_4.test.ts`
- `FINAL_MVP_REPORT.md`

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 13 files, 97 tests |
| `npm run build` | Passed; existing Vite chunk-size warning remains |
| Browser verification | Not performed as requested |

## Social Forest vegetation visibility correction

The earlier vegetation work was mounted in the active Social Forest scene and produced seeded placements; the renderer was not missing, and its instanced meshes already applied terrain elevation, instance colors, and refreshed bounding spheres. The visual mismatch came from the active settings and scale: Social Forest still passed `resolveEnvironmentSeason('Auto')`, which selects Winter in December. That applied near-white winter terrain and foliage, hid flowers and ferns, and retained only every fourth grass placement. The Social grass clumps were also narrow five-blade shapes with small transforms, flower petals and stems were centimeter-scale, and bushes were small dodecahedrons. In addition, the planner excluded bushes as well as rocks from protected friendship groves. The wind shader does not replace instance colors, so it was not the palette cause.

Social Forest now uses an independent Spring environment default; calendar season resolution and the original Personal Tree theme remain unchanged. Social vegetation uses a separate fuller renderer: grass clumps have eight curved blades nearby and five at distance, flower heads have seven petals with larger visible stems and leaves, ferns are instanced six-frond forms with paired leaflets, and bushes combine fourteen leaf blades with nearby flower groups. Social grass, flowers, ferns, and bushes use their larger Social-only transforms; Personal Tree transforms and palette remain as before. Seeded patches favor the central friendship-forest region while retaining placements across the full terrain. Each grove gets six attempts to place root-cleared undergrowth and up to one flowering bush; only rocks and the existing large decorative trees remain excluded from protected areas. Moss and ferns also grow around selected rocks. Terrain-height placement, root clearances, InstancedMesh rendering, and computed instance bounds are retained. The Social placement planner uses spatially indexed root and rock clearances to avoid repeated full-list scans.

Generated vegetation counts are seed-, forest-size-, and quality-dependent. At Medium quality, the planner's pre-season targets are 6,800 grass clumps, 360 ferns, 180 bushes, and 360 moss placements per 116-unit area scale; Spring multiplies these ground-cover targets by 1.2, Summer by 1, Autumn by 0.58, and Winter by 0.2. Spring adds 24–43 grass clumps and 7–14 flowers per meadow patch; existing flower patches contain 5–9 flowers, and flowering shrubs add 9–16 blooms. Each protected grove gets six attempted grass/ground-cover placements and up to one leafy shrub with 9–13 blooms, subject to root and rock clearances. Visibility uses the actual generated instance count; Winter LOD retains one quarter of remaining grass and suppresses flowers and ferns. All placements remain deterministic and terrain-aligned.

The lighting and fog configuration did not need alteration: the active Spring Social Forest palette already supplies green terrain, bright sky colors, and warm daylight. No Personal Tree, memory-tree, relationship, terrain-geometry, or sharing behavior was changed. No browser preview was run, so the improved appearance has not been visually verified.

Modified for this correction:

- `src/components/SocialForest3D.tsx`
- `src/components/LivingForestEnvironment.tsx`
- `src/lib/livingForest.ts`
- `src/test/livingForest.test.ts`
- `FINAL_MVP_REPORT.md`

Verification for this correction:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 13 files, 97 tests |
| `npm run build` | Passed; existing Vite chunk-size warning remains |
| Browser verification | Not performed; automated browser sessions were prohibited |

## Final woodland colour coordination and visual polish

The Personal Tree and Social Forest now use a more restrained woodland palette: meadow ground `#729B4D`, fresh grass `#89B85C`, deep moss `#4D733C`, dry grass `#B5BC78`, forest foliage `#315E3D`, leaf green `#568A45`, golden foliage `#A7B95E`, decorative bark `#80583C`, daytime sky `#A4D4ED`, warm sunlight `#FFE1A0`, and distant mountains `#829D91`. Seasonal ground and foliage variations remain, while shared-forest flowers retain the exact seven-color palette.

The faceted cloud meshes have been replaced with lightweight, moving sprites using soft 256×128 procedural alpha textures. They remain distributed in clusters around the outer forest at high elevation, above the functional memory trees. Mountains now use lower, broader, irregular ridge silhouettes with muted blue-grey/green shading and atmospheric scene fog; they remain behind the ornamental woodland. Ornamental canopies have denser foliage, and the previously bare fantasy trees now have full natural-green crowns. Existing placement and protected friendship-tree exclusions are unchanged.

Day lighting is softer and warmer, and the local warm point lights around functional trees were reduced to avoid harsh pools. Personal Tree scale remains 2.0× and friendship-tree scale remains 1.85×. Existing scaled-bounds camera framing, owner labels, memory-tree bark/geometry/emotion colors, flower interactions, relationship categories, and camera controls were preserved. No database or Supabase schema was changed.

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 13 files, 106 tests |
| `npm run build` | Passed; Vite reports the existing large-chunk warning |
| Browser/Playwright verification | Not run as requested; no development server was started |

## Ground colour harmonization

The shared terrain renderer now uses the requested muted meadow palette in both Personal Tree and Social Forest: base grass `#6F9550`, secondary grass `#7EA85B`, shadow moss `#4F6F3D`, dry grass `#9EB57A`, and soil `#7B6A4A`. Procedural ground patches blend these tones smoothly with reduced color and surface-normal contrast, and texture repetition has been lowered to make the terrain less visibly tiled. Terrain vertex shading adds subtle broad sunlight variation, localized darkening around memory-tree zones, and a restrained neutral tint toward the distant edge for atmospheric blending. Seasonal ground colors remain available.

The scene layout, trees, flowers, labels, and other environment elements were not changed for this correction. The existing shared terrain path applies these changes consistently in both scenes.

Modified:

- `src/components/PersonalForestLandscape.tsx`
- `src/lib/livingForest.ts`
- `src/lib/treeGeometry.ts`
- `src/test/livingForest.test.ts`
- `src/test/treeGeometry.test.ts`
- `FINAL_MVP_REPORT.md`

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 13 files, 107 tests; an unchanged security test logged a jsdom `window.scrollTo` not implemented warning |
| `npm run build` | Passed; Vite reports the existing large-chunk warning |
| Browser verification | Not performed; no development server was started |

## Fresh forest colour and atmosphere refresh

Updated the shared daytime sky for Personal Tree and Social Forest to a three-stop blue gradient: `#8FD0FF` overhead, `#B8E3FF` through the middle, and `#EAF7FF` at the horizon. Day fog and fill lighting are brighter and cooler, while procedural cloud sprites remain soft white with subtle blue-grey shading.

Replaced the ground tones with fresh meadow greens: base `#79B85D`, secondary `#6EAA52`, shadow `#4D7D3A`, light meadow `#9ED67A`, and moss/depth `#5C8F44`. Decorative tree canopies, palm fronds, shrubs, and low plants now use healthy greens (`#8BCF5B`, `#5FAE46`, `#347A36`, `#B7E36B`). Both environment themes use the requested seven-colour flower palette. Flower patches, flowering clusters, ferns, and bushes were increased while retaining randomized placement and existing tree-root clearances.

The Personal Tree now renders the shared ground vegetation and high cloud layer around its scene, keeping an open central clearance for the memory tree. Social Forest protected zones, tree placement, owner labels, and camera interactions remain unchanged; no roads or signboards were added.

Modified:

- `src/components/PersonalForestLandscape.tsx`
- `src/components/LivingForestEnvironment.tsx`
- `src/lib/livingForest.ts`
- `src/lib/treeGeometry.ts`
- `src/test/livingForest.test.ts`
- `FINAL_MVP_REPORT.md`

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 13 files, 107 tests |
| `npm run build` | Passed; Vite reports the existing large-chunk warning |
| Browser visual check | Not completed; the shared browser page is at the sign-in screen |

## Ground grass and bush removal

Removed the ground-level grass clumps and bush meshes from the shared environment renderer used by both Personal Tree and Social Forest. The corresponding geometry creation and grass LOD work were also removed. Flowers, ferns, mushrooms, fallen leaves, rocks, and moss remain in the scene.

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 13 files, 107 tests; an unchanged security test logged a jsdom `window.scrollTo` not implemented warning |
| `npm run build` | Passed; Vite reports the existing large-chunk warning |
| `git diff --check` | Passed |

## Additional ground vegetation and flower removal

Removed all remaining ground-level vegetation from the shared Personal Tree and Social Forest renderer, including flowers, ferns, mushrooms, moss, and fallen leaves. Together with the previously removed grass and bushes, only rocks remain as ground decoration. Tree, terrain, and forest layouts are unchanged.

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 13 files, 107 tests |
| `npm run build` | Passed; Vite reports the existing large-chunk warning |
| `git diff --check` | Passed |

## Social Forest personal-tree golden glow

Strengthened the existing localized point light around the owner’s Personal Tree with a soft gold tint (`#FFD27A`). Daytime lighting is slightly brighter and reaches a modestly wider area; the night glow remains warm and restrained. No glow ring or other scene geometry was added.

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `git diff --check` | Passed |
| Tests and production build | Not rerun for this lighting-only change |
| Browser visual check | Not completed; the shared browser page is at the sign-in screen |

## Reference-based low-poly ground redesign

Replaced the shared textured plane with a deterministic indexed terrain mesh using a jittered grid and seeded triangle diagonals. Broad rolling height variation blends into flat clearings at the Personal Tree and central Social Forest area. The mesh uses matte flat shading and seeded vertex colours sampled from `#B4C65A`, `#94B84F`, `#7DAA47`, `#69963F`, `#51843C`, and `#416C35`; ground texture, normal, and roughness overlays were removed.

Both environments use the same terrain mesh generator and their existing shared height samplers for terrain vertices, tree and vegetation placement, rocks, and camera clearance. Ground vegetation and the existing seven-colour flower palette remain visible in natural clusters.

Focused regression coverage checks deterministic triangulation, terrain-vertex alignment to the height sampler, central clearing/elevation variation, and ground placement alignment.

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 13 files, 109 tests |
| `npm run build` | Passed; Vite reports the existing large-chunk warning |
| `git diff --check` | Passed |

## Ornamental tree structure and proportion correction

Ornamental trees now derive their target height from the Social Forest owner's actual rendered world-space bounds. Main woodland instances use measured template bounds, including branches and foliage, to normalize each tree to 60–70% of the Personal Tree. Evergreen, broadleaf, blossom, palm, and fantasy clusters use matching height targets with crown geometry accounted for. Palm height is calculated from its rendered frond geometry. Friendship Tree positions and the existing 1.85x scale remain unchanged; the Personal Tree's 2.0x scale, geometry, bark, memory leaves, emotion colors, labels, and golden light are preserved.

Crowns now have more overlapping foliage to conceal upper branches. The four instanced woodland templates add layered canopy fill, use 20% larger ornamental leaves, and retain distance LOD at 1,300/900/560 leaves per tree. Evergreen crowns have five overlapping tiers, broadleaf and blossom trees have nine crown clusters, and fantasy trees have eleven. Conifer trunks and branches are slimmer. All tree positions, protected friendship clearings, terrain, mountains, sky, lighting, and camera controls remain unchanged.

World-space measurement from a representative age-20 owner plan with no memories: the rendered Personal Tree bounds are 14.84 units high; the normalized Friendship Tree bounds are 11.81 units. Ornamentals target 8.90–10.39 units (60–70% of the measured Personal Tree), remaining below both functional-tree types. Runtime sizing uses each actual owner's bounds, so heights adapt to the current tree plan.

Modified for this correction:

- `src/components/PersonalForestLandscape.tsx`
- `src/components/SocialForest3D.tsx`
- `src/lib/treeGeometry.ts`
- `src/test/treeGeometry.test.ts`
- `FINAL_MVP_REPORT.md`

Verification:

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed |
| `npm test` | Passed: 13 files, 110 tests |
| `npm run build` | Passed; Vite reports the existing large-chunk warning |
| `git diff --check` | Passed |
| Browser/Playwright or development server | Not run, as requested |

## Final MVP readiness assessment — 10 December 2026

This section is the current readiness assessment and supersedes older verification counts and dependency-tree observations above. It describes the repository worktree inspected on this date; several source files and this report already had uncommitted edits. No application source, dependency manifest, database, or deployment target was changed for this assessment.

### Current implemented features

- **Authentication and profile:** Supabase email sign-up/sign-in, email confirmation, password reset/update, profile name and birthdate, local tree preferences, and sign-out.
- **Personal Tree and memory CRUD:** Owner-scoped create, edit, delete, timeline/list views, emotion filters, chronological year/season/month/event organization, and annual summaries.
- **Single Leaf and Vine Collection:** Single-media memories and multi-file photo/video collections; collection metadata, media carousel, and extra collection markers/vines are implemented.
- **Persistent media:** Private `memory-media` bucket, per-user/per-memory object paths, upload validation, expiring signed URLs, refresh/caching, and cleanup attempts when memory operations fail.
- **Social Forest and friendships:** Search, friend requests, accept/reject/remove, friend tagging, pending/approved/rejected shared-memory workflow, private per-user relationship categories/nicknames, shared-tree selection and optional placement of approved shares on the recipient’s Personal Tree.
- **Interactive 3D:** Personal Tree and Social Forest canvases, camera fit/reset/focus, rotate/pan/zoom, emotion filtering, season/lighting settings, loading/fallback states, and 2D timeline/legacy views.
- **Annual summaries and empty states:** Monthly counts, emotion counts, named life events, tie-aware active-month display, no-memory/no-friend messages, and media-unavailable placeholders.
- **Future concepts intentionally excluded:** Memory Seeds as a separate product feature, Legacy Trees, and AI Gardener are not implemented and are not required for this MVP assessment.

### Incomplete features and limitations

- The Vine Collection form has no collection item-count limit. `treeModel.ts` caps the tree representation at five media positions, while `MemoryLeaf.tsx` renders one photo-textured leaf and the modal carousel provides access to all stored files. Collections larger than five are accepted but are not represented one-photo-per-vine in the tree. Confirm whether this is acceptable for the submission or document the limit.
- Personal memory loading and Social Forest friendship/tag loading are not paginated. Every loaded memory contributes to tree planning; every accepted friend is planned as a tree. The 3D detail LOD limits ordinary photo-detail leaves, but collection memories are always detailed and model/branch planning remains proportional to the loaded records.
- Social Forest data is refreshed by app actions or the Refresh control; cross-account changes are not guaranteed to appear in real time.
- No live Supabase account, storage, policy, email, or deployment test was performed. Existing SQL verification files are read-only structure checks, not evidence that the target database has the expected schema or policies.
- Old browser `blob:` media URLs cannot be restored as persistent objects. Any such legacy rows must be checked and replaced by the owner; live database contents were not inspected.

### Confirmed bugs

1. **Friend removal does not revoke shared-memory authorization (release blocker).** The Friends UI deletes the friendship row, but does not delete or invalidate the parties’ memory tags. The Phase 2A memory read policy grants access to any approved tag, and the storage read policy likewise checks approved tag status without checking that the friendship still exists. Thus a former friend can retain access to previously approved memory metadata/media after unlinking. This is confirmed by the client and migration source; verify the intended product rule, then change the policy/cleanup design and test it before production.
2. **Collection representation is capped independently of accepted uploads.** The form accepts more than five files, but the tree model creates at most five positions and the detailed leaf component uses only the first image as the photo surface. The rest remain available through the memory modal. This is a confirmed behavior mismatch if each collection item is expected to appear on its own vine leaf.

### Security concerns

- **Production dependency audit failed.** `npm audit --omit=dev` reported **16 vulnerabilities: 1 critical, 12 high, 3 moderate**. The report includes critical Windows command-injection advisories for `cross-spawn`; high findings include React Router redirect/XSS advisories and Zod denial-of-service advisories. The committed `package-lock.json` resolves `cross-spawn` to `7.0.6` and `@remix-run/router` to `1.23.0`; the currently installed `node_modules` tree resolves newer versions for those packages, so the clean lockfile install and current local runtime differ. Zod remains `3.25.76` in both. Do not treat the successful local build as evidence that the lockfile is clean. Review patched, compatible dependency versions and regenerate/align the project’s lockfiles before release; do not use a forced breaking upgrade without a migration plan.
- **Friendship authorization gap:** see the release-blocking bug above. Approved memory and private media access is not conditioned on a currently accepted friendship, and no friendship-delete trigger cleans the memory tags.
- **Signed-link revocation is not immediate:** generated media URLs expire after five minutes. Removing an approval blocks subsequent authorized URL creation, but an already-issued bearer URL can remain usable until expiry.
- **Storage insert scope:** the policies restrict uploads to an authenticated user’s own first-level folder and the bucket restricts MIME types and file size. The reviewed SQL does not bind inserts to an existing owned memory row or impose a per-user aggregate quota; assess storage-abuse controls for a public multi-user deployment.
- **Positive static evidence:** the bucket is declared private; RLS is enabled and hardened for memories, tags, profiles and friendships; memory mutations are owner-scoped; pending invitations expose generic text through restricted RPCs; private relationship preferences have owner-only RLS; signed URLs are used rather than public object URLs. These are source-level findings, not live-database verification.
- `.env` is ignored and was present locally but was not read. No environment file or likely credential-named file is tracked; `.env.example` contains placeholders. The browser client uses only the public Supabase URL and publishable key. Never put a service-role key or database password in `VITE_*` variables. The example lists `VITE_SUPABASE_PROJECT_ID`, but the client reads only URL and publishable key; `supabase/config.toml` also contains a public project identifier. This is configuration/documentation drift, not a credential exposure.

### Automated verification results

Each requested command was run once from the repository root:

| Command | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed, exit 0 |
| `npm test` | Passed: 15 test files, 113 tests. One jsdom `window.scrollTo` not-implemented warning was logged by an otherwise passing security test. |
| `npm run build` | Passed, exit 0. `dist` generated. Vite warned that minified chunks exceed 500 kB: `MemoryLeaf` about 940 kB, main about 855 kB, and `YearSummaryView` about 392 kB (uncompressed). |
| `npm audit --omit=dev` | Failed, exit 1: 16 vulnerabilities (1 critical, 12 high, 3 moderate). No audit fix or dependency upgrade was run. |

Unit tests use mocked Supabase calls. They do not authenticate against Supabase, verify deployed RLS/storage behavior, send email, or exercise real two-account sharing.

### Manual verification required

1. Against the intended Supabase project, run the supplied read-only preflight and inspect schema, migration ledger, RLS policies, storage bucket settings, and object policies. Do not run destructive SQL or blindly replay historical migrations.
2. With two accounts, accept a friendship, share a memory, verify pending content is not disclosed, approve/reject, revoke, and remove the friendship. Specifically verify that the former friend cannot retrieve memory rows or obtain/read media after unlinking; the current static policies indicate they may retain access.
3. Verify private nicknames/categories are visible only to the account that configured them; verify owner-only edit/delete and explicit recipient placement/removal without changing the owner’s memory.
4. Verify sign-up confirmation, password reset and reset-password callback on the production hostname. Configure Supabase Site URL and Redirect URLs to include the deployed origin and callback path `/tree?reset-password=true` (and any deliberately supported preview origins).
5. Test photo/video upload, reload persistence, signed-link refresh and expiry, removal/cleanup, rejected file types/oversized files, and any legacy media. Exercise a Vine Collection above five files.
6. On supported desktop and phone-sized layouts, test camera controls/touch gestures, loading/error/empty states, tree fitting, timeline/summary and Social Forest with representative large memory/friend counts. No browser automation or dev server was run for this assessment.

### Deployment readiness

- The frontend production build succeeds as a static Vite SPA. `App.tsx` has a catch-all route; both `vercel.json` and `netlify.toml` rewrite paths to `index.html`. The preview route is development-only.
- Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the host at build time (the README also asks for the currently unused project-ID variable). Never configure a service-role key in the frontend.
- Supabase authentication Site URL/Redirect URL allowlisting is configured outside this repository and remains unverified.
- README documents manual application of four reviewed Phase 2A/2B/4.3/4.4 migrations and warns against resetting/pushing to a database with data. Those migrations assume an already reconciled schema; the Phase 2A migration explicitly halts if expected columns/helper functions are missing. The older tracked schema/friendship migrations use legacy column names and do not provide a clearly documented, clean-slate bootstrap sequence for a new Supabase project. Confirm the target database’s existing migration history and run only the reviewed, applicable SQL manually.
- Deployment is **not ready for an unconditional production release** until the friendship-removal access gap and dependency audit are addressed, the target database is verified, and authentication redirects plus two-account flows pass manually. The successful `dist` build establishes buildability only, not operational readiness.

### Remaining tasks by priority

| Priority | Remaining task |
| --- | --- |
| **Critical** | Fix and verify that removing/revoking a friendship ends memory-row and private-media access; update SQL authorization/cleanup and test with two real accounts before release. |
| **Critical** | Resolve the production lockfile audit, including the critical `cross-spawn` finding; keep npm/Bun lockfiles consistent and verify a clean lockfile install without forced breaking upgrades. |
| **High** | Verify the existing database schema, migration ledger, RLS and storage policies using read-only preflight; document/confirm a reproducible bootstrap path for any new project. Apply only reviewed migrations manually. |
| **High** | Configure and manually test production Supabase email confirmation/password reset redirect allowlists and required frontend environment variables. |
| **High** | Complete the two-account manual acceptance checklist for share approval/revocation, friendship authorization, media privacy, private preferences and owner-only CRUD. |
| **Medium** | Define the intended Vine Collection limit/visual contract; test and document the behavior for more than five files. |
| **Medium** | Profile large-memory/large-friend performance and review bundle splitting and repeated media refresh behavior on target devices. |
| **Low** | Align `.env.example`/README with the variables the client actually reads; decide whether to retain multiple package-manager lockfiles. |
| **Low** | Decide whether to suppress or mock the jsdom `window.scrollTo` warning in the existing test setup. |

### Recommended final submission checklist

- [ ] Resolve the critical/high production dependency findings and ensure a clean install uses the audited lockfile versions.
- [ ] Correct friendship-removal authorization and pass a two-account negative-access check for database rows and media.
- [ ] Confirm the intended Supabase project’s schema, applied migration history, private bucket and RLS policies without destructive changes.
- [ ] Set only public frontend Supabase configuration and allowlist the production authentication redirect URLs.
- [ ] Repeat the four required automated commands after the approved dependency/security changes; record their exact results.
- [ ] Manually test authentication, profile, CRUD, media persistence, collection behavior, friendship/sharing, annual summary, responsive layouts and 3D navigation.
- [ ] Publish the verified `dist` output through the configured SPA host and check production routes, email callbacks and empty/error states.
- [ ] Keep Memory Seeds, Legacy Trees and AI Gardener out of scope unless separately approved as future work.

## Final Phase 1 — Shared memory authorization correction

This addendum updates the 10 December 2026 readiness assessment. The user reports that the migration was manually applied and the SQL verification script completed successfully in Supabase. That execution has not been independently observed here, and live two-account browser behavior remains unverified. This status supersedes the earlier assessment’s statement that friendship removal remained unfixed in source; it does not supersede the outstanding dependency-audit or deployment findings.

### Root cause

Approved `memory_tags` were sufficient for memory-row reads and shared-media reads even after the friendship row was deleted. Personal memory placement authorization also accepted approved tags without checking current friendship. Friendship deletion cleaned private relationship preferences but did not invalidate memory tags or recipient placements.

### Changes made

- Added migration `supabase/migrations/20261210000001_friendship_share_authorization.sql`.
- Added transactional verification script `supabase/tests/friendship_share_authorization_verification.sql`.
- Updated `src/components/FriendsPanel.tsx`, `src/pages/Index.tsx`, and `src/components/SocialForestView.tsx` to refresh on friendship changes/focus, remove revoked shared memories and placements from application state, close a revoked shared-memory detail view, clear stale Social Forest data on load failure, and report errors.
- Added `src/test/friendshipRemoval.test.tsx` and migration/verification assertions in `src/test/security.test.tsx`.
- Inspected `memoryRepository.ts`, `memoryMedia.ts`, and `socialForest.ts`; no changes were needed there. Database/storage authorization remains the enforcement boundary rather than a frontend-only check.
- Historical migrations were not changed. The new migration uses the reconciled `friendships.user_id/friend_id/status`, `memory_tags.memory_id/user_id/status`, and `personal_memory_placements.user_id/memory_id` schema.

### New authorization behavior

- A recipient can read a shared memory, its private media, and its Personal Tree placement only with an approved tag and a currently accepted friendship. Existing memory ownership checks remain in place.
- The check is applied to memory rows, tag visibility/response, pending-invitation notifications, both shared-media SELECT policies, and personal placement authorization.
- Deleting a friendship in either stored direction deletes only the two participants’ memory tags and non-owner placements. It does not delete memories or storage objects. Pending invitations are invalidated with the tags.
- Migration-time cleanup removes stale tags and non-owner placements that have no current accepted friendship, including old shares predating a re-established friendship. A re-established friendship requires a new invitation and recipient approval.
- The Friends panel refreshes following local relationship changes and when refocused. The main memory list and Social Forest also revalidate on focus; failed authorization revalidation hides shared state rather than keeping stale shared memories visible.
- Newly requested signed media URLs are subject to the revised Storage RLS checks. A signed URL issued before revocation is a bearer URL and **may remain usable until its five-minute expiration**; this change cannot revoke an already-issued URL.

### Verification status

| Verification | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed, exit 0 |
| `npm test` | Passed on follow-up: 16 test files, 118/118 tests. The initial Phase 1 run timed out in one `livingForest.test.ts` case; see the timeout follow-up below. |
| `npm run build` | Passed, exit 0. Vite emitted the existing >500 kB chunk warning. |
| `git diff --check` | Passed, exit 0. Git warned that the working copy of `src/test/security.test.tsx` uses LF and may be converted to CRLF. |
| `supabase/tests/friendship_share_authorization_verification.sql` | User-reported successful execution after manual migration; not independently verified. It runs synthetic data in a transaction and rolls it back. |
| Live Supabase authorization / Storage signing / two-account test | User reports the migration was applied and SQL script passed. Actual two-account browser verification remains pending; no live database was modified by this task. |

The SQL script covers owner access, approved sharing, pending/rejected denial, private-media denial, owner- and recipient-initiated friendship removal, reverse-stored friendship rows, pending-invitation and placement invalidation, re-friendship requiring new consent, and preservation of unrelated friendships/shares. Storage object SELECT tests verify policy-level access, not an actual HTTP signed-URL request. Vitest tests use mocked Supabase responses and source assertions; they are not live RLS evidence.

### Manual migration and two-account verification

1. Confirm the target database is the intended project and inspect its existing schema, migration history, RLS policies, private `memory-media` bucket and storage policies. Do not replay historical migrations or reset the database.
2. The user reports having applied `supabase/migrations/20261210000001_friendship_share_authorization.sql` and run the SQL verification successfully. Confirm the migration history and script result in the intended project rather than reapplying the migration. The cleanup deletes only stale sharing tags and non-owner placements, never memories or stored media.
3. Complete the real two-account checks below; the SQL script does not invoke the Storage signing API.
4. With two real test accounts, accept a friendship. Have the owner share a memory. Verify the recipient cannot see its content, open media, or place it on their tree while the invitation is pending; reject another invitation and verify it remains inaccessible.
5. Approve a fresh invitation and verify memory, media, and an explicitly placed Personal Tree copy are visible. Remove the friendship from the owner account, refresh/refocus both clients, and verify all shared items disappear. Attempt to create a new signed URL as the former recipient; it must be denied. A URL issued before removal may work only until its existing five-minute expiry.
6. Re-establish the friendship. Verify the old share remains inaccessible. Send a new invitation, approve it from the recipient account, then verify access returns. Repeat removal from the other account and confirm the same revocation. Check that the owner still has their original memories/media and a separate unrelated friendship/share remains available.

Do not report live Supabase authorization as verified until the migration is applied and these actual two-account checks pass.

### Remaining tasks by priority

| Priority | Remaining task |
| --- | --- |
| **High** | Independently confirm the reported migration and SQL verification result, then pass the real two-account revocation/re-friend checks before production. |
| **High** | Resolve the remaining React Router and Zod dependency advisories; see Final Phase 2 below. |
| **High** | Verify production authentication redirect allowlists, environment variables, existing database schema/migration history, and private storage configuration. |
| **High** | Confirm that the five-minute maximum window for already-issued signed URLs is acceptable for the privacy requirement. |
| **Medium** | Complete large-memory/friend performance, collection-above-five, responsive-layout, and device-specific manual checks from the readiness assessment. |
| **Low** | Align `.env.example`/README variable documentation and review existing bundle-size/test-warning cleanup separately. |

### Updated submission checklist

- [x] User-reported: apply the reviewed migration manually and run the dedicated transactional SQL verification; independently confirm the result in Supabase.
- [ ] Pass the documented real two-account verification steps.
- [ ] Pass the documented two-account checks for initial consent, pending/rejected denial, removal by either participant, signed-media denial, fresh consent after re-friendship, owner-media preservation, and unrelated shares.
- [ ] Accept and document the limitation that already-issued signed URLs may remain usable for up to five minutes.
- [ ] Resolve the remaining dependency advisories and complete the remaining authentication, responsive, performance, and deployment checks in the original checklist.

## Automated test timeout follow-up — 10 December 2026

The initial full-suite run had one timeout: `creates deterministic placements across the landscape and scales density by quality` exceeded Vitest's 5-second limit while the full suite was running. The placement loops in `createLivingForestPlan` are finite: direct placement attempts are capped at eight times the target count, and patch placement loops are bounded by their target patch counts. There is no infinite loop. The test creates five separate plans (including a repeated plan for determinism and Low/High/wider-radius variants), with a 17,000-grass target at default Medium quality and an area-scaled larger target for the wider plan. This is meaningful work, but not unexpected synthetic data for the tested density/quality behavior.

The targeted test passed before any change in about 1.3 seconds. Review found that `isRootClear` still performed spatial-cell map lookups for every candidate even when there were no root exclusion zones. Added an early return for that empty-zone case in `src/lib/livingForest.ts`; it returns the same `true` result as the prior empty-map scan and does not consume random values or alter placement output. This avoids unnecessary per-placement work without changing the forest appearance or relaxing the assertion/timeout.

After the change, the targeted test passed (1 test; about 1.6 seconds). The single full-suite follow-up passed: **16 files, 118 tests**. The target placement test took about 3.4 seconds in that run, within its existing 5-second limit. The earlier timeout is therefore most consistent with temporary concurrent test-run resource contention; it was not reproducible when targeted or in the full-suite follow-up. No timeout was increased.

## Final Phase 2 — Dependency security and lockfile correction

This section records the Phase 2 checkpoint. Its Zod finding and audit counts are superseded by the later Fast-Track Final MVP status below.

This dependency-only phase preserved the application code and Supabase database. The committed npm lockfile had older resolved versions than the installed `node_modules` (for example, `cross-spawn` 7.0.6 vs installed 7.1.2, React Router 6.30.1 vs 6.30.6, and `@remix-run/router` 1.23.0 vs 1.23.4). A normal clean install from the old lockfile would therefore have restored the vulnerable versions.

### Findings and exact remaining advisories

The previous production audit baseline was **16 findings: 1 critical, 12 high, 3 moderate**. After compatible targeted updates, the final `npm audit --omit=dev` result is **3 package findings: 0 critical, 2 high, 1 moderate**. The remaining findings are:

| Package / dependency status | Severity | Advisory | Current → audit fix | Assessment |
| --- | --- | --- | --- | --- |
| `react-router` (indirect through direct `react-router-dom`) | Moderate | GHSA-wrjc-x8rr-h8h6 | `react-router-dom` 6.30.6 → 7.18.7 | React Router 7 is a major upgrade; not applied automatically. |
| `react-router` (indirect) | Moderate | GHSA-337j-9hxr-rhxg | `react-router-dom` 6.30.6 → 7.18.7 | SSR hydration advisory; this application is a Vite SPA, but dependency exposure remains. |
| `react-router` (indirect) | Moderate | GHSA-7m2v-44vx-v55w | `react-router-dom` 6.30.6 → 7.18.7 | Router 7 is required by npm's current fix. |
| `react-router` (indirect) | High | GHSA-x8j4-g9rr-8j87 | `react-router-dom` 6.30.6 → 7.18.7 | ReDoS in route matching; Router 7 is a breaking upgrade. |
| `zod` (direct dependency) | High | GHSA-mrhx-c7xc-m3w5 | 3.25.76 → 4.6.7 | The fix crosses the Zod 3→4 major boundary; schemas and integrations require compatibility review. |

The audit reports the React Router and Zod advisories as the two high-severity package findings; `react-router-dom` is the moderate-severity package finding depending on vulnerable `react-router`. No compatible React Router 6 or Zod 3 fix was offered by the current audit. Do not treat the remaining high/moderate findings as resolved. Before a major upgrade, review the React Router v7 migration changes and test navigation/redirect behavior; for Zod, review schema APIs and dependent validation integrations. The full audit output recommends `react-router-dom@7.18.7` and `zod@4.6.7`, but those breaking upgrades were deliberately deferred.

### Corrected dependency versions

| Dependency | Previous lock version | Final lock version | Source / reason |
| --- | --- | --- | --- |
| `react-router-dom` (direct) | 6.30.1 | 6.30.6 | Compatible v6 patch; router advisories still require v7. |
| `react-router` (transitive) | 6.30.1 | 6.30.6 | Follows the direct Router DOM v6 patch. |
| `@remix-run/router` (transitive) | 1.23.0 | 1.23.4 | Router's compatible patched dependency. |
| `cross-spawn` | 7.0.6 | 7.1.2 | Compatible fix for critical GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, and GHSA-w3gc-668g-rf8f. |
| `fflate` | 0.6.10 | 0.6.11 | Compatible transitive security update. |
| `sucrase` | 3.35.0 | 3.35.1 | Compatible patch; replaces the vulnerable `glob` dependency with `tinyglobby`. |
| `lodash` | 4.17.21 | 4.18.1 | Compatible transitive security update. |
| `nanoid` | 3.3.11 | 3.3.20 | Compatible transitive security update. |
| `postcss` | 8.5.6 | 8.5.34 | Compatible security update; the manifest range is now `^8.5.23`. |
| `postcss-selector-parser` | 6.1.2 | 6.1.6 | Compatible transitive security update. |
| `source-map-js` | 1.2.1 | 1.3.0 | Compatible transitive security update. |
| `ws` | 8.19.0 | 8.23.2 | Compatible transitive security update. |
| `yaml` | 2.6.0 | 2.9.1 | Compatible transitive security update. |

The transitive updates are pinned with npm overrides in `package.json`; the Router DOM direct range was advanced only within v6. The vulnerable `glob` 10.4.5 / 10.5.0 chain was removed by the `sucrase` 3.35.1 patch rather than retained with a vulnerable override. Zod remains at 3.25.76 pending a deliberate major migration.

### Files, lockfiles, and clean installation

- Modified dependency manifests: `package.json` and `package-lock.json`.
- No application source or Supabase migration/policy was changed in this phase.
- The tracked `bun.lock` and `bun.lockb` were inspected and left untouched. The README documents npm installation and npm is the selected package manager; the Bun CLI was unavailable, so those alternative locks were not regenerated. Use `npm ci`; installations via Bun remain unverified and may resolve older versions until those locks are reconciled.
- `npm ci --no-audit` succeeded in a clean isolated copy of the current workspace and installed 534 packages. The original workspace install attempt was blocked because its pre-existing `npm run dev` process held the Rollup native binary open; that server was not started or stopped by this task. The isolated clean install reproduced the versions in the corrected npm lockfile.
- No `.env` file was modified. No database operation, forced upgrade, commit, push, or deployment was performed.

### Final automated verification

The checks below ran once against the clean isolated copy with the corrected lockfile. The audit was also inspected in JSON form to disambiguate its package and advisory counts.

| Command | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed, exit 0. |
| `npm test` | Passed: **16 test files, 118/118 tests**. |
| `npm run build` | Passed, exit 0. Existing warnings remain: stale `caniuse-lite` data and chunks larger than 500 kB. |
| `npm audit --omit=dev` | Exit 1: **3 findings (1 moderate, 2 high; 0 critical)**. The unresolved advisories are listed above. |
| `git diff --check` | Passed, exit 0. Git warned that `src/test/security.test.tsx` uses LF and may be converted to CRLF. |

During an earlier diagnostic pass, TypeScript, build, and audit were run concurrently; one full-suite test timed out at its existing 15-second limit. The isolated test then passed in 8.8 seconds, and the final full suite passed when run sequentially after clean installation. No timeout or source code was changed.

### Supabase and final submission checks

Per the user, the Phase 1 migration was successfully applied in Supabase and its SQL verification script completed successfully. This is user-reported, not independently verified in this environment. No live Supabase authorization claim is made until the previously documented two-account browser checks pass. Confirm the migration is present rather than replaying it, then test removal from either account, revocation of existing shared memories/media/placements, fresh consent after re-friending, and preservation of the owner's data and unrelated shares.

| Priority | Remaining task |
| --- | --- |
| **Critical** | None identified by the final production-only npm audit. |
| **High** | Plan and validate React Router DOM 7.18.7 migration to clear the remaining React Router advisories; separately plan and validate Zod 4.6.7 migration. Do not use forced upgrades without application compatibility work. |
| **Medium** | Confirm the reported Supabase migration and SQL result, then complete live two-account browser verification. Decide whether the tracked Bun lockfiles need future regeneration before allowing Bun-based installs. |
| **Low** | Address existing build warnings (large chunks and stale Browserslist data) separately; these were not dependency-security blockers in the production-only audit. |

At this Phase 2 checkpoint, the project was not fully dependency-security clean: React Router and Zod findings remained open. See the later fast-track status for the current audit and Zod removal.

## Fast-Track Final MVP status — 10 December 2026

### Implemented features

The existing MVP remains in place: authentication and profiles; Personal Tree with single-memory and Vine Collection leaves; persistent photo/video media and gallery; memory creation, editing and deletion; emotional and chronological organization; interactive 3D tree navigation; Social Forest and friendship management; relationship preferences; consent-based shared-memory approval; annual summaries; and environment controls. No future concepts were implemented.

### Final automated verification

The TypeScript, test, and build commands ran sequentially against a clean isolated npm installation. The existing Vite process held a Rollup binary open in the original `node_modules`; process ID **12560** was identified and left running. No unrelated process was stopped. The latest production audit is the previous Phase 2 result; no dependency changes were made in this correction.

| Command | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.app.json` | Passed. |
| `npm test` | Passed: **16 files, 124/124 tests**. |
| `npm run build` | Passed. Existing warnings: stale `caniuse-lite` data and chunks larger than 500 kB. |
| `npm audit --omit=dev` | **2 findings: 1 moderate, 1 high; 0 critical.** React Router remains vulnerable as detailed below. |
| `git diff --check` | Run last in the original worktree after this report update. |

### Dependency status and applicability

Zod had no imports or other application usage. The unused direct `zod` dependency was removed from `package.json` and `package-lock.json`; the final production audit no longer reports Zod.

React Router remains at `react-router-dom` 6.30.6 / `react-router` 6.30.6. npm offers 7.18.7, a breaking major upgrade; no safe v6 patch was offered. The application uses a client-side Vite `BrowserRouter`, static routes, and fixed internal `Link` destinations. Its email-confirmation redirect uses the current origin and password recovery uses a fixed `/tree` path; no SSR hydration, user-supplied React Router redirect target, `useNavigate`, or OAuth callback flow was found. This limits the apparent applicability of the SSR and open-redirect advisories to current call sites, but does not clear them. Route matching still processes the browser URL, so the ReDoS advisory remains a potential availability concern for crafted paths. Do not claim the React Router finding is resolved; schedule a tested Router 7 migration before public deployment.

Remaining advisory IDs: GHSA-wrjc-x8rr-h8h6, GHSA-337j-9hxr-rhxg, GHSA-7m2v-44vx-v55w, and GHSA-x8j4-g9rr-8j87. The first three are reported moderate and the last high. The previous cross-spawn critical finding is no longer present in the production audit.

### Vine Collection renderer verification

The approved design intentionally displays at most five photographic leaves per Vine Collection, using the first five available images. This is a representation choice, not a bug or incomplete feature. The fast-track extension beyond five was removed and the original five-leaf vine arrangement restored; no tree geometry, colors, camera, environment, placement, or Social Forest features were changed. Upload/storage behavior remains unchanged and is not capped. `MemoryLeaf` maps the primary leaf to the first media path and companions to the next paths; `MemoryModal` retains the full `imageUrls` list for gallery navigation. Automated tests cover displayed counts for 3, 5, 12, 45, and 71 photos and gallery access through the 71st photo. Browser rendering was not run.

### Release preparation and deployment

- `.env` is ignored and not tracked; tracked files were scanned for private-key and credential assignment patterns without finding a match. `.env.example` contains placeholders only.
- README documents the public `VITE_SUPABASE_PROJECT_ID`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY` variables, npm clean installation, Vercel SPA rewriting, Supabase Site URL/redirect allowlist requirements, and all eight migrations in timestamp order.
- The project owner reports the friendship authorization migration was applied and its SQL verification passed. Confirm the migration history in the target project; do not reapply it. Live two-account verification is still pending.
- `bun.lock` and `bun.lockb` are outdated; **do not use them for deployment**. Use `npm ci` with `package-lock.json`.
- For Vercel: configure the three public `VITE_SUPABASE_*` variables in the Production environment, set the Supabase Site URL and allowed production redirect URLs (plus localhost only for development), run `npm ci` and `npm run build`, and publish `dist`. Never configure a service-role key in the browser app.

### Essential manual checks, limitations, and readiness

Before a submission demo, use two test accounts to verify sign-up/confirmation and password reset redirects, accepted friendship sharing, approval, removal from either account, revoked media/placements, and fresh consent after re-friending. Confirm the owner's media and unrelated shares remain available. Previously issued signed media URLs may remain usable until their five-minute expiry. Also check the production Supabase environment, responsive layouts, and photo-heavy collections on the demonstration device.

The project is **ready for a controlled academic demonstration** after the short manual auth/two-account smoke test, with that test clearly distinguished from automated evidence. It is **not ready for public production deployment** while the React Router audit finding and live authorization verification remain open. Other known limitations are the large production chunks and outdated Browserslist data. Memory Seeds, Legacy Trees, and AI Gardener remain future development concepts and are not part of this MVP.
