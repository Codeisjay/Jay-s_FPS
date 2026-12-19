# Native Chrome Manual Testing and Performance Guide

Use normal foreground Chrome for the manual/native checks below. This guide is not a claim that automation is complete.

## 1. Fresh production build and cache

1. Close all game Chrome tabs.
2. In Chrome DevTools Application/Storage: clear site data for the test origin, or use a fresh Chrome profile.
3. Start the production preview or host `dist`.
4. Open the production URL in foreground Chrome.
5. Record Chrome version, OS, CPU, GPU, RAM, viewport, DPR and URL.

## 2. Main menu and weapon preload

1. Wait for the menu.
2. Verify all five previews and names.
3. Wait for the Deploy button to enable.
4. Record console errors and failed Network requests.

Expected:

- Menu becomes usable.
- M16 weapon preload completes.
- Deploy becomes available.
- No blank/indefinite loading screen.

## 3. Start match and pointer lock

1. Select a map and click Deploy.
2. Confirm match HUD and map name.
3. Click “CLICK TO ENGAGE”.
4. Press Escape.
5. Resume/click canvas again.

Human checks:

- Pointer lock enters/exits/re-enters.
- Escape pauses/resumes according to the current UI.
- No stuck cursor or input.

## 4. Movement and camera

1. Hold W/A/S/D separately and together.
2. Hold Shift for sprint and C for crouch if supported.
3. Press Space/jump.
4. Move mouse after pointer lock.

Expected:

- Movement/camera are responsive.
- Jump/land/collision behave correctly.
- No falling through geometry or browser scrolling.

## 5. Weapons/combat

1. Fire single shots and held fire.
2. Let ammo run low; press R.
3. Fire at wall/object and enemy.

Record:

- ammo/reserve/HUD;
- hit/impact and tracer alignment;
- reload animation/ammo;
- enemy health/damage;
- player damage/respawn.

## 6. Pause/restart/game over

1. Pause with Escape.
2. Resume.
3. Restart match.
4. Reach or force end state and rematch/quit.

Confirm no duplicate loops/listeners, stuck controls or broken state.

## 7. All five maps

Repeat menu-to-match and a 60-second gameplay run on:

- Construction / RIG 7
- Warehouse / DEPOT 12
- Apartments / THE SUNKEN BLOCK
- Hospital / SAINT MERCY
- Platform One / NEW DELHI — PLATFORM ONE

A map is PASS only if gameplay starts, map HUD/environment/asset loading work and console/network checks pass. Selection/menu preview alone is SMOKE or NOT TESTED.

## 8. Native performance procedure

Use a foreground Chrome window at a documented resolution for at least 60 seconds per scene:

- menu;
- map loading;
- spawn;
- normal movement;
- camera rotation;
- active combat;
- multiple enemies;
- effects.

Record average FPS, 1% low FPS, p95 frame time and worst frame-time spike.

For an approximately reproducible RAF measurement, use Chrome DevTools Console:

```js
(() => {
  const frames = [];
  let previous = performance.now();
  let count = 0;
  function tick(now) {
    if (count > 0) frames.push(now - previous);
    previous = now;
    count++;
    if (count < 901) requestAnimationFrame(tick);
    else {
      const sorted = [...frames].sort((a, b) => a - b);
      const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
      const p95 = sorted[Math.floor(sorted.length * 0.95)];
      const lowCount = Math.max(1, Math.floor(sorted.length * 0.01));
      const lowFrames = sorted.slice(sorted.length - lowCount);
      const lowAvg = lowFrames.reduce((a, b) => a + b, 0) / lowFrames.length;
      console.table({
        averageFPS: 1000 / avg,
        onePercentLowFPS: 1000 / lowAvg,
        p95FrameMs: p95,
        worstFrameMs: sorted.at(-1),
      });
    }
  }
  requestAnimationFrame(tick);
})();
```

This RAF sample is a measure of the test page; it is not a substitute for Chrome Performance Trace/Task Manager.

## 9. Renderer and GPU diagnostics

Use Chrome Performance Trace and Task Manager:

- scripting vs rendering vs painting;
- GPU Process;
- renderer process;
- CPU/GPU bottleneck.

The game does not expose renderer info in a documented global. If a temporary/controlled diagnostic hook is added in the future, record:

- `renderer.info.render.calls`
- `renderer.info.render.triangles`
- `renderer.info.memory.geometries`
- `renderer.info.memory.textures`
- canvas CSS size and backing size
- DPR/effective render scale

Do not change shadow, DPR, AI or quality settings for this baseline.

## 10. Evidence labels

- `PASS`: human/native procedure completed successfully.
- `FAIL`: observed broken behavior or policy violation.
- `SMOKE`: integrated/automated only.
- `NOT TESTED`: human/native or portal evidence unavailable.
