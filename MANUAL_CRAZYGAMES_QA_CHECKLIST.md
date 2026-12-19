# Manual CrazyGames Basic Launch QA Checklist

This checklist is for manual/native verification and does not claim CrazyGames approval or portal QA.

## Evidence legend

- `PASS` — verified by the documented procedure.
- `FAIL` — verified violation or broken behavior.
- `NOT TESTED` — not verified by a reliable manual/portal run.
- `SMOKE` — only an integrated-browser automated smoke observation; not native/manual gameplay verification.

Automated smoke evidence already observed:

- Production build passed.
- Integrated-browser menu and weapon loading reached Deploy.
- Integrated-browser smoke tests started all five maps.
- Integrated-browser tests reported no console errors or failed requests in the tested runs.
- Map previews loaded in nested/static-server tests.
- These observations are not substitutes for native Chrome/Edge or CrazyGames Portal QA.

## 1. Native Chrome startup and loading

| Test | Exact procedure | Expected result | Actual result | Status |
|---|---|---|---|---|
| Clean native Chrome startup | Close Chrome completely. Clear site data/cache for the test origin or use a fresh profile. Start production preview/build normally in foreground Chrome. Navigate to the game URL and wait 60 seconds. | Menu becomes usable; weapon loading completes; no blank or indefinite loading screen. | | NOT TESTED |
| Normal foreground interaction | Open a fresh tab, wait for weapon preload, then click/press Deploy from a real user gesture. | Match enters gameplay within a reasonable time and loading ends. | | NOT TESTED |
| Restart/reload | Reload the production page once, repeat startup, and start a match. | Repeatable startup; no duplicate weapon or scene and no loading lock. | | NOT TESTED |
| Native loading stall check | Observe console, Network, Sources, and Performance. Record the last completed request/startup stage and any exceptions. | No unresolved asset promise or repeated error; loading completes. | Integrated CDP session remained on `BUILDING THEATRE / LOADING…` beyond 20 seconds in some runs; root cause not confirmed. | SMOKE / NOT TESTED |

## 2. Mouse pointer lock

| Test | Exact procedure | Expected result | Actual result | Status |
|---|---|---|---|---|
| Enter pointer lock | Start a match and click the game/CLICK TO ENGAGE control. | Pointer lock enters; cursor disappears while gameplay is active; camera responds. | | NOT TESTED |
| Escape behavior | Press Escape. | Pointer lock exits and pause flow appears as designed; no stuck pause/gameplay state. | | NOT TESTED |
| Re-enter pointer lock | Resume and click/activate the canvas. | Pointer lock re-enters and camera input resumes. | | NOT TESTED |
| Window focus | Alt+Tab or switch away and back. | Game pauses or safely handles focus according to current design; no stuck input or lock. | | NOT TESTED |

## 3. WASD, jump and camera

| Test | Exact procedure | Expected result | Actual result | Status |
|---|---|---|---|---|
| WASD movement | Hold W/A/S/D separately and together. | Movement follows camera-relative directions; no stuck/dead key or unintended browser scroll. | | NOT TESTED |
| Sprint/crouch | Hold Shift and C if supported. | State transitions and movement speed/crouch behavior remain consistent. | | NOT TESTED |
| Jump | Press Space repeatedly and from stationary/moving states. | Jump occurs once per input where intended; lands correctly; no falling through geometry. | | NOT TESTED |
| Mouse camera | Move mouse horizontally/vertically while locked. | Smooth yaw/pitch, expected limits, no drift or excessive sensitivity. | | NOT TESTED |
| Collision | Move toward walls, floors and elevated structures. | No walking/falling through environment; reasonable collision response. | | NOT TESTED |

## 4. Shooting, reloading and hit detection

| Test | Exact procedure | Expected result | Actual result | Status |
|---|---|---|---|---|
| Fire | Fire single and held-fire shots. | Ammo decreases; muzzle/weapon effects and audio synchronize; no unintended reload or recreation. | | NOT TESTED |
| Reload | Press R with a partial magazine, then wait for completion. | Reload animation plays; ammo/reserve update correctly; firing cannot interrupt unexpectedly. | | NOT TESTED |
| Hit surface | Fire at a wall/object from several distances. | Tracer/trajectory and impact agree; impact effect appears. | | NOT TESTED |
| Hit enemy | Aim at enemy torso/head. | Damage and headshot rules match visual aim and hit feedback. | | NOT TESTED |
| Miss | Aim away from targets. | No false hit or damage. | | NOT TESTED |
| Ammo/reserve | Fire, reload, use cache if available. | HUD and internal ammo/reserve remain synchronized; no negative or duplicate ammo. | | NOT TESTED |

## 5. Enemy AI, damage and health

| Test | Exact procedure | Expected result | Actual result | Status |
|---|---|---|---|---|
| Enemy spawn/patrol | Start and observe bots. | Enemies spawn at valid locations and behave as configured. | | NOT TESTED |
| Enemy movement/engagement | Observe bots in open and obstructed areas. | AI moves, turns and engages without stuck behavior or severe wall penetration. | | NOT TESTED |
| Enemy damage | Fire at bots and observe hit/death. | Enemy health/damage/death is consistent. | | NOT TESTED |
| Player damage | Let bots damage the player. | Health decreases, damage feedback appears, no incorrect/team damage. | | NOT TESTED |
| Respawn | Die and wait for respawn. | Player respawns validly; weapon/ammo/state reset according to rules; no duplicate scene objects. | | NOT TESTED |
| Enemy respawn | Kill or observe bots respawn. | Bots respawn validly and AI restarts. | | NOT TESTED |

## 6. Pause, resume, restart and game over

| Test | Exact procedure | Expected result | Actual result | Status |
|---|---|---|---|---|
| Pause | Press Escape or trigger pause through current UI. | Game pauses; pause menu appears; audio/gameplay stops or is suspended correctly. | | NOT TESTED |
| Resume | Click Resume and re-enter pointer lock. | Match resumes correctly with no stuck controls or duplicate listeners. | | NOT TESTED |
| Restart | Use Restart Match. | Match resets intended score/time/player/enemy state; no duplicate game loop/listeners. | | NOT TESTED |
| Match end/game over | Complete/force a match-end condition or observe time/score limit. | End screen appears with correct winner/state. | | NOT TESTED |
| Rematch | Use rematch from end screen. | New match initializes once and is playable. | | NOT TESTED |
| Return to menu | Use abandon/quit/menu control. | Resources and listeners clean up; menu returns; no duplicate match after redeploy. | | NOT TESTED |

## 7. All five maps

For each map: select it, deploy, wait for loading, verify spawn/HUD, move briefly, fire, observe AI, then quit/return.

| Map | Procedure | Expected result | Actual result | Status |
|---|---|---|---|---|
| Construction | Select RIG 7; deploy; complete map checks. | Correct name/environment/objectives/spawns; playable; no errors or missing assets. | Integrated smoke started this map; no console/failed-request errors in tested run. | SMOKE |
| Warehouse | Select DEPOT 12; deploy; complete map checks. | Correct name/environment/objectives/spawns; playable; no errors or missing assets. | Integrated smoke started this map; no console/failed-request errors in tested run. | SMOKE |
| Apartments | Select THE SUNKEN BLOCK; deploy; complete map checks. | Correct name/environment/objectives/spawns; playable; no errors or missing assets. | Integrated smoke started this map; no console/failed-request errors in tested run. | SMOKE |
| Hospital | Select SAINT MERCY; deploy; complete map checks. | Correct name/environment/objectives/spawns; playable; no errors or missing assets. | Integrated smoke started this map; no console/failed-request errors in tested run. | SMOKE |
| Platform One | Select NEW DELHI — PLATFORM ONE; deploy; complete map checks. | Correct name/environment/objectives/spawns; station asset loads; no errors or missing assets. | Integrated smoke started this map; no console/failed-request errors in tested run. | SMOKE |

Native/manual start, movement, combat and frame performance on each map remain:

| Map | Native/manual status |
|---|---|
| Construction | NOT TESTED |
| Warehouse | NOT TESTED |
| Apartments | NOT TESTED |
| Hospital | NOT TESTED |
| Platform One | NOT TESTED |

## 8. Native FPS and frame-time measurements

Run in normal foreground Chrome, ideally 1920x1080 or document the hardware/resolution. Repeat 60 seconds for:

- menu;
- map loading;
- spawn;
- normal movement;
- camera rotation;
- active combat;
- multiple enemies;
- explosions/effects.

Record hardware, Chrome version, GPU, OS, resolution, pixel ratio, map and scene state.

| Metric | Procedure | Expected target | Actual result | Status |
|---|---|---|---|---|
| Average FPS | Chrome Performance/DevTools or a documented frame counter for each scene. | 60 FPS target on capable hardware; no severe prolonged drops. | | NOT TESTED |
| 1% low FPS | Use 60+ second frame samples and compute lowest 1% frame distribution. | Stable enough for playable input on target hardware. | | NOT TESTED |
| P95 frame time | Calculate 95th percentile from frame samples. | No excessive repeated stalls. | | NOT TESTED |
| Worst spike | Record maximum frame time and corresponding action. | No unexplained severe spikes. | | NOT TESTED |
| Three.js calls/triangles | Instrument `renderer.info.render.calls`, `.triangles`, memory geometries/textures once a renderer diagnostic hook is available. | Record and compare by map/state; no unexplained growth. | | NOT TESTED |
| CPU/GPU | Chrome Performance trace and Task Manager. | Identify scripting, rendering or GPU bottleneck rather than guess. | | NOT TESTED |

One native attempt was made, but reliable gameplay FPS/frame-time data was not obtained. Historical integrated-browser values are not native hardware measurements.

## 9. Chrome and Edge compatibility

| Test | Exact procedure | Expected result | Actual result | Status |
|---|---|---|---|---|
| Chrome desktop | Test startup/match/pause/resume/fire/reload in foreground Chrome. | Core flow works with no console/network/runtime failures. | Native Chrome available, but reliable foreground gameplay/loading measurement not completed. | NOT TESTED |
| Edge desktop | Repeat startup/match/pause/resume/fire/reload in foreground Edge. | Core flow works consistently. | | NOT TESTED |
| Chrome WebGL | Confirm WebGL and context not lost. | 3D scene renders; context loss recovery or graceful failure works. | Native Chrome ANGLE renderer was observed in one diagnostic session. | SMOKE / NOT TESTED |
| Smaller desktop | Test 1280x720 or 1366x768. | HUD/UI readable; no overlap or unusable controls. | | NOT TESTED |

## 10. Mobile landscape and touch controls

| Test | Exact procedure | Expected result | Actual result | Status |
|---|---|---|---|---|
| Mobile landscape menu | Open in a real mobile or emulator; rotate to landscape. | Layout fits; no accidental horizontal scroll; Deploy usable. | | NOT TESTED |
| Touch controls | Deploy and use left stick, right drag, fire/aim controls. | Movement/look/fire controls respond and remain readable. | | NOT TESTED |
| Touch HUD | Observe ammo, health, objectives and pause controls. | HUD readable and no overlap. | | NOT TESTED |
| Browser scrolling/fullscreen | Try touch scroll/swipe and orientation changes. | Game prevents accidental page scroll; orientation remains usable. | | NOT TESTED |

Do not claim mobile support until real touch gameplay is completed.

## 11. CrazyGames Basic Launch policies

| Requirement | Exact procedure | Expected result | Actual result | Status |
|---|---|---|---|---|
| SDK optional | Confirm Basic Launch submission choice and review official portal. | SDK absence does not disqualify Basic Launch according to audited official docs. | Official SDK absent; external portal not tested. | NOT TESTED |
| No external ads | Search network/build/source and run game. | No external advertising or ad SDK. | No external advertising identified in audit. | SMOKE |
| No unauthorized cross-promotion | Inspect UI and external links/network. | No prohibited cross-promotion. | | NOT TESTED |
| Monetization disabled | Inspect UI, SDK and network. | No monetization enabled. | No monetization identified in audit. | SMOKE |
| English localization | Review menu/HUD/gameplay. | English text is available and understandable. | English UI observed in integrated smoke. | SMOKE |
| Loading experience | Run clean startup and asset loading. | Accurate understandable progress/no blank indefinite screen. | Integrated weapon preload/menu observed; native stall remains not confirmed. | SMOKE / NOT TESTED |
| Intuitive controls | Compare control guide to actual keyboard/touch behavior. | Controls are understandable and playable. | | NOT TESTED |
| Developer Portal QA | Upload/preview build in CrazyGames Developer Portal and run QA Tool. | Tool reports/portal review results. | | NOT TESTED |

## 12. Licensing, age suitability and fullscreen

| Requirement | Exact procedure | Expected result | Actual result | Status |
|---|---|---|---|---|
| Asset licensing | Audit every model, texture, audio and third-party attribution/license. | Rights and required attribution documented. | | NOT TESTED |
| Original/copyright content | Review names, logos, music, characters and visual assets. | No unauthorized copyrighted characters/logos/music. | | NOT TESTED |
| PEGI 12 / 13+ suitability | Review violence, content and UI; compare against CRAZYGAMES/PEGI policy. | Content suitable for target; no prohibited material. | | NOT TESTED |
| Fullscreen policy | Inspect normal custom fullscreen behavior and CrazyGames guidance/portal. | No prohibited/custom implementation conflict. | Existing custom fullscreen request behavior must be reviewed. | NOT TESTED |
| Fullscreen desktop | Activate, resize, Escape and resume. | Fullscreen works consistently without broken layout or stuck lock. | | NOT TESTED |
| CrazyGames-supported fullscreen | Verify in portal/official documentation and QA tool. | Platform-compatible behavior. | | NOT TESTED |

## Manual sign-off

- Tester:
- Date:
- Chrome version/build:
- Edge version/build:
- Hardware/GPU:
- OS:
- Screen resolution/DPR:
- Game build/hash:
- Portal QA run/link:

## Final submission recommendation

Do not mark ready for submission until:

- Native startup/loading is manually verified.
- Pointer lock and core gameplay are manually verified.
- All five maps are manually verified.
- Native FPS/frame-time evidence is collected.
- Chrome and Edge are checked.
- Mobile/touch is checked if mobile submission is targeted.
- CrazyGames Developer Portal QA evidence is available.
- Licensing/PEGI/fullscreen requirements are manually reviewed.

Current verdict:

- `NOT READY FOR SUBMISSION` — portal/manual evidence still incomplete.
