# Three.js FPS CPU Performance Investigation

Date: 2026-12-19

## Reported native measurements

- Average FPS: 19.72
- 1% low FPS: 8.77
- P95 frame time: 82.7 ms
- Worst frame time: 133.6 ms
- Chrome Task Manager CPU: approximately 120-130%

These numbers are the user's supplied/native measurements. They are not reproduced or independently verified in this session. No FPS or CPU claim in this report should be treated as newly measured.

## Scope and method

This was a read-only static CPU investigation. No gameplay code, AI rates, rendering settings, shadows, DPR, assets or behavior were changed.

Inspected:

- `src/game/Game.ts`
- `src/game/agent.ts`
- `src/ui/Hud.tsx`
- `src/game/viewmodel.ts`
- `src/game/audio.ts`
- `src/game/character.ts`
- `src/game/geom.ts`
- `src/game/maps.ts`
- `src/game/builder.ts`

Production build was run. No existing tests or test scripts were present.

## Architecture findings

### Frame loop

`Game.loop()`:

- schedules `requestAnimationFrame`;
- updates elapsed time;
- adapts resolution;
- runs all gameplay update work only while `phase === 'playing'`;
- renders every loop, including paused/end phases;
- updates HUD state every 0.1 seconds.

Paused work:

- gameplay `update()` is skipped;
- the scene is still rendered every frame;
- 10 Hz `pushState()` continues;
- adaptive resolution runs every frame/period.

This is plausible wasted work while paused, but the supplied native measurements need CPU trace confirmation.

### Agent AI

Alive enemy agents:

- run `updateAI()` every frame;
- run target acquisition approximately every 0.12 seconds;
- run `combatMovement()` or `objectiveMovement()` every frame;
- run movement and animation updates every frame;
- allocate vectors and return five-sphere arrays in hitSphere queries.

Target acquisition:

- loops all agents;
- creates 2 vectors for every enemy acquisition;
- computes LOS with colliders/terrain;
- may run about 8 times per second for each enemy if `thinkTimer` reaches 0.

This is a high-confidence CPU hotspot candidate, but actual self time and call counts require Chrome Performance/CPU sampling.

### Collision/raycast

Hotspots/candidates:

- `Agent.acquireTarget()` calls `hasLineOfSight()` for agents that pass distance/team/angle filters.
- `Agent.stepMovement()`/collision helpers run for every agent each frame.
- `Game.tryFire()`:
  - player camera-target raycast checks all colliders, terrain, and enemy spheres;
  - hitscan ray checks all colliders again;
  - sphere checks allocate 5 `THREE.Vector3`s through `hitSpheres()`;
- Enemy fire origin/hitscan can repeat broad collider/sphere work.
- Touch aim can scan agents and call `segmentBlocked()` every frame only if touch assist features are enabled.

No reliable per-function cost is available without native traces.

### Allocations

Code contains per-frame/per-event allocations:

- `hitSpheres()` allocates 5 vectors and an array on each call;
- player firing allocates origin/direction/muzzle/cameraDirection/aimTarget/up/right vectors;
- enemy objective movement clones vectors and creates path-steering vectors;
- `acquireTarget()` allocates eye/chest vectors;
- AI path movement creates vectors.
- effects and combat also create vectors.

This is consistent with GC pressure as a suspect, but GC cannot be identified as the bottleneck without allocation/GC trace and heap samples.

### React/HUD

`pushState()` runs approximately 10 times per second and:

- constructs objective HUD state;
- scans all agents for objective occupancy;
- maps WEAPONS;
- maps agents and killfeed;
- calls React `setHud`.

`Hud.Minimap` effect depends on `[data, state]`, so it reruns whenever HUD state changes. It:

- clears and redraws canvas;
- loops walls, objectives and agents;
- can run 10 times per second.

The HUD 10 Hz cadence is likely lower-risk than 20 Hz, but re-render cost is not measured. It is a medium-confidence secondary suspect.

### Audio

Audio code synthesizes some effects and preloads files. Periodic/continuous CPU cost is not evident as a primary hotspot. Fired shots can create oscillators/gains/nodes and may be a transient CPU/audio-thread cost.

### Viewmodel

`PlayerViewModel.update()` runs every frame and:

- clamps/interpolates vectors and values;
- updates skeletal mixer if present;
- updates arm segments and quaternion calculations;
- updates root/gun holder transforms;
- allocates GLTF/world quaternions in muzzle direction calls where used.

Likely medium CPU cost, but only a small fixed number of objects.

### Paused behavior

The loop still renders and:

- state timer/HUD push runs;
- adaptive resolution runs;
- time-based objective marker animation/objective visual updates occur only in `updateObjectives()` when playing.

No evidence was found of full game update continuing while paused. Rendering and HUD remain candidates for unnecessary paused CPU.

## Measured CPU hotspots

No reliable per-function CPU times were collected in this session. Therefore no exact hotspot costs can be stated.

Candidate measured native symptoms that may point to CPU/GPU distinction:

- 120-130% Chrome Task Manager CPU suggests multi-core/CPU process load, not precise V8 CPU.
- 19.72 FPS and 133.6 ms worst frame can be CPU or GPU.
- P95 82.7 ms is consistent with both heavy scripting and stalled rendering.

No renderer `draw calls`, `triangles`, frame/CPU trace or GPU trace was provided to this investigation.

## CPU vs GPU evidence

### CPU suspects

High confidence for investigation:

- Enemy `updateAI`, target acquisition and LOS.
- Enemy movement/animation every frame.
- Collision/raycast allocations.
- Player firing raycasts and enemy sphere allocations.
- React/HUD/minimap 10 Hz redraw.

Medium confidence:

- Procedural viewmodel updates.
- Objective/agent scans.
- Pause rendering/HUD work.
- GC caused by temporary allocations.

### GPU suspects

No code change is recommended without evidence.

- 2048 directional shadow map.
- Character meshes and static environment shadow casters.
- Pixel ratio/render scale.
- Many draw calls/materials.

GPU cannot be separated from CPU from supplied Task Manager/RAF values alone.

## Optimization suggestions — not implemented

Ranked by expected benefit and risk:

1. **CPU/GPU profiling, no optimization yet**
   Expected benefit: identifies root cause. Risk: none.

2. **HUD/minimap profiling and lower React work if trace confirms**
   Expected benefit: moderate if `pushState`, React render or canvas 2D redraw dominates. Risk: low if cadence remains or canvas redraw is gated.

3. **Reuse vectors and hit-sphere allocation**
   Expected benefit: moderate for GC/alloc pressure if measured. Risk: low if vectors remain instance-local and thread-safe.

4. **Reduce/reuse firing raycast allocations and redundant camera-target/hitscan work**
   Expected benefit: moderate during fire, low idle. Risk: medium if trajectory/hit behavior changes.

5. **AI target acquisition/LOS profiling and bounded caching**
   Expected benefit: moderate if agent AI is dominant. Risk: medium; preserve update frequency and behavior.

6. **Paused renderer/HUD work reduction**
   Expected benefit: moderate while paused; low active. Risk: low if UI remains correct.

No suggestion should be implemented until Chrome trace evidence identifies dominant self time or GPU stalls.

## Native Chrome procedure

1. Run normal foreground Chrome, not CDP-only automation.
2. Use a clean profile and production build.
3. Open DevTools > Performance.
4. Record 30-60 seconds in Construction while idle, moving, firing and with enemies active.
5. Use Main > CPU > Scripting/Rendering/Painting and bottom-up/call-tree views.
6. Identify top `Self Time` functions and `Long Tasks`.
7. Repeat in four other maps if the first trace points to scene-specific GPU/collision costs.
8. Use Performance Monitor/Task Manager to compare renderer, GPU process and site CPU.
9. Enable console/controlled instrumentation only if self-time names are insufficient:
   - `Game.update`
   - `Agent.updateAI`
   - `Agent.acquireTarget`
   - `Agent.combatMovement`
   - `Agent.objectiveMovement`
   - `stepMovement`
   - `Game.tryFire`
   - `pushState`
   - `Hud.Minimap`
   - `renderer.render`
10. Capture garbage collection/heap timeline and allocation sampling.
11. Compare traces:
   - playing vs paused;
   - idle vs firing;
   - few vs many visible enemies.

## Missing evidence

- Chrome Performance `.json` trace.
- Per-function self/exclusive time.
- Renderer `draw calls`, `triangles`, geometries/textures.
- Chrome Task Manager process breakdown.
- GPU trace.
- Heap/allocation/GC trace.
- Native hardware and Chrome/OS/GPU details.

## Tests and build

- Production build: PASS.
- Existing automated tests: none present.
- No gameplay code changed.

## Conclusion

The supplied measurements show poor 19.72 FPS and severe 1% lows, but do not identify whether the limiting factor is CPU JavaScript, GPU/driver rendering/shadows, or mixed scripting/render stalls. Static code inspection identifies enemy AI/LOS, raycasts/hit-spheres, HUD/minimap React work and temporary allocations as plausible CPU hotspots. They are candidates, not measured facts. Native Chrome CPU/Performance and GPU traces are required before optimization.
