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
