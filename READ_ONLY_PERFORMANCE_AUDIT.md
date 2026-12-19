# Read-Only Native Hardware Performance Audit

## Scope

Read-only investigation. No gameplay, graphics, map, shadow, AI, weapon, physics, control or asset settings were changed. An opt-in `?perf=1` diagnostics overlay was added so renderer counters can be inspected; normal behavior is unchanged when the parameter is absent.

## Supplied native environment

- AMD Radeon integrated GPU
- 12 logical processors
- Windows 11
- Chrome 159
- ANGLE/Direct3D 11 hardware WebGL
- 60 Hz display
- No discrete GPU

Supplied native gameplay measurements:

- Average FPS: 19.72
- 1% low FPS: 8.77
- P95 frame time: 82.7 ms
- Worst frame time: 133.6 ms
- No interruptions over 1 second

These native measurements are supplied evidence, not independently re-profiled in this session.

## Runtime diagnostic result

The opt-in overlay was tested at root production preview `http://127.0.0.1:4174/?perf=1`:

- FPS: 16.4
- 1% low FPS: 5.4
- P95: 186.7 ms
- worst: 186.7 ms
- draw calls: 1053
- triangles: 124477
- geometries: 449
- textures: 34
- pixel ratio: 0.98
- buffer: 700x409
- active enemies: 9

This is an integrated-browser/preview diagnostic sample in a 700x409 viewport, not the supplied native hardware run. It should not be substituted for native measurements.

## Ranked suspected bottlenecks

1. **High draw-call and shadow-pass cost — strongest code/runtime-supported candidate**

Evidence:

- Opt-in diagnostic runtime result: 1053 draw calls.
- Static map geometry is merged by material in `src/game/builder.ts::MapBuilder.finalize()`, but dynamic characters are separate meshes.
- `src/game/character.ts::castShadows()` sets every mesh under each character rig to `castShadow=true`.
- `src/game/character.ts::buildCharacter()` procedurally creates numerous separate meshes.
- Nine enemies were active in the diagnostic run.
- Directional light uses a 2048x2048 shadow map in `src/game/maps.ts::baseLights()`.

Expected bottleneck:

- CPU scene/shadow command submission and GPU integrated-graphics fill/shadow work.
- The 1053-call result makes CPU/GPU command submission plausible before triangle count alone.

Measurements still needed:

- Native Chrome draw calls/triangles by map/state.
- Shadow-pass call count.
- With graphics settings unchanged, compare paused/menu, spawn, combat and all maps.
- Chrome Performance trace for Scripting vs Rendering vs GPU.

2. **AMD integrated GPU/ANGLE D3D11 capability and driver overhead**

Evidence:

- Hardware is AMD Radeon integrated graphics with ANGLE/D3D11 and no discrete GPU.
- Native Chrome Task Manager reports 120-130% CPU, suggesting renderer/site/other CPU work may be substantial, but not precise per-process separation.
- Integrated diagnostic frame time was poor with 1053 calls.

Measurements still needed:

- Chrome Task Manager process breakdown for Browser, GPU and Renderer.
- Native GPU Process/renderer process CPU.
- Chrome Performance trace GPU and rendering sections.
- Exact EGL/WebGL warning text and Chrome log context.

3. **Enemy AI, movement and animation CPU**

Evidence:

- `src/game/Game.ts::update()` iterates every agent every frame.
- `src/game/agent.ts::updateAI()` runs alive enemies every frame.
- `acquireTarget()` runs approximately every 0.12 seconds and scans all agents; it constructs eye/chest vectors and LOS checks.
- `combatMovement()`/`objectiveMovement()` execute every frame for target/no-target states.
- `stepMovement()` and `updateAnim()` run every frame for enemies and player.
- `updateCharacter()` updates many rig rotations.

Measurements still needed:

- Chrome Performance bottom-up/call-tree self time for `update`, `updateAI`, `acquireTarget`, `stepMovement`, `updateAnim`, `updateCharacter`.
- Compare few/many enemies and active combat/idle.

4. **Raycasting and temporary allocations**

Evidence:

- Player fire in `src/game/Game.ts::tryFire()` checks all colliders and terrain plus enemy spheres for aim target and checks hitscan again.
- `src/game/agent.ts::hitSpheres()` creates an array and five `THREE.Vector3` objects per call.
- Enemy/fire and AI code creates vectors in target acquisition, objective movement and steering.
- `tryFire()` creates origin/direction/muzzle/cameraDirection and spread basis vectors.

Measurements needed:

- Allocation sampling/heap timeline.
- GC events and exact time in ray/collision functions.
- Per-fire and per-target call counts.

5. **React HUD/minimap state synchronization**

Evidence:

- `src/game/Game.ts::loop()` calls `pushState()` every 0.1 seconds.
- `pushState()` builds objective, weapon, agent and killfeed arrays and calls React state.
- `src/ui/Hud.tsx::Minimap` redraw effect depends on `[data, state]`, clears and redraws its canvas and scans agents/walls/objectives.

Measurements needed:

- React Profiler render duration/count.
- Chrome trace time in `pushState`, React, and 2D canvas minimap.

6. **Paused/menu duplicate work**

Evidence:

- `Game.loop()` always calls `renderer.render()`.
- `adaptRenderResolution()` and HUD state timer continue while paused/menu.
- Gameplay `update()` is skipped for paused phases.

Measurements needed:

- playing vs paused frame trace and GPU/CPU.
- confirm menu still has no active game loop.

## EGL context warning

The exact EGL warning text was not provided in the evidence available for this pass. Therefore it cannot be identified or classified.

Hardware acceleration via ANGLE/D3D11 is expected on this Chrome/Windows setup and is not, by itself, evidence of poor FPS. A context-loss/creation warning could indicate driver/context instability, while a shader/GPU stall or EGL ReadPixels warning could be related to rendering. It should not be assumed causal without the exact warning and Chrome log.

## Diagnostic mode

Opt-in via `?perf=1`.

When enabled:

- reports FPS, 1% low, P95, worst frame time;
- renderer calls/triangles;
- geometry/texture counts;
- pixel ratio and backing buffer;
- active enemies;
- grenades and active tracer/puff/explosion effects.

Default URL behavior is unchanged. The overlay is removed on game dispose.

## Proposed optimization plan

Do not implement yet.

1. **Profile and confirm CPU/GPU split** — expected benefit: high, risk: none.
2. **Reduce dynamic character draw calls/shadow cost if trace confirms** — expected benefit: high, risk: medium to visual/rig behavior.
3. **Reuse combat/AI vectors and hit-sphere storage if allocation/GC trace confirms** — expected benefit: low-medium, risk: low-medium.
4. **Gate or simplify HUD/minimap redraw if React/2D profiler confirms** — expected benefit: low-medium, risk: low.
5. **Pause work gating if trace confirms rendering/HUD continues unnecessarily** — expected benefit: low active-game, medium paused/menu, risk: low if lifecycle preserved.
6. **Raycast/LOS caching or spatial partitioning** — expected benefit: medium if CPU traces show, risk: medium and behavior-sensitive.

No optimization should precede native Chrome trace confirmation.

## Production build

`npm run build`: PASS.

No gameplay or graphics code was changed for this investigation. The opt-in diagnostic overlay is diagnostic code only and disabled by default.
