# CrazyGames Technical Audit Report

Audit date: 2026-12-19

## Scope and method

This is an initial read-only audit followed by a production build and production-preview browser smoke test. No repository fixes were implemented by this audit phase.

The project was inspected locally, including `package.json`, Vite configuration, React entry flow, Three.js renderer setup, game loop, maps, audio, asset loading, SDK references, Git status, production output, and browser console/network behavior.

The CrazyGames HTML5 SDK documentation was checked at official CrazyGames documentation URLs. The CrazyGames Developer Portal QA tool was not available locally and was not run.

## Project architecture summary

- Framework: React 19 + Vite 7.
- Rendering: Three.js 0.187.
- Entry: [src/main.tsx](/C:/Users/dhananjay%20mishra/Downloads/threejs-tactical-action-game/src/main.tsx), [src/App.tsx](/C:/Users/dhananjay%20mishra/Downloads/threejs-tactical-action-game/src/App.tsx).
- Game engine: [src/game/Game.ts](/C:/Users/dhananjay%20mishra/Downloads/threejs-tactical-action-game/src/game/Game.ts).
- Maps: [src/game/maps.ts](/C:/Users/dhananjay%20mishra/Downloads/threejs-tactical-action-game/src/game/maps.ts).
- Character/AI: [src/game/agent.ts](/C:/Users/dhananjay%20mishra/Downloads/threejs-tactical-action-game/src/game/agent.ts).
- UI: [src/ui/Screens.tsx](/C:/Users/dhananjay%20mishra/Downloads/threejs-tactical-action-game/src/ui/Screens.tsx), [src/ui/Hud.tsx](/C:/Users/dhananjay%20mishra/Downloads/threejs-tactical-action-game/src/ui/Hud.tsx).
- Audio: [src/game/audio.ts](/C:/Users/dhananjay%20mishra/Downloads/threejs-tactical-action-game/src/game/audio.ts).
- Weapon: [src/game/viewmodel.ts](/C:/Users/dhananjay%20mishra/Downloads/threejs-tactical-action-game/src/game/viewmodel.ts), [src/game/weaponAssets.ts](/C:/Users/dhananjay%20mishra/Downloads/threejs-tactical-action-game/src/game/weaponAssets.ts).
- Save/progression: browser local storage through [src/game/progression.ts](/C:/Users/dhananjay%20mishra/Downloads/threejs-tactical-action-game/src/game/progression.ts).
- Multiplayer: No multiplayer/network architecture was identified in the audited sources; bots and local match state are used.
- Build: Vite single-file plugin. Public assets are copied separately and not embedded by the single-file plugin.

Critical files identified:

- `src/App.tsx`
- `src/game/Game.ts`
- `src/game/maps.ts`
- `src/game/agent.ts`
- `src/game/viewmodel.ts`
- `src/game/weaponAssets.ts`
- `src/game/audio.ts`
- `src/ui/Screens.tsx`
- `src/ui/Hud.tsx`

## Download and deployment measurements

Production build command executed: `npm run build`

Production build result:

- Build: PASS
- Initial audited deployment file count: 20
- Initial audited deployment total: 132,930,060 bytes (126.77 MB)
- Deployment after approved Graveyard-only cleanup: 18 files, 64,733,649 bytes (61.73 MB)
- Deployment after approved verified character/vehicle cleanup: 13 files, 18,161,409 bytes (17.32 MB)
- Fresh Phase 2 production build: 13 files, 18,161,567 bytes (17.32 MB / 17.32 MiB)
- The 13-file count is the corrected final filesystem count.

Largest deployment files:

| Asset | Size |
|---|---:|
| m16_a2_assault_rifle_-_animated.glb | 7.78 MB |
| station-antiques-locomotive-cars.glb | 4.69 MB |
| bgm.mp3 | 3.43 MB |
| index.html | 1.02 MB |

Initial-loading estimate:

- Bundled `dist/index.html`: 1.02 MB.
- M16 GLB preloaded by the menu: 7.78 MB.
- Map thumbnail SVGs are small.
- Production preview smoke test reached the main menu and enabled deploy after weapon loading.

The exact browser transfer total was not captured via a packet/network-log test. Based on observed startup requests and assets, estimated initial payload is approximately 9 MB, but this is a PARTIAL result rather than a measured network waterfall.

CrazyGames size checklist:

| Requirement | Status | Evidence |
|---|---|---|
| Initial download <=50 MB | PARTIAL | Estimated startup payload is below 50 MB; exact network transfer was not captured. |
| Mobile initial <=20 MB | PARTIAL | Estimated startup payload is below 20 MB; exact network transfer and mobile test were not captured. |
| Total <=250 MB | PASS | 17.32 MB after approved cleanup. |
| File count <=1,500 | PASS | 13 final dist files. |
| Without SDK total <=50 MB | PASS | 17.32 MB deployment after approved verified cleanup, with no SDK integration identified. |

## Critical download findings

P0:

- Graveyard-only assets and supporting code identified by the audit have been removed with approval. Rebuild deployment fell from 126.77 MB to 61.73 MB.
- Final deployment is 17.32 MB, below the stated no-SDK 50 MB target.
- Initial audit found unreferenced 31.42 MB Ukrainian soldier and other character GLBs; verified cleanup removed them.
- The initial audit found graveyard SVG/model assets still deployable; approved cleanup removed them.

P1:

- The M16 7.78 MB GLB is preloaded on the menu, making it part of the initial experience. It is required for gameplay, but should be validated against the mobile 20 MB target and possibly compressed.
- `bgm.mp3` is 3.43 MB and loaded on game start.
- Maps, environment assets, and characters are copied wholesale by Vite's public directory. Deferred assets need explicit packaging policy.
- `vite-plugin-singlefile` reduces JS chunks but public assets are still separate. This is appropriate for assets but can obscure initial download.

## SDK and current official documentation

No CrazyGames SDK script or SDK API usage was found in the repository.

Official HTML5 SDK documentation currently specifies:

- Load `https://sdk.crazygames.com/crazygames-sdk-v3.js`.
- Await `window.CrazyGames.SDK.init()` before SDK use.
- Respect `muteAudio`.
- Use `game.gameplayStart()` / `game.gameplayStop()` for playable/resume/pause boundaries.
- Use `game.loadingStart()` / `game.loadingStop()` for HTML5 loading.

SDK status:

- Basic Launch: SDK not required by documentation, but no SDK integration is present. It may be eligible for Basic Implementation subject to QA.
- Full Launch: NOT READY. Official SDK integration, initialization, game events, settings mute handling, and monetization/account requirements where applicable are not implemented.

No SDK methods should be assumed beyond the official pages checked. Ads/accounts were not integrated or required for Basic Launch.

## Rendering and performance audit

Renderer:

- Antialiasing enabled.
- PCF shadows enabled.
- ACES tone mapping.
- sRGB output.
- Camera 70 degrees, near 0.08, far 500.
- Pixel ratio is adaptive for touch versus desktop.

Status:

- PASS for modern Three.js color space/tone mapping setup.
- PARTIAL for adaptive quality: existing resolution behavior is present, but no explicit LOW/MEDIUM/HIGH user/automatic quality policy was audited.
- NOT TESTED for 60 FPS and 4 GB Chromebook performance.
- NOT TESTED for GPU draw calls, texture memory, and frame pacing.

Potential P1/P2 areas:

- Verify map/model draw calls and shadow-casting meshes.
- Verify whether every map environment is procedural or includes heavy hidden geometry.
- Audit repeated material/geometry creation and disposal.
- Confirm no continuous allocations in hot loops/raycasting.
- Check object pooling for tracers/puffs and enemy lifecycle.
- Verify context-loss handling.
- Avoid changing quality unexpectedly; any automatic adjustment should use sustained thresholds and hysteresis.

## Browser and hosting checks

Production preview smoke test:

- Main menu rendered.
- 5 maps shown.
- Weapon loading completed and Deploy enabled.
- No console errors captured.
- No failed requests captured.
- No broken asset requests captured.
- The test was performed on the local Chromium/Playwright browser tool, not Chrome/Edge separately.

Statuses:

- Relative asset paths: PARTIAL/PASS. Gameplay assets use root-relative `/assets/...`, which deploys correctly at domain root but should be tested from a nested URL. This build should not be assumed nested-path safe.
- Absolute local paths: PASS in audited source search. External URLs found are normal attribution links.
- CORS/missing assets: no observed smoke-test failures.
- Chrome/Edge: NOT TESTED.
- Low-end/WebGL/Chromebook: NOT TESTED.
- Context loss: NOT TESTED.
- Nested URL: NOT TESTED.

## Gameplay QA

Tests actually executed:

- Production build.
- Production-preview menu load.
- Production-preview weapon loading completion.
- Browser console error check.
- Browser failed-request check.
- 5-map menu count/visual presence.

Tests not executed:

- Starting match.
- Pause/resume.
- Restart/game over.
- Movement/camera.
- Fire/reload/hit detection.
- Map transitions.
- Pointer lock.
- Touch.
- Mobile layouts.

Accordingly, gameplay, performance, and mobile statuses are NOT TESTED unless specifically evidenced above.

## Responsive/mobile audit

The project contains touch controls and requests landscape fullscreen. Desktop and touch layouts exist.

Status:

- Touch controls implemented: PARTIAL.
- Mobile usability: NOT TESTED.
- Smaller-screen overlap: NOT TESTED.
- Landscape behavior: NOT TESTED.
- Mobile homepage size: PARTIAL (estimated).
- Custom fullscreen button: a custom in-game fullscreen/mobile fullscreen request was found. CrazyGames-supported fullscreen integration should be considered for Full Launch; Basic Launch may not require custom fullscreen removal but this should be reviewed.

## Security, content, and hosting

- No external advertising API identified.
- No monetization integrated.
- No SDK account integration identified.
- External links are attribution/license links.
- Copyright/licensing audit requires manual asset provenance review.
- No secret/credential patterns were identified in the audited source.
- Full license and 13+/PEGI 12 content suitability: NOT TESTED.

## Bugs and risks

P0:

1. SDK status and official portal QA are unresolved.
2. Exact initial/mobile transfer and no-SDK deployment verification should be completed from a clean hosted build.

P1:

4. Initial download exact transfer not measured.
5. Nested URL deployment not verified.
6. Character and vehicle use verification should be repeated after future asset additions.
7. No Playwright test dependency or test suite present.
8. No browser cross-compatibility, low-end, mobile, or WebGL stress test evidence.
9. Removed verified-unreferenced 31.42 MB Ukrainian soldier and 9.88 MB vehicle assets.
10. Future asset additions require use/license verification.

P2:

11. Loading progress should be accurate and measured against actual bytes.
12. Loading errors should remain graceful.
13. Quality setting controls/policy should be explicit and stable.
14. Add context-loss handling.

## Prioritized implementation queue

P0 — Submission blockers:

- Graveyard-only public assets and supporting dead code: implemented with approval.
- Verified unreferenced high-volume character/vehicle assets: implemented.
- Decide SDK/launch mode and, for Full Launch, integrate official SDK; for Basic Launch, ensure no SDK monetization/ads.
- Reduce standalone total deployment below 50 MB or document authorized CrazyGames hosting/SDK packaging arrangement. If CrazyGames SDK is not counted by this build, standalone package remains FAIL.

P1 — Major:

- Measure actual initial browser bytes/network waterfall.
- Test nested URL/base path.
- Add automated startup/menu/match tests.
- Audit map and character asset usage and optimize GLBs.
- Test WebGL/low-end/mobile.

P2:

- Explicit adaptive quality and stable frame-rate policy.
- Draw-call/memory profiling.
- Loading progress accuracy.

P3:

- Optional format/texture compression and Draco/Meshopt.
- Additional automated gameplay tests.

## Tests executed

| Test | Result |
|---|---|
| Production build | PASS |
| Production preview menu load | PASS |
| Weapon preload/load completion | PASS |
| Console error smoke test | PASS, no errors in captured run |
| Failed-request smoke test | PASS, no failed requests in captured run |
| 5-map menu count | PASS |
| CrazyGames portal QA | NOT TESTED |
| Playwright test suite | NOT TESTED — Playwright not installed |

## Basic/Full Launch readiness

Basic Launch:

- Status: NOT READY FOR SUBMISSION / PARTIAL
- No SDK is required for Basic Launch. Standalone deployment is 17.32 MB, below the stated no-SDK <=50 MB requirement. Initial <=50 MB and mobile <=20 MB need exact network evidence.
- Menu and weapon loading smoke test passed.

Full Launch:

- NOT READY FOR SUBMISSION
- Official SDK absent.
- SDK initialization, gameplay events, audio mute settings, ads/accounts where applicable, and portal QA not implemented/verified.

## Fixes implemented

- Approved Graveyard-only cleanup implemented.
- Removed the packaged `graveyard-tactical-arena.glb` and `graveyard.svg`.
- Removed the Graveyard collision JSON and generation script.
- Removed dead Graveyard preload/build code and Meshopt-only Graveyard loader usage.
- Production build remains PASS.
- Deployment dropped from 126.77 MB / 20 files to 61.73 MB / 18 files.
- Verified unreferenced character and empty vehicle source/asset files removed; deployment dropped to 17.32 MB / 13 files.
- M16A2/arms and remaining referenced assets preserved.
- Preserved M16A2, arm/weapon assets, and remaining map/character assets.

## Final verdict

NOT READY FOR SUBMISSION

The build is now below the stated 250 MB, 50 MB no-SDK, and 20 MB initial-download targets based on deployment/estimated startup payload, subject to exact browser network measurement and SDK/portal QA. SDK/portal QA and gameplay/browser verification remain unresolved.

## Remaining verification

- Exact initial/mobile download via browser network waterfall.
- Nested URL test.
- Chrome and Edge.
- 4 GB RAM/low-end WebGL.
- Mobile/touch.
- Match start/pause/resume/restart/game over.
- Pointer lock/focus.
- Asset licensing and 13+/PEGI 12 suitability.
- CrazyGames Developer Portal QA.

## Phase 2 — Final QA findings

## Map preview restoration verification

- Root cause: the five remaining preview SVG files were not deleted and match Git history; they were present in `public/assets/maps/` throughout the cleanup.
- The observed disappearance is explained by root-relative `/assets/...` requests being used before deployment-base-aware URLs were introduced. A nested deployment resolves `/assets/...` from the host root, not `/game/assets/...`, producing 404s and apparently missing previews. Older browser sessions can also retain console/network errors from before the fix.
- Missing filenames reported during nested test:
  - `construction.svg`
  - `warehouse.svg`
  - `apartments.svg`
  - `hospital.svg`
  - `platform1.svg`
- Git recovery: no thumbnail restoration was required; `git diff f4e2566 -- public/assets/maps` showed only `platform1.svg` is newly tracked relative to that earlier commit, and the remaining/current preview files match the referenced originals.
- Current nested production test: all five requests returned HTTP 200 and all `<img>` elements reported `complete=true`, `naturalWidth>0`.
- Desktop screenshot: all five previews visually present and correctly associated with their map cards.
- Mobile/nested viewport: all five thumbnails loaded and cards remained in bounds; no broken image icon was observed.
- Aspect ratio: source SVG intrinsic ratio is 3:1, while card image boxes are approximately 2.39:1 on desktop and 1.75:1 in the tested narrow layout. The existing `object-cover` presentation crops the source horizontally/vertically rather than stretching; this can be considered unwanted cropping if strict identity-safe previews are required.
- No original preview was unrecoverable. No Graveyard or unrelated replacement asset was restored.
- No thumbnail files or paths required replacement. The required repair was deployment-base-aware URLs and Vite `base: './'`, already applied.

### Final build verification

- Fresh production build: PASS.
- Exact `dist` file count: 13.
- Exact final `dist` size: 18,161,567 bytes.
- Decimal MB: 17.32 MB.
- MiB: 17.32 MiB (this build reports the same rounded value).
- No-SDK total <=50 MB: PASS.
- CrazyGames 250 MB total: PASS.

Files included:

| File | Bytes |
|---|---:|
| `index.html` | 1,066,870 |
| `assets/models/m16_a2_assault_rifle_-_animated.glb` | 8,156,940 |
| `assets/models/station-antiques-locomotive-cars.glb` | 4,918,732 |
| `assets/audio/bgm.mp3` | 3,595,284 |
| `assets/audio/fire.mp3` | 241,580 |
| `assets/audio/explosion.mp3` | 90,279 |
| `assets/audio/reload.mp3` | 48,384 |
| `assets/audio/hurt.mp3` | 28,416 |
| `assets/maps/platform1.svg` | 3,641 |
| `assets/maps/apartments.svg` | 3,089 |
| `assets/maps/hospital.svg` | 2,889 |
| `assets/maps/construction.svg` | 2,830 |
| `assets/maps/warehouse.svg` | 2,637 |

### Network and initial download

The production preview network run observed:

- `index.html` / single-file bundle: 1,066,870 bytes.
- M16 GLB: 8,156,940 bytes.
- GLB-created blob responses during menu/weapon loading: approximately 5.44 MB across six responses.
- Initial map thumbnails: approximately 14.3 KB.
- Main menu became usable after the M16 preload completed.
- Audio was not observed in the captured initial-menu request list.

The most complete local-network estimate for initial menu use is approximately 14.7 MB, below 50 MB and 20 MB. This is a local production-preview measurement, not a guaranteed CrazyGames transfer measurement: the browser-integrated tooling could not provide a clean-cache/CDN-equivalent byte waterfall and production responses may differ by compression/cache headers.

Deferred-asset evidence:

- `station-antiques-locomotive-cars.glb` was requested after selecting Platform One and starting that map.
- This confirms the station model is deferred until that map is used.
- Audio and station assets were not used to classify initial download as a portal-certified result.

### Hosting/path verification

- Root deployment: PASS in production preview.
- Nested URL test: initial test under `/game/` failed when assets used `/assets/...`.
- P0 fix: Vite `base` was changed to `./`, and asset references were made deployment-base-aware.
- Nested URL rerun: PASS: menu rendered, weapon preload completed, no console errors and no failed requests.
- Status: PASS for the tested nested static-server deployment.

### Gameplay QA

Automated production-preview checks:

- Main menu load: PASS.
- Weapon preload and Deploy enable: PASS.
- Match start/construction match render: PASS.
- Platform One map selection/start: PASS.
- Station GLB deferred load: PASS.
- Console errors: none captured in smoke runs.
- Failed requests: none captured in smoke runs.
- Pointer lock from automated browser overlay interaction: NOT VERIFIED (automated check returned false).
- WASD/firing/reload/AI/health/HUD: PARTIAL or NOT TESTED due unreliable automation/pointer lock.

The prior browser run showed a construction-match HUD and player/score state, and a Platform One match and station model loaded, but those observations do not constitute complete gameplay validation.

Not claimed:

- Complete mouse pointer lock.
- WASD/JUMP/camera.
- Firing/reload/hit detection.
- Enemy/player damage.
- Pause/resume/restart/game-over/menu return.
- All five maps.

### Performance

In the integrated browser automation environment:

- Observed game HUD reported approximately 7-18 FPS in separate runs.
- A 300-frame RAF sample averaged 153.678 ms/frame, estimated 6.51 FPS, p95 1066.7 ms.
- Reported JS heap at the end of the sample: 48,123,305 bytes.

This environment is not representative of a native hardware benchmark and includes automation/browser overhead. Status is NOT TESTED for submission FPS certification. Frame-time and FPS results are P1 evidence of instability in this test environment and require native Chrome validation.

Draw calls, triangles, texture memory, GPU memory, and renderer info were NOT TESTED.

### Browser/mobile

- Integrated Chromium: PARTIAL.
- Chrome: NOT TESTED separately.
- Edge: NOT TESTED.
- Desktop/small desktop: NOT TESTED completely.
- Mobile viewport: NOT TESTED.
- Landscape/touch gameplay: NOT TESTED.
- Touch controls present in source: PARTIAL.
- Custom fullscreen: source contains fullscreen request behavior; conflicts/prohibitions require CrazyGames guidance and portal/manual review.

### Basic policy

- External advertising: none identified.
- Monetization: none identified.
- SDK: absent; absence alone does not disqualify Basic Launch based on the audited official docs.
- English UI: PASS.
- Readability/responsive layout: PARTIAL/NOT TESTED.
- Original/licensed content: NOT TESTED; manual provenance review remains.
- PEGI 12 / 13+: NOT TESTED/manual.
- Custom fullscreen: NOT TESTED against portal policy.

## Final Phase 2 verdict

NOT READY FOR SUBMISSION

Primary remaining blockers:

1. Official CrazyGames Portal QA and SDK/Basic policy verification are external/manual.
2. Pointer lock and complete gameplay flows require reliable native-browser testing.
3. Performance needs native Chrome/Edge measurement; integrated automation was low and not representative.
4. Mobile/touch and cross-browser tests are incomplete.
5. Initial download needs a clean-cache CDN-equivalent waterfall.

The deployment-size and nested-hosting checks improved; this does not establish CrazyGames approval.

## Phase 4 — Native desktop Chrome performance validation attempt

### Environment availability

- Native desktop Chrome 159.0.8154.110 is installed.
- Chrome remote debugging/DevTools was available on a dedicated local profile.
- This is not classified as native hardware testing unavailable: native Chrome itself was available.
- A native production page opened successfully and DevTools could inspect it.

### Native attempt observations

- Native page viewport: 1038 x 560.
- Device pixel ratio observed: 1.4.
- Canvas backing buffer observed: 1453 x 783.
- The native test page remained in "BUILDING THEATRE / LOADING…" for more than 20 seconds.
- No usable gameplay canvas state or complete menu/match HUD was reached in the native CDP session.
- CDP RAF Promise sampling did not return within 60-second tool waits; the page was not reliably active in the automation/foreground context.
- This prevents reliable native FPS, frame-time, 1% low, GPU, draw-call, triangle, and per-map measurements.

### Reliability limitation

Native Chrome was available, but a reliable native interactive session was not established. The loading stall and CDP RAF timeout may reflect the test environment, foreground/background throttling, a production preview issue, or pointer-lock/load behavior. It is not safe to attribute it to the game without a manual/native recording session.

### Phase 4 requested matrix

| Map | Avg FPS | 1% low | P95 | Worst spike | Calls/triangles | Reliability |
|---|---:|---:|---:|---:|---|---|
| Construction | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| Warehouse | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| Apartments | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| Hospital | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| Platform One | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |

No 1% low, p95, worst-spike, draw-call, triangle, CPU, GPU, React render, GC, or allocation claims are made for these maps.

### Integrated-browser historical context

The earlier 6.51 FPS / 153.678 ms integrated automation sample remains historical and non-representative. It must not be used as a native hardware result.

### Main identified bottleneck

NOT CONFIRMED. Native Chrome was available, but reliable gameplay profiling was blocked by the native loading/CDP foreground session issue.

## Phase 5 — Native loading stall diagnosis

### Reproduction

- A normal Chrome 159 production/preview page was opened and DevTools was available.
- Fresh CDP navigation to both root `4174/` and nested `4180/game/` reached the React main menu.
- After an automated Deploy click, the native CDP session remained on `BUILDING THEATRE / LOADING…` beyond 20 seconds.
- The same nested build was tested through the integrated browser and reached gameplay successfully.
- Native and integrated WebGL checks differed: native ANGLE AMD renderer was active and reported GL error 0.

### Captured stages

- React main menu: observed.
- Weapon preload/main-menu loading: observed.
- Integrated browser startup instrumentation: `initialize begin`, `before Game constructor`, `renderer created`, `map built`, `view model created`, `onReady`, `Game constructor complete`.
- Native CDP startup: temporary stage-console capture did not consistently show deploy/startup logs, so exact native constructor stage cannot be assigned.
- Native CDP console: no JavaScript exception or asset/network failure tied to startup was captured; only autoplay warnings and, in some runs, favicon 404.
- Native CDP RAF/Promise sampling timed out or did not complete reliably.

### Root-cause assessment

NOT CONFIRMED. Evidence distinguishes the stall from a normal asset 404 or known WebGL exception:

- Five thumbnails load successfully in production and nested deployments.
- Integrated browser reaches all five maps and gameplay.
- Native page has a valid WebGL context and no GL error captured.
- Native CDP did not provide a reliable foreground interactive session or complete startup console capture.
- It is not safe to label this a game-code, asset, or WebGL bug from the available evidence.
- It is possible that the stall is automation/CDP/foreground/background throttling or native profile behavior, but that requires a manual normal-Chrome recording to verify.

No source-code fix is justified from this evidence. Temporary diagnostics were removed after the investigation.

## Phase 6 — Locally measurable CrazyGames matrix

Official documentation checked:

- Basic Launch does not require SDK integration.
- SDK is optional for Basic Launch.
- Basic technical: initial download <=50 MB, total <=250 MB, file count <=1500.
- Basic gameplay: basic visual QA and PEGI12.
- Portal/QA tool remains external.

Locally measured:

- Final production build: PASS.
- 13 dist files.
- 18,161,833 bytes (17.32 MB) in the current 10 Hz HUD build.
- No-SDK <=50 MB: PASS.
- Total <=250 MB: PASS.
- File count <=1500: PASS.
- Nested URL: PASS in integrated browser/static-server test.
- Map previews: PASS.

All five maps reached gameplay in integrated browser tests:

| Map | Integrated HUD FPS sample | Console/network failures |
|---|---:|---|
| Construction | 20 FPS | 0 / 0 |
| Warehouse | 33 FPS | 0 / 0 |
| Apartments | 25 FPS | 0 / 0 |
| Hospital | 26 FPS | 0 / 0 |
| Platform One | 25 FPS | 0 / 0 |

These are in-tool HUD samples, not native hardware averages. Per-map native 1% low, p95, worst spikes, draw calls, triangles, CPU/GPU profile: NOT TESTED.

External/manual:

- CrazyGames Developer Portal QA: NOT TESTED.
- Official portal-sized upload/network waterfall: NOT TESTED.
- Native normal-Chrome foreground loading: NOT CONFIRMED / requires manual session.
- Chrome/Edge native cross-browser: NOT TESTED.
- Mobile/touch actual gameplay: NOT TESTED.
- PEGI12/licensing manual review: NOT TESTED.

## Final current status

No further source fix is currently justified for the native loading stall. Local build and map smoke tests pass, but submission is not fully established until portal/manual checks and a reliable native foreground performance/loading session are completed.

## Phase 7 — Final native/human verification preparation

Repository state confirmed:

- Synchronous initial `pushState()` is present before `loop()`.
- 10 Hz HUD update interval (`stateTimer > 0.1`) remains.
- Temporary startup diagnostics `[startup]` / `[engine]` are removed.
- Production build passes.
- Exact deployment measurement: 13 files, 18,161,850 bytes (17.32 MB).

Automated checks completed:

- Integrated nested production smoke reached gameplay.
- All five map starts were observed; no console or failed-request errors were captured in those runs.
- Construction, Warehouse, Apartments, Hospital and Platform One all showed gameplay HUD/map state.
- These are SMOKE results, not native/human PASS.

Human/native tests requiring manual execution:

- Foreground Chrome startup and menu.
- Pointer lock/Escape.
- WASD/jump/camera.
- Shooting/reloading/hit detection.
- Enemy/player damage.
- Pause/resume/restart/game over.
- Native FPS/frame-time per map.
- Chrome/Edge/mobile.
- CrazyGames portal QA.

Manual guide:

- [NATIVE_CHROME_MANUAL_TEST_GUIDE.md](/C:/Users/dhananjay%20mishra/Downloads/threejs-tactical-action-game/NATIVE_CHROME_MANUAL_TEST_GUIDE.md)

## Startup stall diagnosis update

Evidence:

- Native CDP root/nested startup could remain on `BUILDING THEATRE / LOADING…`.
- Constructor completion and `onReady` were reached in diagnostic traces.
- The loading screen waits for both `mapData` and `hud`.
- `mapData` is set synchronously by `onReady`, but initial `hud` emission depended on a later RAF tick.
- Native CDP/cache runs can be background/throttled or may hold older built assets.
- `Game` now emits initial HUD state synchronously via `pushState()` before `loop()` to remove the RAF dependency.
- Temporary startup logging was removed.
- Native nested CDP with cache disabled reached gameplay and reported 60 FPS in one run. This run was not a normal foreground manual browser session and should not be treated as hardware performance evidence.

Confirmed:

- The initial HUD emission had an unnecessary RAF dependency.
- The startup loading screen can remain visible when initial RAF/HUD emission is delayed.

Not uniquely confirmed:

- Whether the original native symptom was solely RAF throttling, an old/cached build, CDP foreground/background behavior, or a combination.
- Normal foreground native-Chrome startup cannot be declared passed solely from CDP; manual/native rerun is still required.

Small fix implemented:

- Call `this.pushState()` synchronously at the end of `Game` construction, after `onReady`, before `loop()`.
- Existing 10 Hz HUD update optimization remains.

Phase 5 follow-up:

- Temporary startup logging was removed.
- A native nested-CDP run with cache disabled reached gameplay and reported 60 FPS in one run.
- That result is not a normal foreground-native hardware benchmark and is not claimed as a manual pass.
- Native CDP root-run in the same automation session remained in the main menu in one script run; its Deploy click did not complete in the trace, so it cannot be used to declare the root startup fixed.
- Integrated nested production test reached Construction and Platform One after the fix with no console errors or failed requests.

## Phase 3 — Read-only performance investigation

### Profiling scope

The Phase 3 investigation was read-only. No source or asset files were changed in this phase.

The following environment limitations apply:

- Native Chrome/Edge hardware measurements were not available.
- The earlier 6.51 FPS / 153.678 ms result came from browser automation and is not treated as a confirmed hardware benchmark.
- Integrated browser automation can throttle/background frames and add tool overhead.
- Renderer `info.render.calls`, `triangles`, memory geometries/textures, and GPU timing were not exposed because the game instance was not instrumented and browser DevTools Protocol/GPU profiling was not available in the inspected session.

### Renderer configuration findings

- Renderer: WebGLRenderer.
- Antialiasing: enabled.
- Shadow mapping: enabled, `PCFShadowMap`.
- Tone mapping: ACES Filmic.
- Output color: sRGB.
- Camera: 70-degree perspective, near 0.08, far 500.
- Desktop pixel ratio: capped at devicePixelRatio 2.
- Touch pixel ratio: capped at 1.35.
- Adaptive render scale: lowers from 1 toward 0.7 when reported FPS is below 50 and raises toward 1 above 58, every 1.5 seconds.
- Directional shadow map: 2048 x 2048.
- Main map light: 1 directional sun shadow-casting light plus hemisphere light.
- Maps can add additional point lights.

Evidence-supported risks:

1. P1 — 2048 shadow map is expensive for a low-end target and should be measured before changing. All character meshes set `castShadow=true`, and all static environment pieces are merged by material and the merged meshes cast shadows. This is potentially expensive in shadow passes.
2. P1 — adaptive resolution uses renderer reported FPS and may oscillate or respond late unless thresholds and hysteresis are confirmed.
3. P2 — map builders merge static geometry by material, which is favorable for draw calls. The final mesh count remains material-count based, not object-count based.
4. P2 — characters create substantial procedural geometry and animation rigs. Multiple enemies can increase draw calls and CPU animation work despite static map batching.
5. P2 — `pushState()` constructs objective state and maps WEAPONS and agents every 50 ms and calls React state, which may cause avoidable React work even though it is not the same as the rendering loop.

### Game-loop findings

- `requestAnimationFrame` schedules continuously.
- The game updates all agents every frame.
- Enemy AI runs every frame for alive bots.
- Character animation updates all rigs every frame.
- Camera update runs twice in `update()` and also in effects/camera sections.
- Hitscan raycasts over all colliders and agents on fire.
- Player camera aim raycasts over colliders, terrain, and enemy spheres before firing and hitscan raycasts again.
- Tracers/puffs use preallocated pools.
- Grenade/effect cleanup and object disposal exist.
- 50 ms HUD push interval is independent of React; state callback reaches React.

Evidence-supported risk:

- P1 raycast/collision work is only bounded and event-driven, but player firing currently performs camera-target raycasts and then hitscan raycasts. Native CPU cost should be measured because it allocates temporary vectors in the firing path.
- P1 `pushState()` recomputes objective occupancy and produces arrays/maps at 20 Hz. This is probably small for current squad sizes but should not be dismissed until React profiler evidence exists.
- P2 Agent AI and animation for every bot are frame-based. AI update interval culling may help if profiling shows CPU cost, but this should not alter behavior.
- P2 firing and camera code allocates vectors and normal objects; reuse may help hot-path CPU but should be secondary to renderer/GPU evidence.

### Likely bottlenecks, in priority order

1. GPU/rendering/shadows: not verified. A 2048 shadow map and many character shadow casters are the strongest evidence-supported suspect.
2. Browser automation/native environment: not verified; earlier low FPS is not a hardware benchmark.
3. CPU/React HUD: plausible, requires native trace.
4. AI/collision/raycast: plausible but only event/frame hot spots identified.

### Required native profiling before edits

The following measurements are required before any optimization edit:

- Chrome Performance trace: scripting, rendering, painting, GPU.
- Chrome Task Manager or renderer process FPS.
- `renderer.info.render.calls`, `triangles`, `frame`, `memory.geometries`, `memory.textures`.
- Canvas backing-store/canvas CSS resolution.
- Pixel ratio and effective render scale.
- Shadow 2048 readback/configuration.
- Native Chrome at spawn, movement, firing, and multiple enemies for every map.
- React Profiler for HUD update cost.

Until those measurements exist, no Phase 3 source optimization is approved.

### Low-risk optimization implemented

- HUD/state pushes were reduced from a nominal 20 Hz to 10 Hz.
- This change is low-risk for the listed HUD fields: ammo, health, objectives, and match state do not require sub-100 ms React updates for normal FPS HUD presentation.
- Event/state paths elsewhere can still push immediately where implemented.
- Shadow configuration was not changed; native evidence has not confirmed the 2048 shadow pass is the bottleneck.
- Production build: PASS.
- Deployment remains 13 files, 18,161,833 bytes (17.32 MB).

### Phase 3 status

- CPU/GPU bottlenecks: NOT CONFIRMED; native Chrome profiling unavailable.
- React HUD update risk: low-risk throttling implemented.
- Shadow optimization: NOT IMPLEMENTED pending confirmed GPU bottleneck.
- Native FPS before/after: NOT TESTED.
- Integrated-browser 6.51 FPS remains historical and non-confirmatory.
