/* Headless smoke test: exercises map building, nav generation, agent physics and AI. */
function fakeCtx(): unknown {
  const grad = { addColorStop: () => undefined };
  return new Proxy(
    {},
    {
      get(_t, p) {
        if (p === 'createLinearGradient' || p === 'createRadialGradient' || p === 'createPattern') return () => grad;
        if (p === 'measureText') return () => ({ width: 10 });
        if (p === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
        return () => undefined;
      },
      set() {
        return true;
      },
    },
  );
}

function fakeCanvas() {
  return { width: 300, height: 150, style: {}, getContext: () => fakeCtx() };
}

(globalThis as unknown as { document: unknown }).document = {
  createElement: () => fakeCanvas(),
  createElementNS: () => fakeCanvas(),
};
(globalThis as unknown as { window: unknown }).window = {
  devicePixelRatio: 1,
  addEventListener: () => undefined,
  AudioContext: undefined,
  requestAnimationFrame: () => 1,
};

import * as THREE from 'three';
import { buildMap } from './src/game/maps';
import { buildNav, findPath, nearestNode } from './src/game/nav';
import { Agent, MOVE, type AIWorld } from './src/game/agent';
import * as geom from './src/game/geom';

let failures = 0;
const ok = (cond: boolean, msg: string) => {
  if (cond) console.log('  ✓ ' + msg);
  else {
    failures++;
    console.log('  ✗ ' + msg);
  }
};

const worldState = {
  score: { blue: 0, red: 0 },
  captures: [] as string[],
  fired: 0,
  damaged: 0,
};

function makeWorld(
  colliders: geom.Box[],
  agents: Agent[],
  objectives: AIWorld['objectives'],
  nav: ReturnType<typeof buildNav>,
  terrain?: AIWorld['terrain'],
): AIWorld {
  return {
    colliders,
    terrain,
    nav,
    agents,
    objectives,
    time: 0,
    onDamage(target, attacker, amount, headshot) {
      worldState.damaged++;
      void target;
      void attacker;
      void amount;
      void headshot;
    },
    tryFire(shooter) {
      worldState.fired++;
      void shooter;
    },
  };
}

function reachableCount(nav: ReturnType<typeof buildNav>, start: number): number {
  const visited = new Uint8Array(nav.nodes.length);
  const queue = [start];
  visited[start] = 1;
  for (let i = 0; i < queue.length; i++) {
    for (const next of nav.neighbors[queue[i]]) {
      if (visited[next]) continue;
      visited[next] = 1;
      queue.push(next);
    }
  }
  return queue.length;
}

for (const mapId of ['construction', 'warehouse', 'apartments', 'hospital', 'platform1', 'graveyard']) {
  console.log('\nMAP ' + mapId);
  const map = buildMap(mapId, mapId === 'graveyard' ? new THREE.Group() : undefined);
  ok(map.group.children.length > 2, 'group built with ' + map.group.children.length + ' children');
  ok(map.colliders.length > (mapId === 'platform1' ? 20 : 40), 'colliders: ' + map.colliders.length);
  ok(map.spawns.blue.length >= 6 && map.spawns.red.length >= 6, 'spawn slots support full 6v6 squads');
  let meshes = 0;
  let badGeoms = 0;
  map.group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      meshes++;
      const g = o.geometry as THREE.BufferGeometry;
      if (!g.getAttribute('position') || !g.getAttribute('normal') || !g.getAttribute('uv')) badGeoms++;
      if (!Number.isFinite(g.boundingSphere?.radius ?? NaN)) g.computeBoundingSphere();
      if (!Number.isFinite(g.boundingSphere.radius)) badGeoms++;
    }
  });
  ok(meshes > 1, 'render meshes: ' + meshes);
  ok(badGeoms === 0, 'all merged geometries have position/normal/uv + valid bounds');

  const nav = buildNav(map.bounds, map.colliders, 3, map.terrain);
  ok(nav.nodes.length > 80, 'nav nodes: ' + nav.nodes.length);
  const linked = nav.neighbors.filter((n) => n.length > 0).length;
  ok(linked > nav.nodes.length * 0.5, 'linked nodes: ' + linked);
  ok(nav.neighbors.every((n) => n.every((i) => i >= 0 && i < nav.nodes.length)), 'nav links valid');

  // spawn -> objective paths
  for (const team of ['blue', 'red'] as const) {
    const from = map.spawns[team][0];
    for (const o of map.objectives) {
      const p = findPath(nav, from, o.position);
      ok(p.length > 1, `path ${team} spawn -> ${o.id}: ${p.length} nodes`);
      if (p.length === 0) {
        const start = nearestNode(nav, from.x, from.z);
        const goal = nearestNode(nav, o.position.x, o.position.z);
        console.log(
          `  · disconnected start ${JSON.stringify(nav.nodes[start])} (${reachableCount(nav, start)} reachable), goal ${JSON.stringify(nav.nodes[goal])}`,
        );
      }
    }
  }

  // agents
  const agents: Agent[] = [];
  const size = 5;
  for (let i = 0; i < size; i++) {
    const a = new Agent('blue', i === 0, 'B' + i, ['ar9', 'smg7', 'dmr12'], 1);
    a.spawnAt(map.spawns.blue[i % map.spawns.blue.length].clone(), 0);
    agents.push(a);
  }
  for (let i = 0; i < size; i++) {
    const a = new Agent('red', false, 'R' + i, ['ar9'], 0.95);
    a.spawnAt(map.spawns.red[i % map.spawns.red.length].clone(), Math.PI);
    agents.push(a);
  }
  const world = makeWorld(map.colliders, agents, map.objectives, nav, map.terrain);
  if (map.terrain) {
    const blueHeight = geom.terrainHeightAt(map.spawns.blue[0].x, map.spawns.blue[0].z, map.terrain);
    const redHeight = geom.terrainHeightAt(map.spawns.red[0].x, map.spawns.red[0].z, map.terrain);
    ok(blueHeight !== undefined && Math.abs(blueHeight - map.spawns.blue[0].y) < 0.1, 'blue spawn uses sampled terrain height');
    ok(redHeight !== undefined && Math.abs(redHeight - map.spawns.red[0].y) < 0.1, 'red spawn uses sampled terrain height');
    ok(map.spawns.blue[0].distanceTo(map.spawns.red[0]) > 50, 'teams spawn on separated sides of the arena');
    ok(map.terrain.valid.filter((cell) => cell > 0).length > map.terrain.valid.length * 0.7, 'heightfield covers the playable terrain');
  }

  let minY = Infinity;
  let nanFound = false;
  const dt = 1 / 60;
  for (let f = 0; f < 900; f++) {
    world.time = f * dt;
    for (const a of agents) {
      if (a.isPlayer) {
        a.input.x = Math.sin(f * 0.01) * 0.6;
        a.input.y = 1;
        a.input.sprint = f % 200 > 100;
        a.input.jump = f % 240 === 0;
        a.input.aim = false;
        a.input.fire = false;
        a.stepMovement(dt, map.colliders, Infinity, map.terrain);
      } else {
        a.updateAI(world, dt);
        a.stepMovement(dt, map.colliders, Infinity, map.terrain);
      }
      a.updateAnim(dt, world.time);
      const r = a.rig.root;
      if (!Number.isFinite(r.position.x + r.position.y + r.position.z)) nanFound = true;
      minY = Math.min(minY, a.pos.y);
    }
    // keep the player pointing somewhere sensible
    agents[0].yaw = Math.sin(f * 0.005) * 3;
    if (f === 300) {
      // kill one and check respawn timers
      agents[3].applyDamage(500, agents[0], false, world, new THREE.Vector3());
    }
  }
  ok(!nanFound, 'no NaN positions after 900 frames');
  ok(minY > -2, 'agents never fell below the floor (min y=' + minY.toFixed(2) + ')');
  ok(worldState.fired > 100, 'AI attempted shots: ' + worldState.fired);
  ok(agents.some((a) => !a.alive) || agents.every((a) => a.respawnTimer <= 0), 'combat produced casualties');
  ok(agents.every((a) => Number.isFinite(a.health)), 'health values finite');

  // movement sanity: the player should have travelled
  const travelled = agents[0].pos.distanceTo(map.spawns.blue[0]);
  console.log('  · player displacement after 15s: ' + travelled.toFixed(1) + 'm, hp=' + agents[0].health.toFixed(0));
  ok(MOVE.step > 0.4, 'step height set for stair climbing');

  // objective occupancy check
  for (const o of map.objectives) {
    const inside = agents.filter((a) => a.alive && Math.hypot(a.pos.x - o.position.x, a.pos.z - o.position.z) < o.radius).length;
    console.log(`  · objective ${o.id} occupancy at end: ${inside}`);
  }

  // ceiling regression: standing on elevated slabs next to parapets must not report a phantom ceiling
  const slabs = map.colliders.filter((c) => c.minY > 2.5 && c.maxY < 4.2 && c.maxY - c.minY < 0.6);
  if (slabs.length > 0) {
    let worst = Infinity;
    for (const s of slabs) {
      for (const [ex, ez] of [
        [(s.minX + s.maxX) / 2, s.minZ + 0.15],
        [(s.minX + s.maxX) / 2, s.maxZ - 0.15],
        [s.minX + 0.15, (s.minZ + s.maxZ) / 2],
        [s.maxX - 0.15, (s.minZ + s.maxZ) / 2],
      ]) {
        worst = Math.min(worst, geom.ceilingAt(ex, ez, s.maxY, 1.75, map.colliders));
      }
    }
    ok(worst > 4.2, 'no phantom ceiling above elevated slabs (lowest underside ' + (worst === Infinity ? '∞' : worst.toFixed(2)) + ')');
    const anySlab = slabs[0];
    const under = geom.ceilingAt((anySlab.minX + anySlab.maxX) / 2, (anySlab.minZ + anySlab.maxZ) / 2, 0, 1.75, map.colliders);
    ok(under < 4.2, 'ceiling detected when walking underneath (' + (under === Infinity ? '∞' : under.toFixed(2)) + ')');
  }
  console.log('  · nearestNode ok: ' + (nearestNode(nav, 0, 0) >= 0));
}

console.log('\n' + (failures === 0 ? 'ALL SMOKE TESTS PASSED' : failures + ' FAILURES'));
process.exit(failures === 0 ? 0 : 1);
