import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MapBuilder } from './builder';
import graveyardCollision from './graveyard-collision.json';
import { makeBox, terrainHeightAt, type Box, type TerrainHeightField } from './geom';
import { glowTexture } from './textures';

export interface ObjectiveSite {
  id: 'A' | 'B';
  name: string;
  position: THREE.Vector3;
  radius: number;
  owner: 'blue' | 'red' | 'none';
  progress: number;
  marker: THREE.Group;
  padMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshBasicMaterial;
  beamMat: THREE.MeshBasicMaterial;
}

export interface GameMap {
  id: string;
  name: string;
  desc: string;
  group: THREE.Group;
  colliders: Box[];
  minimapWalls: { x: number; z: number; w: number; d: number }[];
  spawns: { blue: THREE.Vector3[]; red: THREE.Vector3[] };
  objectives: ObjectiveSite[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  fog: { color: number; near: number; far: number };
  skyTop: number;
  skyBottom: number;
  hemi: { sky: number; ground: number; intensity: number };
  sun: { color: number; intensity: number; pos: THREE.Vector3; size: number };
  extraLights: { color: number; pos: THREE.Vector3; intensity: number; distance: number }[];
  terrain?: TerrainHeightField;
}

function makeSky(top: number, bottom: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#' + new THREE.Color(top).getHexString());
  g.addColorStop(0.55, '#' + new THREE.Color(top).lerp(new THREE.Color(bottom), 0.7).getHexString());
  g.addColorStop(1, '#' + new THREE.Color(bottom).getHexString());
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 8, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(320, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, fog: false }),
  );
  mesh.renderOrder = -1;
  return mesh;
}

function makeObjective(site: Omit<ObjectiveSite, 'marker' | 'padMat' | 'ringMat' | 'beamMat'>): ObjectiveSite {
  const g = new THREE.Group();
  const groundY = site.position.y;
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x9aa3ad,
    roughness: 0.8,
    metalness: 0.15,
    transparent: true,
    opacity: 0.92,
  });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(site.radius, site.radius, 0.14, 40), padMat);
  pad.position.set(site.position.x, groundY + 0.07, site.position.z);
  pad.receiveShadow = true;
  g.add(pad);

  const ringMat = new THREE.MeshBasicMaterial({ color: 0xbfc8d2, transparent: true, opacity: 0.85 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(site.radius - 0.35, 0.13, 8, 48), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(site.position.x, groundY + 0.2, site.position.z);
  g.add(ring);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xbfc8d2,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(site.radius * 0.75, site.radius * 0.9, 26, 24, 1, true), beamMat);
  beam.position.set(site.position.x, groundY + 13, site.position.z);
  beam.renderOrder = 2;
  g.add(beam);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture('rgba(255,255,255,0.95)', 'rgba(255,255,255,0.35)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  halo.scale.set(9, 9, 1);
  halo.position.set(site.position.x, groundY + 5.2, site.position.z);
  g.add(halo);

  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.75),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }),
  );
  diamond.position.set(site.position.x, groundY + 5.2, site.position.z);
  diamond.name = 'diamond';
  g.add(diamond);

  const full = { ...site, marker: g, padMat, ringMat, beamMat } as ObjectiveSite;
  return full;
}

function setObjColor(o: ObjectiveSite, color: number, glow: string) {
  o.padMat.color.setHex(color);
  o.ringMat.color.setHex(color);
  o.beamMat.color.setHex(color);
  const halo = o.marker.children[3] as THREE.Sprite;
  const tex = glowTexture(glow.replace(/[\d.]+\)$/, '0.95)'), glow.replace(/[\d.]+\)$/, '0.3)'));
  (halo.material as THREE.SpriteMaterial).map = tex;
  (halo.material as THREE.SpriteMaterial).needsUpdate = true;
  const dia = o.marker.getObjectByName('diamond') as THREE.Mesh;
  (dia.material as THREE.MeshBasicMaterial).color.setHex(color);
}

export function baseLights(map: GameMap) {
  const hemi = new THREE.HemisphereLight(map.hemi.sky, map.hemi.ground, map.hemi.intensity);
  const sun = new THREE.DirectionalLight(map.sun.color, map.sun.intensity);
  sun.position.copy(map.sun.pos);
  sun.castShadow = true;
  const s = map.sun.size;
  sun.shadow.camera.left = -s;
  sun.shadow.camera.right = s;
  sun.shadow.camera.top = s;
  sun.shadow.camera.bottom = -s;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 220;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0007;
  sun.shadow.normalBias = 0.035;
  return [hemi, sun] as const;
}

/* ------------------------------------------------------------------ MAP 1 */
function buildConstructionSite(): GameMap {
  const b = new MapBuilder();
  const map: GameMap = {
    id: 'construction',
    name: 'RIG 7 — CONSTRUCTION SITE',
    desc: 'Unfinished high-rise frames, container yards and scaffold towers. Two capture points: SILO and CRANE.',
    group: b.group,
    colliders: b.colliders,
    minimapWalls: b.minimapWalls,
    spawns: {
      blue: [
        new THREE.Vector3(-40, 0, -8),
        new THREE.Vector3(-40, 0, -4),
        new THREE.Vector3(-41, 0, 0),
        new THREE.Vector3(-40, 0, 4),
        new THREE.Vector3(-40, 0, 8),
        new THREE.Vector3(-38, 0, -11),
        new THREE.Vector3(-38, 0, 11),
      ],
      red: [
        new THREE.Vector3(40, 0, -8),
        new THREE.Vector3(40, 0, -4),
        new THREE.Vector3(41, 0, 0),
        new THREE.Vector3(40, 0, 4),
        new THREE.Vector3(40, 0, 8),
        new THREE.Vector3(38, 0, -11),
        new THREE.Vector3(38, 0, 11),
      ],
    },
    objectives: [],
    bounds: { minX: -46, maxX: 46, minZ: -46, maxZ: 46 },
    fog: { color: 0xb9cbdc, near: 70, far: 260 },
    skyTop: 0x5f8fc6,
    skyBottom: 0xd7e2ea,
    hemi: { sky: 0xa9c8ea, ground: 0x6a6257, intensity: 0.75 },
    sun: { color: 0xfff1d6, intensity: 2.1, pos: new THREE.Vector3(58, 88, 46), size: 62 },
    extraLights: [],
  };

  // ground + apron
  b.addBox(0, -0.5, 0, 96, 1, 96, 'asphalt');
  b.addBox(0, -0.05, 0, 74, 0.1, 60, 'concreteFloor', { collide: false, minimap: false });
  b.wall(-46, -46, 46, -46, 9, 1.4, 'concreteWall');
  b.wall(-46, 46, 46, 46, 9, 1.4, 'concreteWall');
  b.wall(-46, -46, -46, 46, 9, 1.4, 'concreteWall');
  b.wall(46, -46, 46, 46, 9, 1.4, 'concreteWall');

  // skyline backdrop (decorative)
  const skyline: [number, number, number, number, number][] = [
    [-78, 12, -60, 18, 24],
    [-62, 9, -92, 22, 18],
    [-20, 14, -88, 26, 28],
    [30, 11, -86, 20, 22],
    [72, 10, -70, 24, 20],
    [84, 15, -10, 26, 30],
    [80, 8, 40, 20, 16],
    [56, 12, 84, 24, 24],
    [6, 16, 92, 30, 32],
    [-40, 10, 88, 22, 20],
    [-84, 13, 60, 24, 26],
    [-92, 7, -8, 18, 14],
  ];
  for (const [x, h, z, w, d] of skyline) {
    b.addBox(x, h / 2, z, w, h, d, Math.random() > 0.5 ? 'concreteWall' : 'dark', { collide: false, minimap: false });
    for (let i = 1; i < h - 3; i += 3.4) {
      b.addBox(x, i, z + d / 2 + 0.05, w * 0.7, 2.0, 0.1, 'glass', { collide: false, minimap: false });
    }
  }

  // ---------------- STRUCTURE ALPHA (central two storey concrete frame)
  const cols = [-14, -7, 0, 7, 14];
  const rows = [-10, 0, 10];
  for (const cx of cols) {
    for (const cz of rows) {
      b.addBox(cx, 1.65, cz, 0.8, 3.3, 0.8, 'concrete');
      b.addBox(cx, 3.9, cz, 0.8, 0.8, 0.8, 'concretePaint', { collide: false, minimap: false });
    }
  }
  // level 2 slab (cells, stairwells left open)
  const cell = (cx: number, cz: number) => b.addBox(cx, 3.5, cz, 9.4, 0.4, 6.7, 'concrete');
  cell(-9.3, -6.65);
  cell(0, -6.65);
  cell(-9.3, 0);
  cell(0, 0);
  cell(9.3, 0);
  cell(0, 6.65);
  cell(9.3, 6.65);
  // parapets
  b.addBox(-4.7, 4.25, -10, 18.6, 1.1, 0.4, 'concreteWall');
  b.addBox(14, 4.25, 3.35, 0.4, 1.1, 13.3, 'concreteWall');
  b.addBox(4.7, 4.25, 10, 18.6, 1.1, 0.4, 'concreteWall');
  b.addBox(-14, 4.25, -3.35, 0.4, 1.1, 13.3, 'concreteWall');
  b.addBox(4.6, 4.25, -3.3, 0.4, 1.1, 6.7, 'concreteWall');
  b.addBox(9.3, 4.25, -10, 9.4, 1.1, 0.4, 'concreteWall');
  b.addBox(-4.6, 4.25, 3.3, 0.4, 1.1, 6.7, 'concreteWall');
  b.addBox(-9.3, 4.25, 10, 9.4, 1.1, 0.4, 'concreteWall');
  // ground floor walls with doorways
  b.addBox(-8.5, 1.65, -10, 11, 3.3, 0.45, 'concreteWall');
  b.addBox(8.5, 1.65, -10, 11, 3.3, 0.45, 'concreteWall');
  b.addBox(0, 1.65, 10, 16, 3.3, 0.45, 'concreteWall');
  b.addBox(-13, 1.65, 10, 2, 3.3, 0.45, 'concreteWall');
  b.addBox(13, 1.65, 10, 2, 3.3, 0.45, 'concreteWall');
  b.addBox(-14, 1.65, -8, 0.45, 3.3, 4, 'concreteWall');
  b.addBox(-14, 1.65, 4, 0.45, 3.3, 12, 'concreteWall');
  b.addBox(14, 1.65, -4, 0.45, 3.3, 12, 'concreteWall');
  b.addBox(14, 1.65, 8, 0.45, 3.3, 4, 'concreteWall');
  // interior partitions
  b.addBox(-3.5, 1.65, -5.5, 9, 3.3, 0.4, 'concreteWall');
  b.addBox(6.5, 1.65, 5.5, 7, 3.3, 0.4, 'concreteWall');
  // stairs to level 2 (top step lands flush with the slab surface)
  b.stairs(9.3, -3.4, 'z-', 5, 8, 0.4625, 0.82, 'concrete');
  b.addBox(6.6, 1.75, -6.6, 0.25, 3.5, 6.8, 'concreteWall');
  b.addBox(12, 1.75, -6.6, 0.25, 3.5, 6.8, 'concreteWall');
  b.stairs(-9.3, 3.4, 'z+', 5, 8, 0.4625, 0.82, 'concrete');
  b.addBox(-6.6, 1.75, 6.6, 0.25, 3.5, 6.8, 'concreteWall');
  b.addBox(-12, 1.75, 6.6, 0.25, 3.5, 6.8, 'concreteWall');
  // interior cover
  b.barrier(-6, 6, 0.4);
  b.barrier(-2, 6, -0.5);
  b.barrier(6, -6, 0.2);
  b.barrier(2, -6, 0.8);
  b.crateStack(-11, 0, -6);
  b.crateStack(11, 0, 6);
  b.sandbags(0, -1.5, 0);
  b.sandbags(-1, 1.5, 0.4);

  // ---------------- STRUCTURE BETA (west two level shell with deck)
  b.addBox(-27.5, 2.1, -24, 9, 0.4, 12, 'concrete');
  b.addBox(-28.5, 2.35, -30.2, 9.6, 0.25, 0.3, 'concretePaint', { collide: false, minimap: false });
  b.addBox(-28.5, 2.35, -17.8, 9.6, 0.25, 0.3, 'concretePaint', { collide: false, minimap: false });
  b.wall(-34, -30, -20, -30, 4.2, 0.45, 'concreteWall');
  b.wall(-20, -30, -20, -18, 4.2, 0.45, 'concreteWall');
  b.wall(-34, -18, -20, -18, 4.2, 0.45, 'concreteWall');
  b.wall(-34, -30, -34, -18, 4.2, 0.45, 'concreteWall');
  b.addBox(-22, 2.1, -24, 0.45, 4.2, 6, 'concreteWall');
  b.stairs(-21.5, -19.4, 'z-', 3, 6, 0.3833, 0.7, 'concrete');
  b.crateStack(-31, 2.2, -27);
  b.crateStack(-27.5, 2.2, -21);
  b.barrier(-31, -21, 0.3);
  b.drum(-24.5, -28);

  // ---------------- STRUCTURE GAMMA (east steel frame + deck)
  for (const cx of [22, 28, 34]) {
    for (const cz of [18, 26]) {
      b.addBox(cx, 1.7, cz, 0.6, 3.4, 0.6, 'steelDark');
    }
  }
  b.addBox(28, 3.5, 22, 13.4, 0.3, 9.4, 'hazard');
  b.addBox(28, 4.1, 17.3, 13.4, 1.0, 0.3, 'paintYellow', { minimap: false });
  b.addBox(28, 4.1, 26.7, 13.4, 1.0, 0.3, 'paintYellow', { minimap: false });
  b.stairs(14.55, 22, 'x+', 4, 9, 0.4056, 0.75, 'steelDark');
  b.crateStack(30, 3.65, 24);
  b.drum(24, 20, 3.65);

  // scaffold towers with access stairs
  b.scaffoldTower(20, 14, 5, 5, 2, 1.8);
  b.stairs(14, 14, 'x+', 3, 10, 0.36, 0.7, 'steelDark');
  b.scaffoldTower(-22, 18, 5, 5, 2, 1.8);
  b.stairs(-14, 18, 'x-', 3, 10, 0.36, 0.7, 'steelDark');

  // containers
  b.container(-4, 0, 27, 'x', 'blue');
  b.container(4, 0, 27, 'x', 'red');
  b.container(-22, 0, 30, 'x', 'grey');
  b.container(28, 0, -26, 'x', 'grey');
  b.container(20, 0, -32, 'x', 'red');
  b.container(-30, 0, 8, 'z', 'blue');
  b.container(30, 0, 6, 'z', 'red');
  b.container(-16, 0, -30, 'x', 'grey');
  b.container(-16, 2.5, -30, 'x', 'blue');
  b.container(-33, 0, -12, 'z', 'blue');
  b.container(33, 0, 12, 'z', 'red');
  b.container(0, 0, -34, 'x', 'grey');

  // scatter cover
  b.crateStack(12, 0, 30);
  b.crateStack(-12, 0, -22);
  b.crateStack(30, 0, -8);
  b.crateStack(-8, 0, 34);
  b.crateStack(8, 0, -28);
  b.crateStack(-36, 0, 22);
  b.crateStack(36, 0, -22);
  b.barrier(-14, 26, 0.2, 'yellow');
  b.barrier(-19.5, 23.5, 1.4, 'yellow');
  b.barrier(10, -26, 0.4, 'yellow');
  b.barrier(22, -20, 1.2, 'yellow');
  b.barrier(-24, 0, 0.5);
  b.barrier(24, 0, 0.5);
  b.barrier(0, 20, 1.6);
  b.barrier(0, -20, 1.6);
  b.sandbags(-14, 30, 0);
  b.sandbags(16, -30, 0.2);
  b.sandbags(0, 12, 1.5);
  b.sandbags(0, -12, 1.5);
  b.sandbags(-30, -2, 0.9);
  b.sandbags(30, 2, 0.9);

  // industrial equipment
  b.addBox(34, 0.9, 8, 2.8, 1.8, 1.6, 'dark');
  b.add(new THREE.CylinderGeometry(0.16, 0.16, 1.6, 10), 'rust', 34.6, 2.5, 8, { collide: false });
  b.addBox(35, 0.6, 8, 2.4, 0.25, 1.4, 'paintOrange', { collide: false, minimap: false });
  b.add(new THREE.CylinderGeometry(1.5, 1.1, 2.6, 14), 'paintOrange', -30, 1.6, 28);
  b.add(new THREE.CylinderGeometry(0.5, 0.5, 3.4, 10), 'steelDark', -33.2, 2.0, 28, { collide: false, minimap: false });
  b.addBox(-38, 0.9, 16, 3.6, 1.8, 2.0, 'rust');
  b.addBox(-38, 1.9, 16, 3.7, 0.15, 2.1, 'dark', { collide: false, minimap: false });
  b.add(new THREE.TorusGeometry(1.4, 0.28, 8, 20), 'dark', -3, 0.35, 34, { collide: false });
  b.add(new THREE.TorusGeometry(1.0, 0.24, 8, 20), 'dark', 6, 0.3, -34, { collide: false });
  for (let i = 0; i < 8; i++) {
    b.addBox(-20 + i * 5.4, 0.09, -34 + (i % 2) * 5, 1.3, 0.18, 1.3, 'wood', { collide: false, minimap: false });
  }
  for (let i = 0; i < 22; i++) {
    b.cone(-38 + Math.random() * 76, -38 + Math.random() * 76);
  }

  // crane (decorative above, solid base)
  b.addBox(42, 1.2, -42, 3.4, 2.4, 3.4, 'concrete');
  for (const [lx, lz] of [
    [-1.2, -1.2],
    [1.2, -1.2],
    [-1.2, 1.2],
    [1.2, 1.2],
  ] as const) {
    b.addBox(42 + lx, 13, -42 + lz, 0.35, 21, 0.35, 'paintOrange', { collide: false, minimap: false });
  }
  for (let i = 0; i < 6; i++) {
    b.addBox(42, 4 + i * 3.6, -42, 2.8, 0.28, 2.8, 'paintOrange', { collide: false, minimap: false });
  }
  b.addBox(30, 24, -42, 26, 1.0, 1.0, 'paintOrange', { collide: false, minimap: false });
  b.addBox(46, 24, -42, 4, 1.0, 1.0, 'dark', { collide: false, minimap: false });
  b.addBox(42, 24, -42, 1.6, 2.2, 1.6, 'dark', { collide: false, minimap: false });
  b.add(new THREE.CylinderGeometry(0.06, 0.06, 10, 6), 'dark', 32, 18.5, -42, { collide: false, minimap: false });
  b.addBox(32, 12.6, -42, 1.6, 1.2, 1.6, 'dark', { collide: false, minimap: false });

  const siteA = makeObjective({
    id: 'A',
    name: 'SILO PAD',
    position: new THREE.Vector3(-14, 0, 20),
    radius: 5,
    owner: 'none',
    progress: 0,
  });
  const siteB = makeObjective({
    id: 'B',
    name: 'CRANE PAD',
    position: new THREE.Vector3(16, 0, -20),
    radius: 5,
    owner: 'none',
    progress: 0,
  });
  map.objectives = [siteA, siteB];
  const built = b.finalize();
  map.group = new THREE.Group();
  map.group.add(makeSky(map.skyTop, map.skyBottom), built, siteA.marker, siteB.marker);
  map.minimapWalls = map.minimapWalls.filter((w) => Math.abs(w.x) < 45 && Math.abs(w.z) < 45);
  return map;
}

/* ------------------------------------------------------------------ MAP 2 */
function buildWarehouse(): GameMap {
  const b = new MapBuilder();
  const map: GameMap = {
    id: 'warehouse',
    name: 'DEPOT 12 — WAREHOUSE',
    desc: 'Enclosed storage depot with container aisles, elevated walkways and tight choke points. Two capture points: DECK and RACKS.',
    group: b.group,
    colliders: b.colliders,
    minimapWalls: b.minimapWalls,
    spawns: {
      blue: [
        new THREE.Vector3(-33, 0, 14),
        new THREE.Vector3(-33, 0, 17),
        new THREE.Vector3(-33, 0, 20),
        new THREE.Vector3(-33, 0, 23),
        new THREE.Vector3(-31, 0, 12),
        new THREE.Vector3(-31, 0, 23),
      ],
      red: [
        new THREE.Vector3(33, 0, -14),
        new THREE.Vector3(33, 0, -17),
        new THREE.Vector3(33, 0, -20),
        new THREE.Vector3(33, 0, -23),
        new THREE.Vector3(31, 0, -12),
        new THREE.Vector3(31, 0, -23),
      ],
    },
    objectives: [],
    bounds: { minX: -35, maxX: 35, minZ: -26, maxZ: 26 },
    fog: { color: 0x14181e, near: 30, far: 150 },
    skyTop: 0x1a2028,
    skyBottom: 0x3a4450,
    hemi: { sky: 0x8ea6bd, ground: 0x22262c, intensity: 0.5 },
    sun: { color: 0xdbe8ff, intensity: 1.35, pos: new THREE.Vector3(14, 70, -18), size: 46 },
    extraLights: [
      { color: 0xffe2b0, pos: new THREE.Vector3(-18, 8.6, -14), intensity: 55, distance: 34 },
      { color: 0xffe2b0, pos: new THREE.Vector3(18, 8.6, 14), intensity: 55, distance: 34 },
      { color: 0xd6e6ff, pos: new THREE.Vector3(-20, 8.6, 12), intensity: 45, distance: 30 },
      { color: 0xd6e6ff, pos: new THREE.Vector3(20, 8.6, -12), intensity: 45, distance: 30 },
      { color: 0xffd9a0, pos: new THREE.Vector3(0, 8.8, 0), intensity: 50, distance: 30 },
    ],
  };

  b.addBox(0, -0.5, 0, 72, 1, 54, 'concreteFloor');
  b.addBox(0, -0.05, 0, 30, 0.1, 34, 'hazard', { collide: false, minimap: false });
  b.wall(-35, -26, 35, -26, 12, 1.2, 'concreteWall');
  b.wall(-35, 26, 35, 26, 12, 1.2, 'concreteWall');
  b.wall(-35, -26, -35, 26, 12, 1.2, 'concreteWall');
  b.wall(35, -26, 35, 26, 12, 1.2, 'concreteWall');
  // clerestory glazing
  for (let x = -32; x <= 32; x += 8) {
    b.addBox(x, 9.8, -25.3, 6, 2.6, 0.2, 'glass', { collide: false, minimap: false });
    b.addBox(x, 9.8, 25.3, 6, 2.6, 0.2, 'glass', { collide: false, minimap: false });
  }
  for (let z = -22; z <= 22; z += 8) {
    b.addBox(-34.7, 9.8, z, 0.2, 2.6, 6, 'glass', { collide: false, minimap: false });
    b.addBox(34.7, 9.8, z, 0.2, 2.6, 6, 'glass', { collide: false, minimap: false });
  }
  // roof structure
  for (let z = -24; z <= 24; z += 6) {
    b.addBox(0, 10.8, z, 70, 0.5, 0.45, 'steelDark', { collide: false, minimap: false });
  }
  for (let x = -30; x <= 30; x += 10) {
    b.addBox(x, 10.8, 0, 0.45, 0.5, 52, 'steelDark', { collide: false, minimap: false });
  }
  // hanging lamps
  for (const l of map.extraLights) {
    b.add(new THREE.CylinderGeometry(0.55, 0.75, 0.5, 12), 'dark', l.pos.x, l.pos.y + 0.4, l.pos.z, {
      collide: false,
    });
    b.add(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 12), 'light', l.pos.x, l.pos.y + 0.12, l.pos.z, {
      collide: false,
    });
    b.addBox(l.pos.x, 10.4, l.pos.z, 0.12, 1.0, 0.12, 'dark', { collide: false, minimap: false });
  }

  // columns
  for (const cx of [-12, 12]) {
    for (const cz of [-18, -9, 0, 9, 18]) {
      b.addBox(cx, 5.4, cz, 0.7, 10.8, 0.7, 'steelDark');
    }
  }

  // bay dividing walls with doorways
  b.wall(-14, -26, -14, -7, 6.5, 0.5, 'concreteWall');
  b.wall(-14, -2, -14, 6, 6.5, 0.5, 'concreteWall');
  b.wall(-14, 11, -14, 26, 6.5, 0.5, 'concreteWall');
  b.wall(14, -26, 14, -12, 6.5, 0.5, 'concreteWall');
  b.wall(14, -7, 14, 2, 6.5, 0.5, 'concreteWall');
  b.wall(14, 7, 14, 26, 6.5, 0.5, 'concreteWall');

  // main hall elevated walkway
  b.addBox(0, 3.4, -14, 20, 0.25, 4.4, 'hazard');
  b.addBox(0, 4.15, -11.8, 20, 1.0, 0.12, 'paintYellow', { minimap: false });
  b.addBox(0, 4.15, -16.2, 20, 1.0, 0.12, 'paintYellow', { minimap: false });
  b.addBox(-10, 4.15, -14, 0.12, 1.0, 4.4, 'paintYellow', { minimap: false });
  b.addBox(10, 4.15, -14, 0.12, 1.0, 4.4, 'paintYellow', { minimap: false });
  b.addBox(0, 3.3, -11.75, 20, 0.15, 0.15, 'steelDark', { collide: false, minimap: false });
  b.stairs(16.3, -14, 'x-', 3.4, 9, 0.38, 0.7, 'steelDark');
  b.stairs(-16.3, -14, 'x+', 3.4, 9, 0.38, 0.7, 'steelDark');

  // east bay walkway
  b.addBox(24, 3.4, 6, 8, 0.25, 7, 'hazard');
  b.addBox(24, 4.15, 2.5, 8, 1.0, 0.12, 'paintYellow', { minimap: false });
  b.addBox(24, 4.15, 9.5, 8, 1.0, 0.12, 'paintYellow', { minimap: false });
  b.stairs(24, 15.8, 'z-', 3.4, 9, 0.3922, 0.7, 'steelDark');

  // west bay containers
  b.container(-25, 0, -16, 'x', 'blue');
  b.container(-25, 2.5, -16, 'x', 'grey');
  b.container(-31, 0, -14, 'x', 'red');
  b.container(-19, 0, -8, 'x', 'grey');
  b.container(-31, 0, 6, 'x', 'blue');
  b.container(-25, 0, 14, 'x', 'grey');
  b.container(-25, 0, 20, 'x', 'red');
  b.container(-19, 0, 20, 'x', 'blue');
  // east bay containers
  b.container(20, 0, -18, 'x', 'red');
  b.container(27, 0, -18, 'x', 'grey');
  b.container(24, 0, -8, 'x', 'blue');
  b.container(30, 0, -4, 'x', 'grey');
  b.container(30, 0, 14, 'x', 'blue');
  b.container(20, 0, 18, 'x', 'grey');
  // north corridor containers
  b.container(-6, 0, -22, 'x', 'red');
  b.container(6, 0, -22, 'x', 'grey');
  b.container(0, 0, 22, 'x', 'blue');

  // pallet racking (east bay)
  for (const x of [18, 23, 28]) {
    for (let i = 0; i < 3; i++) {
      b.addBox(x, 0.9 + i * 1.4, -2 + 0, 0.12, 0.14, 5, 'paintOrange', { collide: i === 0, minimap: false });
    }
    b.addBox(x - 1.6, 2.4, 0.5, 0.14, 4.6, 0.14, 'paintOrange', { collide: false, minimap: false });
    b.addBox(x + 1.6, 2.4, 0.5, 0.14, 4.6, 0.14, 'paintOrange', { collide: false, minimap: false });
    b.addBox(x, 1.0, 0.5, 3.4, 0.16, 5, 'steelDark', { collide: false, minimap: false });
    b.addBox(x, 2.4, 0.5, 3.4, 0.16, 5, 'steelDark', { collide: false, minimap: false });
    b.addBox(x - 1.0, 1.6, 0.5, 1.8, 1.0, 2.0, 'wood', { collide: false, minimap: false });
    b.addBox(x + 1.0, 3.0, 0.5, 1.8, 1.0, 2.0, 'wood', { collide: false, minimap: false });
  }

  // central hall cover
  b.crateStack(-7, 0, 4);
  b.crateStack(7, 0, -4);
  b.crateStack(-7, 0, -4);
  b.crateStack(7, 0, 4);
  b.crateStack(0, 0, 9);
  b.crateStack(0, 0, -9);
  b.sandbags(-4, 0, 0.2);
  b.sandbags(4, 0, -0.2);
  b.sandbags(0, 4, 1.5);
  b.sandbags(0, -4, 1.5);
  b.barrier(-10, 0, 0.6);
  b.barrier(10, 0, 0.6);
  b.barrier(0, 12, 1.5, 'yellow');
  b.barrier(0, -12, 1.5, 'yellow');

  // west bay cover + objective B surroundings
  b.crateStack(-26, 0, 6);
  b.crateStack(-18, 0, 10);
  b.crateStack(-30, 0, -20);
  b.sandbags(-24, -7, 0);
  b.sandbags(-24, 7, 0.3);
  b.barrier(-19, 0, 0.3);
  b.barrier(-29, 0, 0.3);
  for (let i = 0; i < 6; i++) b.drum(-27 + i * 1.1, 8, 0, i % 2 ? 'paintYellow' : 'paintOrange');
  b.drum(-14.5, -4.5);
  b.drum(-14.5, 8);

  // east bay cover
  b.crateStack(24, 0, -12);
  b.crateStack(30, 0, 8);
  b.crateStack(18, 0, 12);
  b.sandbags(20, 2, 0.4);
  b.barrier(30, 0, 1.2);
  for (let i = 0; i < 5; i++) b.drum(16 + i * 1.2, -14, 0, 'paintYellow');

  // machinery + misc
  b.addBox(-8, 0.9, 18, 3.2, 1.8, 2.2, 'dark');
  b.addBox(-8, 1.9, 18, 3.3, 0.2, 2.3, 'paintOrange', { collide: false, minimap: false });
  b.addBox(9, 0.8, 20, 2.4, 1.6, 3.2, 'dark');
  b.add(new THREE.CylinderGeometry(0.8, 0.8, 2.6, 14), 'steelDark', -20, 1.4, -20, { collide: false });
  b.addBox(-24, 5.0, -14, 12, 0.12, 0.12, 'steelDark', { collide: false, minimap: false });
  for (let i = 0; i < 16; i++) {
    b.addBox(-32 + Math.random() * 64, 0.09, -24 + Math.random() * 48, 1.3, 0.18, 1.3, 'wood', {
      collide: false,
      minimap: false,
    });
  }
  for (let i = 0; i < 14; i++) {
    b.cone(-30 + Math.random() * 60, -22 + Math.random() * 44);
  }

  const siteA = makeObjective({
    id: 'A',
    name: 'DECK FLOOR',
    position: new THREE.Vector3(0, 0, 0),
    radius: 4.5,
    owner: 'none',
    progress: 0,
  });
  const siteB = makeObjective({
    id: 'B',
    name: 'RACK AISLE',
    position: new THREE.Vector3(-24, 0, 0),
    radius: 4.5,
    owner: 'none',
    progress: 0,
  });
  map.objectives = [siteA, siteB];
  const built = b.finalize();
  map.group = new THREE.Group();
  map.group.add(makeSky(map.skyTop, map.skyBottom), built, siteA.marker, siteB.marker);
  return map;
}

function finishRuinedMap(map: GameMap, b: MapBuilder, sites: ObjectiveSite[]): GameMap {
  map.objectives = sites;
  const built = b.finalize();
  map.group = new THREE.Group();
  map.group.add(makeSky(map.skyTop, map.skyBottom), built, ...sites.map((site) => site.marker));
  return map;
}

function addRubbleField(b: MapBuilder, cx: number, cz: number, count: number, spreadX: number, spreadZ: number) {
  for (let i = 0; i < count; i++) {
    const w = 0.25 + Math.random() * 0.85;
    const h = 0.08 + Math.random() * 0.18;
    const d = 0.2 + Math.random() * 0.65;
    b.addBox(
      cx + (Math.random() - 0.5) * spreadX,
      h / 2,
      cz + (Math.random() - 0.5) * spreadZ,
      w,
      h,
      d,
      Math.random() < 0.55 ? 'brick' : 'concrete',
      { collide: false, minimap: false, rotY: Math.random() * Math.PI },
    );
  }
}

function addWreckedCar(b: MapBuilder, x: number, z: number) {
  b.addBox(x, 0.57, z, 3.8, 0.82, 1.85, 'rust', { rotY: -0.08 });
  b.addBox(x - 0.12, 1.15, z, 2.15, 0.55, 1.38, 'dark', { collide: false, minimap: false, rotY: -0.08 });
  b.addBox(x - 0.12, 1.17, z - 0.72, 1.3, 0.4, 0.035, 'glass', { collide: false, minimap: false, rotY: -0.08 });
  b.addBox(x - 0.12, 1.17, z + 0.72, 1.3, 0.4, 0.035, 'glass', { collide: false, minimap: false, rotY: -0.08 });
  for (const dx of [-1.2, 1.2]) {
    for (const dz of [-0.86, 0.86]) {
      const wheel = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12);
      wheel.rotateZ(Math.PI / 2);
      b.add(wheel, 'dark', x + dx, 0.35, z + dz, { collide: false, minimap: false });
    }
  }
}

function buildAbandonedApartments(): GameMap {
  const b = new MapBuilder();
  const map: GameMap = {
    id: 'apartments',
    name: 'THE SUNKEN BLOCK',
    desc: 'A bombed-out apartment block with exposed brick, broken floors and a rubble-choked courtyard.',
    group: b.group,
    colliders: b.colliders,
    minimapWalls: b.minimapWalls,
    spawns: {
      blue: [-10, -6, -2, 2, 6, 10].map((z) => new THREE.Vector3(-34, 0, z)),
      red: [-10, -6, -2, 2, 6, 10].map((z) => new THREE.Vector3(34, 0, z)),
    },
    objectives: [],
    bounds: { minX: -38, maxX: 38, minZ: -34, maxZ: 34 },
    fog: { color: 0x77756f, near: 54, far: 190 },
    skyTop: 0x46525b,
    skyBottom: 0xc3a88a,
    hemi: { sky: 0xa6b8bf, ground: 0x4c4035, intensity: 0.72 },
    sun: { color: 0xffd4a0, intensity: 1.65, pos: new THREE.Vector3(-42, 68, 32), size: 54 },
    extraLights: [
      { color: 0xffad6b, pos: new THREE.Vector3(-12, 3.1, -8), intensity: 28, distance: 19 },
      { color: 0x9ac4d6, pos: new THREE.Vector3(13, 3.4, 10), intensity: 24, distance: 17 },
      { color: 0xff7c4f, pos: new THREE.Vector3(2, 5.2, -11), intensity: 18, distance: 13 },
    ],
  };

  b.addBox(0, -0.5, 0, 76, 1, 68, 'asphalt');
  b.addBox(0, -0.035, 0, 48, 0.07, 36, 'concreteFloor', { collide: false, minimap: false });
  b.wall(-38, -34, 38, -34, 8, 1, 'concreteWall');
  b.wall(-38, 34, 38, 34, 8, 1, 'concreteWall');
  b.wall(-38, -34, -38, 34, 8, 1, 'concreteWall');
  b.wall(38, -34, 38, 34, 8, 1, 'concreteWall');

  // Broken exterior shell with open doorways and missing wall sections.
  for (const [x, w] of [[-19, 5], [-10, 9], [3, 9], [16, 8]] as const) {
    b.addBox(x, 2.05, -16, w, 4.1, 0.65, 'brick');
    b.addBox(x, 4.55, -16, w, 0.7, 0.65, 'plaster', { collide: false, minimap: false });
  }
  for (const [x, w] of [[-19, 8], [-7, 8], [5, 8], [17, 6]] as const) {
    b.addBox(x, 2.05, 16, w, 4.1, 0.65, 'plaster');
  }
  for (const [z, d] of [[-12, 8], [0, 8], [12, 8]] as const) {
    b.addBox(-22, 2.05, z, 0.65, 4.1, d, 'brick');
    b.addBox(22, 2.05, z, 0.65, 4.1, d, 'brick');
  }
  for (const x of [-21.5, -7, 7, 21.5]) {
    b.addBox(x, 2.5, -15.6, 0.8, 5, 0.8, 'concrete');
    b.addBox(x, 2.5, 15.6, 0.8, 5, 0.8, 'concrete');
  }

  // Apartment partitions, a partly standing second floor and accessible stairs.
  b.addBox(-7.2, 1.7, -10, 0.35, 3.4, 10, 'plaster');
  b.addBox(-7.2, 1.7, 6, 0.35, 3.4, 10, 'brick');
  b.addBox(7.5, 1.7, -11, 0.35, 3.4, 8, 'plaster');
  b.addBox(7.5, 1.7, 5.5, 0.35, 3.4, 9, 'brick');
  b.addBox(-1, 1.7, -3.2, 12, 3.4, 0.35, 'brick');
  b.addBox(-12, 3.35, -5, 19, 0.35, 21, 'concreteFloor');
  b.addBox(13, 3.35, 10, 16, 0.35, 12, 'concreteFloor');
  b.addBox(-11, 3.75, -15.6, 18, 0.55, 0.45, 'brick');
  b.addBox(12.5, 3.75, 15.7, 17, 0.55, 0.45, 'plaster');
  b.stairs(12, -1.5, 'z+', 3.8, 10, 0.32, 0.82, 'concrete');
  b.addBox(10.1, 1.75, -1.5, 0.24, 3.5, 8.5, 'brick', { minimap: false });

  // Exposed beams, bent rebar and boarded openings.
  for (const [x, z, length, angle] of [
    [-18, -15.2, 8, 0.08],
    [18, 15.2, 7, -0.1],
    [-4, 2, 11, 0.04],
  ] as const) {
    const beam = new THREE.BoxGeometry(length, 0.22, 0.28);
    beam.rotateZ(angle);
    b.add(beam, 'rust', x, 4.3, z, { collide: false, minimap: false });
  }
  for (const [x, z] of [[-14, -16.35], [5, -16.35], [18, 16.35], [-22.35, 9], [22.35, -8]] as const) {
    b.addBox(x, 2.4, z, 2.4, 0.15, 0.1, 'wood', { collide: false, minimap: false, rotY: 0.12 });
    b.addBox(x + 0.7, 2.9, z, 0.1, 1.1, 0.1, 'rust', { collide: false, minimap: false });
  }
  for (let i = 0; i < 9; i++) {
    const rebar = new THREE.CylinderGeometry(0.035, 0.035, 2.4 + Math.random() * 1.2, 6);
    rebar.rotateZ((Math.random() - 0.5) * 0.65);
    b.add(rebar, 'rust', -21 + i * 5.2, 2.8 + Math.random() * 0.5, -15.4, { collide: false, minimap: false });
  }

  // Furniture and safe cover make rooms readable without closing the combat lanes.
  for (const [x, z] of [[-15, -8], [-15, 8], [15, -8], [15, 8]] as const) {
    b.addBox(x, 0.62, z, 2.4, 0.22, 1.25, 'wood', { collide: false, minimap: false });
    b.addBox(x - 0.72, 0.3, z - 0.36, 0.12, 0.62, 0.12, 'rust', { collide: false, minimap: false });
    b.addBox(x + 0.72, 0.3, z - 0.36, 0.12, 0.62, 0.12, 'rust', { collide: false, minimap: false });
    b.addBox(x - 0.72, 0.3, z + 0.36, 0.12, 0.62, 0.12, 'rust', { collide: false, minimap: false });
    b.addBox(x + 0.72, 0.3, z + 0.36, 0.12, 0.62, 0.12, 'rust', { collide: false, minimap: false });
  }
  b.addBox(0, 0.65, 1, 3.6, 1.3, 1.1, 'dark');
  b.addBox(0, 1.35, 1, 3.8, 0.12, 1.25, 'wood', { collide: false, minimap: false });
  b.crateStack(-3, 0, 11);
  b.crateStack(4, 0, -11);
  b.barrier(-1, -1, 0.1);
  addWreckedCar(b, -28, 20);
  addWreckedCar(b, 28, -20);
  addRubbleField(b, -23, -22, 20, 10, 7);
  addRubbleField(b, 22, 22, 18, 10, 7);
  addRubbleField(b, 0, 22, 14, 14, 6);

  const sites = [
    makeObjective({ id: 'A', name: 'COURTYARD', position: new THREE.Vector3(0, 0, 10), radius: 4.5, owner: 'none', progress: 0 }),
    makeObjective({ id: 'B', name: 'COLLAPSED WING', position: new THREE.Vector3(0, 0, -11), radius: 4.5, owner: 'none', progress: 0 }),
  ];
  return finishRuinedMap(map, b, sites);
}

function buildAbandonedHospital(): GameMap {
  const b = new MapBuilder();
  const map: GameMap = {
    id: 'hospital',
    name: 'SAINT MERCY',
    desc: 'A derelict hospital with patient wards, a damaged atrium and collapsed corridors.',
    group: b.group,
    colliders: b.colliders,
    minimapWalls: b.minimapWalls,
    spawns: {
      blue: [-10, -6, -2, 2, 6, 10].map((z) => new THREE.Vector3(-36, 0, z)),
      red: [-10, -6, -2, 2, 6, 10].map((z) => new THREE.Vector3(36, 0, z)),
    },
    objectives: [],
    bounds: { minX: -40, maxX: 40, minZ: -34, maxZ: 34 },
    fog: { color: 0x545e5d, near: 48, far: 180 },
    skyTop: 0x26373b,
    skyBottom: 0xb9a892,
    hemi: { sky: 0xa3b7b7, ground: 0x35312d, intensity: 0.62 },
    sun: { color: 0xcad4c4, intensity: 1.35, pos: new THREE.Vector3(40, 62, -24), size: 52 },
    extraLights: [
      { color: 0xc7e4dd, pos: new THREE.Vector3(-14, 3.5, 7), intensity: 30, distance: 19 },
      { color: 0xffb36e, pos: new THREE.Vector3(14, 3.2, -8), intensity: 27, distance: 18 },
      { color: 0xe75a43, pos: new THREE.Vector3(1, 5.1, 0), intensity: 16, distance: 14 },
      { color: 0x9ebbd4, pos: new THREE.Vector3(-3, 7, -13), intensity: 20, distance: 20 },
    ],
  };

  b.addBox(0, -0.5, 0, 80, 1, 68, 'asphalt');
  b.addBox(0, -0.04, 0, 54, 0.08, 40, 'concreteFloor', { collide: false, minimap: false });
  b.wall(-40, -34, 40, -34, 8, 1, 'concreteWall');
  b.wall(-40, 34, 40, 34, 8, 1, 'concreteWall');
  b.wall(-40, -34, -40, 34, 8, 1, 'concreteWall');
  b.wall(40, -34, 40, 34, 8, 1, 'concreteWall');

  // Hospital facade, separated wards and the wide central atrium.
  for (const [x, w] of [[-22, 8], [-10, 9], [3, 10], [18, 8]] as const) {
    b.addBox(x, 2.25, -19, w, 4.5, 0.7, 'plaster');
    b.addBox(x, 2.25, 19, w, 4.5, 0.7, 'brick');
  }
  for (const [z, d] of [[-14, 9], [0, 9], [14, 9]] as const) {
    b.addBox(-27, 2.25, z, 0.7, 4.5, d, 'brick');
    b.addBox(27, 2.25, z, 0.7, 4.5, d, 'plaster');
  }
  for (const x of [-26.5, -13, 0, 13, 26.5]) {
    b.addBox(x, 2.7, -18.5, 0.9, 5.4, 0.9, 'concrete');
    b.addBox(x, 2.7, 18.5, 0.9, 5.4, 0.9, 'concrete');
  }
  b.addBox(-17, 1.8, -9, 0.35, 3.6, 18, 'plaster');
  b.addBox(17, 1.8, -10, 0.35, 3.6, 14, 'brick');
  b.addBox(-8, 1.8, 4, 18, 3.6, 0.35, 'plaster');
  b.addBox(9, 1.8, -3, 16, 3.6, 0.35, 'plaster');
  b.addBox(0, 3.25, -4, 37, 0.35, 25, 'concreteFloor');
  b.addBox(-20, 3.25, 12, 10, 0.35, 10, 'concreteFloor');
  b.addBox(-18, 3.7, -17.5, 18, 0.45, 0.4, 'brick');
  b.addBox(18, 3.7, 17.5, 18, 0.45, 0.4, 'plaster');
  b.stairs(-19.5, -2, 'z+', 3.8, 10, 0.31, 0.8, 'concrete');
  b.addBox(-17.4, 1.7, -2, 0.24, 3.4, 8, 'brick', { minimap: false });

  // Broken ward windows, fallen ceiling sections and exposed service pipes.
  for (const [x, z] of [[-18, -19.4], [-4, -19.4], [12, 19.4], [24, 19.4]] as const) {
    b.addBox(x, 2.6, z, 3.5, 1.25, 0.09, 'glass', { collide: false, minimap: false });
    b.addBox(x, 1.85, z + (z < 0 ? 0.1 : -0.1), 4.1, 0.12, 0.12, 'rust', { collide: false, minimap: false });
  }
  for (const [x, z, size, angle] of [
    [8, 2, 8, -0.18],
    [22, -9, 6, 0.14],
    [-2, 15, 7, 0.22],
  ] as const) {
    const slab = new THREE.BoxGeometry(size, 0.28, 3.2);
    slab.rotateZ(angle);
    b.add(slab, 'concrete', x, 2.8, z, { collide: false, minimap: false });
  }
  for (let i = 0; i < 7; i++) {
    const pipe = new THREE.CylinderGeometry(0.055, 0.055, 7 + Math.random() * 2, 8);
    pipe.rotateZ(Math.PI / 2);
    b.add(pipe, 'rust', -21 + i * 6.5, 5.4, -17.4, { collide: false, minimap: false });
  }

  // Abandoned beds, privacy screens, desks and overturned waiting-room furniture.
  for (const [x, z] of [[-23, -10], [-23, 1], [-11, -13], [22, -10], [22, 1], [11, 14]] as const) {
    b.addBox(x, 0.62, z, 2.6, 0.2, 1.15, 'concretePaint', { collide: false, minimap: false });
    b.addBox(x - 0.85, 0.33, z - 0.34, 0.11, 0.6, 0.11, 'steelDark', { collide: false, minimap: false });
    b.addBox(x + 0.85, 0.33, z - 0.34, 0.11, 0.6, 0.11, 'steelDark', { collide: false, minimap: false });
    b.addBox(x - 0.85, 0.33, z + 0.34, 0.11, 0.6, 0.11, 'steelDark', { collide: false, minimap: false });
    b.addBox(x + 0.85, 0.33, z + 0.34, 0.11, 0.6, 0.11, 'steelDark', { collide: false, minimap: false });
    b.addBox(x - 0.95, 1.05, z, 0.18, 0.72, 1.25, 'plaster', { collide: false, minimap: false });
  }
  for (const x of [-6, 0, 6]) {
    b.addBox(x, 0.5, 0, 2.1, 1, 0.8, 'wood');
    b.addBox(x, 1.05, 0, 2.2, 0.12, 0.9, 'dark', { collide: false, minimap: false });
  }
  b.addBox(0, 1.35, 17, 7, 2.7, 0.55, 'dark');
  b.addBox(0, 2.75, 17, 7.2, 0.15, 0.75, 'rust', { collide: false, minimap: false });
  b.crateStack(7, 0, 11);
  b.crateStack(-7, 0, -11);
  b.barrier(2, -13, 0.1);
  addWreckedCar(b, 31, -23);
  addRubbleField(b, -29, 22, 22, 12, 8);
  addRubbleField(b, 28, 22, 16, 10, 7);
  addRubbleField(b, 0, -24, 16, 18, 6);

  const sites = [
    makeObjective({ id: 'A', name: 'NORTH WARD', position: new THREE.Vector3(-22, 0, 0), radius: 4.5, owner: 'none', progress: 0 }),
    makeObjective({ id: 'B', name: 'EMERGENCY ATRIUM', position: new THREE.Vector3(22, 0, 0), radius: 4.5, owner: 'none', progress: 0 }),
  ];
  return finishRuinedMap(map, b, sites);
}

function makeStationBoard(title: string, lines: string[], width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#071a36';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#d7a94b';
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.fillStyle = '#f6c95d';
  ctx.font = 'bold 62px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, canvas.width / 2, 82);
  ctx.fillStyle = '#e7f2ff';
  ctx.font = 'bold 38px sans-serif';
  lines.forEach((line, index) => ctx.fillText(line, canvas.width / 2, 152 + index * 64));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, toneMapped: false }),
  );
}

let stationModelPromise: Promise<THREE.Group> | null = null;
let graveyardModel: THREE.Group | null = null;
let graveyardModelPromise: Promise<THREE.Group> | null = null;
const graveyardProgressListeners = new Set<(loaded: number, total: number) => void>();

export function preloadGraveyardModel(onProgress?: (loaded: number, total: number) => void): Promise<THREE.Group> {
  if (graveyardModel) {
    onProgress?.(1, 1);
    return Promise.resolve(graveyardModel);
  }
  if (onProgress) graveyardProgressListeners.add(onProgress);
  if (!graveyardModelPromise) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const request = new Promise<THREE.Group>((resolve, reject) => {
      loader.load(
        '/assets/models/graveyard-tactical-arena.glb',
        (gltf) => {
          graveyardModel = gltf.scene;
          resolve(gltf.scene);
        },
        (event) => {
          for (const listener of graveyardProgressListeners) listener(event.loaded, event.total);
        },
        (error: unknown) => {
          reject(error instanceof Error ? error : new Error('The graveyard environment could not be loaded.'));
        },
      );
    });
    graveyardModelPromise = request;
    void request.catch(() => {
      if (graveyardModelPromise === request) graveyardModelPromise = null;
    });
  }
  return graveyardModelPromise.finally(() => {
    if (onProgress) graveyardProgressListeners.delete(onProgress);
  });
}

function loadStationModel(target: THREE.Group): void {
  if (!stationModelPromise) {
    stationModelPromise = new Promise((resolve, reject) => {
      new GLTFLoader().load(
        '/assets/models/station-antiques-locomotive-cars.glb',
        (gltf) => resolve(gltf.scene),
        undefined,
        reject,
      );
    });
  }

  void stationModelPromise.then(
    (source) => {
      const scene = source.clone(true);
      scene.scale.setScalar(250);
      scene.position.y = -1.35;
      const road = scene.getObjectByName('road3');
      if (road) road.visible = false;

      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        const name = object.name.toLowerCase();
        const tint = name.includes('locomotive')
          ? 0x9e3930
          : name.includes('railway_station')
            ? 0xc6b89e
            : name.includes('rails')
              ? 0x45484a
              : name.includes('tree')
                ? 0x4f7147
                : name.includes('bench')
                  ? 0x77453b
                  : name.includes('flower')
                    ? 0x537248
                    : name.includes('lamp')
                      ? 0x41494d
                      : name.includes('traffic') || name.includes('signal')
                        ? 0x7d4637
                        : name.includes('information')
                          ? 0x45617a
                          : name.includes('barrier')
                            ? 0xb48b40
                            : name.includes('benz')
                              ? 0x888e91
                              : name.includes('mercedes')
                                ? 0xb5b0a7
                                : null;
        if (tint !== null) {
          const tintMaterial = (material: THREE.Material) => {
            const clone = material.clone();
            if (clone instanceof THREE.MeshStandardMaterial) {
              clone.color.setHex(tint);
              clone.roughness = 0.78;
              clone.metalness = 0.12;
            }
            return clone;
          };
          object.material = Array.isArray(object.material)
            ? object.material.map(tintMaterial)
            : tintMaterial(object.material);
        }
        object.castShadow = false;
        object.receiveShadow = true;
      });

      target.add(scene);
    },
    (error: unknown) => console.error('Railway station model could not be loaded:', error),
  );
}

function buildPlatformOne(): GameMap {
  const b = new MapBuilder();
  const map: GameMap = {
    id: 'platform1',
    name: 'NEW DELHI — PLATFORM ONE',
    desc: 'A New Delhi-inspired station with a locomotive, passenger coaches, overhead wires and a detailed platform.',
    group: b.group,
    colliders: b.colliders,
    minimapWalls: b.minimapWalls,
    spawns: {
      blue: [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].map((x) => new THREE.Vector3(x, 0, -36)),
      red: [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].map((x) => new THREE.Vector3(x, 0, 36)),
    },
    objectives: [],
    bounds: { minX: -45, maxX: 45, minZ: -39, maxZ: 39 },
    fog: { color: 0x9caebd, near: 58, far: 220 },
    skyTop: 0x4f83b6,
    skyBottom: 0xd7c5a5,
    hemi: { sky: 0xb5d0e8, ground: 0x51483c, intensity: 0.72 },
    sun: { color: 0xffd7a0, intensity: 1.8, pos: new THREE.Vector3(-42, 70, 38), size: 52 },
    extraLights: [
      { color: 0xffe6bc, pos: new THREE.Vector3(-9.9, 5.3, -13.1), intensity: 14, distance: 18 },
      { color: 0xffe6bc, pos: new THREE.Vector3(6.4, 5.3, -13.1), intensity: 14, distance: 18 },
      { color: 0xffe6bc, pos: new THREE.Vector3(-9.9, 5.3, 9.2), intensity: 14, distance: 18 },
      { color: 0xffe6bc, pos: new THREE.Vector3(-1.7, 5.3, -29.7), intensity: 14, distance: 18 },
    ],
  };

  b.addBox(0, -0.5, 0, 92, 1, 80, 'asphalt');
  b.addBox(0, -0.25, 0, 19, 0.5, 72, 'concreteFloor');
  b.addBox(-31, -0.46, 0, 40, 0.08, 76, 'dark', { collide: false, minimap: false });
  b.addBox(31, -0.46, 0, 40, 0.08, 76, 'dark', { collide: false, minimap: false });
  b.wall(-45, -39, 45, -39, 7, 0.8, 'concreteWall');
  b.wall(-45, 39, 45, 39, 7, 0.8, 'concreteWall');
  b.wall(-45, -39, -45, 39, 7, 0.8, 'concreteWall');
  b.wall(45, -39, 45, 39, 7, 0.8, 'concreteWall');
  for (const [x, y, z, w, h, d] of [
    [10.3, 4.25, 15.3, 10.2, 8.6, 31.2],
    [0.9, 1.45, -22.8, 2.5, 4.7, 17],
    [-11.7, 2.65, -21.1, 7.5, 6.6, 12.6],
  ]) {
    b.colliders.push(makeBox(x, y, z, w, h, d));
    b.minimapWalls.push({ x, z, w, d });
  }

  // Island platform tactile warning strips, edge drains and repeating floor joints.
  for (const side of [-1, 1]) {
    b.addBox(side * 9.1, 0.025, 0, 0.38, 0.05, 71, 'paintYellow', { collide: false, minimap: false });
    b.addBox(side * 8.82, 0.018, 0, 0.08, 0.036, 71, 'steelDark', { collide: false, minimap: false });
    for (let z = -34; z <= 34; z += 1.25) {
      b.addBox(side * 8.55, 0.035, z, 0.18, 0.035, 0.72, 'hazard', { collide: false, minimap: false });
    }
  }
  for (let z = -34; z <= 34; z += 4) {
    b.addBox(0, 0.012, z, 17.4, 0.025, 0.045, 'steelDark', { collide: false, minimap: false });
  }

  // Twin tracks with sleepers, rails, fasteners and overhead electrification.
  for (const trackX of [-19, 19]) {
    for (const railOffset of [-0.78, 0.78]) {
      b.addBox(trackX + railOffset, -0.1, 0, 0.12, 0.2, 76, 'steel', { collide: false, minimap: false });
      b.addBox(trackX + railOffset, 0.015, 0, 0.2, 0.035, 76, 'steelDark', { collide: false, minimap: false });
    }
    for (let z = -37; z <= 37; z += 1.2) {
      b.addBox(trackX, -0.12, z, 3.2, 0.16, 0.22, 'wood', { collide: false, minimap: false });
      for (const offset of [-0.78, 0.78]) {
        b.addBox(trackX + offset, -0.018, z, 0.3, 0.05, 0.36, 'rust', { collide: false, minimap: false });
      }
    }
    for (const z of [-32, -20, -8, 4, 16, 28]) {
      const mastX = trackX + (trackX < 0 ? -5.2 : 5.2);
      b.addBox(mastX, 5.8, z, 0.18, 11.6, 0.18, 'steelDark', { collide: false, minimap: false });
      b.addBox(mastX - Math.sign(trackX) * 2.5, 10.8, z, 5.2, 0.12, 0.12, 'steel', { collide: false, minimap: false });
      b.addBox(trackX, 10.25, z, 0.08, 0.08, 0.4, 'steelDark', { collide: false, minimap: false });
    }
    b.addBox(trackX, 10.1, 0, 0.035, 0.035, 74, 'steelDark', { collide: false, minimap: false });
  }

  // Blue passenger coaches on both sides; windows and doors leave readable sightlines.
  for (const side of [-1, 1]) {
    const coachX = side * 19;
    for (const coachZ of [-21, -7, 7, 21]) {
      b.addBox(coachX, 1.75, coachZ, 4.1, 3.1, 12.4, side < 0 ? 'containerRed' : 'containerGrey');
      b.addBox(coachX, 0.52, coachZ, 4.35, 0.18, 12.6, 'dark', { collide: false, minimap: false });
      b.addBox(coachX, 1.18, coachZ, 4.2, 0.16, 12.5, 'paintYellow', { collide: false, minimap: false });
      const faceX = coachX - side * 2.08;
      for (const windowZ of [-4.6, -2.35, 0, 2.35, 4.6]) {
        b.addBox(faceX, 2.28, coachZ + windowZ, 0.055, 0.95, 1.48, 'glass', { collide: false, minimap: false });
        b.addBox(faceX - side * 0.04, 2.78, coachZ + windowZ, 0.06, 0.08, 1.54, 'steel', { collide: false, minimap: false });
      }
      b.addBox(faceX, 1.75, coachZ, 0.065, 1.7, 1.12, 'paintBlue', { collide: false, minimap: false });
      for (const wheelZ of [-4.6, 4.6]) {
        for (const wheelX of [-1.65, 1.65]) {
          const wheel = new THREE.CylinderGeometry(0.42, 0.42, 0.22, 12);
          wheel.rotateZ(Math.PI / 2);
          b.add(wheel, 'dark', coachX + wheelX, 0.38, coachZ + wheelZ, { collide: false, minimap: false });
        }
      }
      b.addBox(coachX, 0.9, coachZ - 5.8, 3.2, 0.12, 0.18, 'steelDark', { collide: false, minimap: false });
      b.addBox(coachX, 0.9, coachZ + 5.8, 3.2, 0.12, 0.18, 'steelDark', { collide: false, minimap: false });
    }
  }

  // Benches, bins, water point and two small tea kiosks provide close cover.
  for (const [x, z] of [[-5.8, -24], [5.8, -24], [-5.8, -3], [5.8, 3], [-5.8, 24], [5.8, 24]] as const) {
    b.addBox(x, 0.58, z, 2.9, 0.15, 0.72, 'steel', { collide: false, minimap: false });
    b.addBox(x, 1.05, z - 0.26, 2.9, 0.85, 0.12, 'steelDark', { collide: false, minimap: false });
    for (const dx of [-1.15, 1.15]) {
      b.addBox(x + dx, 0.3, z - 0.2, 0.1, 0.58, 0.1, 'steelDark', { collide: false, minimap: false });
      b.addBox(x + dx, 0.3, z + 0.2, 0.1, 0.58, 0.1, 'steelDark', { collide: false, minimap: false });
    }
  }
  for (const [x, z, tone] of [[-7, -13, 'paintBlue'], [7, 13, 'paintOrange'], [-7, 13, 'paintBlue'], [7, -13, 'paintOrange']] as const) {
    b.addBox(x, 0.58, z, 0.72, 1.16, 0.72, tone);
    b.addBox(x, 1.18, z, 0.74, 0.08, 0.74, 'steel', { collide: false, minimap: false });
    b.addBox(x, 0.35, z - 0.38, 0.44, 0.5, 0.035, 'dark', { collide: false, minimap: false });
  }
  for (const z of [-19, 19]) {
    b.addBox(-5.6, 1.15, z, 3.2, 2.3, 2.1, 'dark');
    b.addBox(-5.6, 2.35, z, 3.35, 0.2, 2.2, 'paintOrange', { collide: false, minimap: false });
    b.addBox(-5.6, 2.55, z, 3.35, 0.14, 2.2, 'paintYellow', { collide: false, minimap: false });
    b.addBox(-5.6, 1.35, z - 1.08, 2.25, 0.78, 0.05, 'glass', { collide: false, minimap: false });
    for (let stripe = 0; stripe < 4; stripe++) {
      b.addBox(-6.8 + stripe * 0.8, 2.45, z, 0.5, 0.12, 2.22, stripe % 2 ? 'paintYellow' : 'paintOrange', { collide: false, minimap: false });
    }
  }

  // Freestanding station signage and its steel supports.
  for (const x of [-4.4, 4.4]) {
    b.addBox(x, 3.8, -11.2, 0.18, 7.6, 0.18, 'steelDark', { collide: false, minimap: false });
  }
  b.addBox(0, 7.5, -11.2, 9, 0.22, 0.22, 'steel', { collide: false, minimap: false });
  for (const x of [-8, -5.6]) {
    b.addBox(x, 2.7, -3, 0.12, 5.4, 0.12, 'steelDark', { collide: false, minimap: false });
  }
  b.addBox(-6.8, 5.35, -3, 2.6, 0.16, 0.16, 'steel', { collide: false, minimap: false });

  const siteA = makeObjective({
    id: 'A',
    name: 'PLATFORM ONE',
    position: new THREE.Vector3(0, 0, -14),
    radius: 4.5,
    owner: 'none',
    progress: 0,
  });
  const siteB = makeObjective({
    id: 'B',
    name: 'STATION CONCOURSE',
    position: new THREE.Vector3(0, 0, 14),
    radius: 4.5,
    owner: 'none',
    progress: 0,
  });
  map.objectives = [siteA, siteB];
  for (const site of map.objectives) {
    const beam = site.marker.children[2] as THREE.Mesh;
    beam.geometry.dispose();
    beam.geometry = new THREE.CylinderGeometry(1.15, 1.45, 5.5, 24, 1, true);
    beam.position.y = 2.75;
    site.beamMat.opacity = 0.08;
  }
  const built = b.finalize();
  map.group = new THREE.Group();
  const stationSign = makeStationBoard('NEW DELHI', ['PLATFORM 1  |  NEW DELHI', 'DEPARTURES  |  EXPRESS'], 7.8, 2.9);
  stationSign.position.set(0, 5.65, -11.2);
  stationSign.rotation.y = Math.PI;
  const departures = makeStationBoard('PLATFORM 1', ['HOWRAH EXPRESS     10:15', 'MUMBAI RAJDHANI    10:20'], 7.2, 2.7);
  departures.position.set(6.7, 6.2, 16);
  departures.rotation.y = Math.PI;
  const platformNumber = makeStationBoard('PLATFORM', ['01'], 3.2, 2.2);
  platformNumber.position.set(-6.8, 8.4, -3);
  platformNumber.rotation.y = Math.PI;
  const clock = new THREE.Group();
  const clockFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 0.14, 32),
    new THREE.MeshStandardMaterial({ color: 0xe7e2d0, roughness: 0.75 }),
  );
  clockFace.rotation.x = Math.PI / 2;
  clock.add(clockFace);
  const clockRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.055, 8, 32),
    new THREE.MeshStandardMaterial({ color: 0x343b3e, metalness: 0.65, roughness: 0.4 }),
  );
  clock.add(clockRim);
  const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.24, 0.035), new THREE.MeshStandardMaterial({ color: 0x20272a }));
  hourHand.position.set(-0.06, 0.07, -0.09);
  const minuteHand = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.39, 0.035), new THREE.MeshStandardMaterial({ color: 0x20272a }));
  minuteHand.rotation.z = -0.75;
  minuteHand.position.set(0.1, 0.08, -0.1);
  clock.add(hourHand, minuteHand);
  clock.rotation.y = Math.PI;
  clock.position.set(0, 8.25, -11.2);
  map.group.add(makeSky(map.skyTop, map.skyBottom), built, siteA.marker, siteB.marker, stationSign, departures, platformNumber, clock);
  loadStationModel(map.group);
  return map;
}

function buildGraveyard(source: THREE.Group | null): GameMap {
  if (!source) throw new Error('The graveyard asset must finish loading before this map can be built.');

  const terrain: TerrainHeightField = {
    cellSize: graveyardCollision.terrain.cellSize,
    originX: graveyardCollision.terrain.originX,
    originZ: graveyardCollision.terrain.originZ,
    width: graveyardCollision.terrain.width,
    depth: graveyardCollision.terrain.depth,
    heights: Float32Array.from(graveyardCollision.terrain.heights, (height) => height ?? Number.NaN),
    valid: Uint8Array.from(graveyardCollision.terrain.valid),
  };
  const ground = (x: number, z: number) => {
    const height = terrainHeightAt(x, z, terrain);
    if (height === undefined) throw new Error(`No walkable ground was sampled at (${x.toFixed(1)}, ${z.toFixed(1)}).`);
    return height;
  };
  const spawnOffsets = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5];
  const colliders = graveyardCollision.colliders.map((box) => ({ ...box }));
  const objectives = [
    makeObjective({
      id: 'A',
      name: 'OLD CHAPEL',
      position: new THREE.Vector3(-10, ground(-10, 0), 0),
      radius: 4.5,
      owner: 'none',
      progress: 0,
    }),
    makeObjective({
      id: 'B',
      name: 'STONE ENCLOSURE',
      position: new THREE.Vector3(10, ground(10, 0), 0),
      radius: 4.5,
      owner: 'none',
      progress: 0,
    }),
  ];
  const map: GameMap = {
    id: 'graveyard',
    name: 'GRAVEYARD — TACTICAL COMBAT ARENA',
    desc: 'A hillside burial ground with a stone-walled interior, winding perimeter paths, and flanking approaches.',
    group: new THREE.Group(),
    colliders,
    minimapWalls: colliders
      .filter((box) => box.maxY - box.minY > 1.2 && (box.maxX - box.minX > 2.25 || box.maxZ - box.minZ > 2.25))
      .map((box) => ({
        x: (box.minX + box.maxX) / 2,
        z: (box.minZ + box.maxZ) / 2,
        w: box.maxX - box.minX,
        d: box.maxZ - box.minZ,
      })),
    spawns: {
      blue: spawnOffsets.map((z) => new THREE.Vector3(-35, ground(-35, z), z)),
      red: spawnOffsets.map((z) => {
        const spawnZ = z - 10;
        return new THREE.Vector3(35, ground(35, spawnZ), spawnZ);
      }),
    },
    objectives,
    bounds: {
      minX: graveyardCollision.sourceBounds.minX - graveyardCollision.centerX,
      maxX: graveyardCollision.sourceBounds.maxX - graveyardCollision.centerX,
      minZ: graveyardCollision.sourceBounds.minZ - graveyardCollision.centerZ,
      maxZ: graveyardCollision.sourceBounds.maxZ - graveyardCollision.centerZ,
    },
    fog: { color: 0x87907a, near: 82, far: 230 },
    skyTop: 0x526d7d,
    skyBottom: 0xb9c0a1,
    hemi: { sky: 0xc3d2c3, ground: 0x424a38, intensity: 1.05 },
    sun: { color: 0xffe6c2, intensity: 2.1, pos: new THREE.Vector3(-48, 94, 58), size: 62 },
    extraLights: [],
    terrain,
  };

  const environment = source.clone(true);
  environment.position.set(-graveyardCollision.centerX, graveyardCollision.groundOffset, -graveyardCollision.centerZ);
  environment.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.castShadow = false;
    object.receiveShadow = false;
  });
  map.group.add(makeSky(map.skyTop, map.skyBottom), environment, ...objectives.map((objective) => objective.marker));
  return map;
}

export function buildMap(id: string, graveyardScene?: THREE.Group): GameMap {
  const map =
    id === 'graveyard'
      ? buildGraveyard(graveyardScene ?? graveyardModel)
      : id === 'warehouse'
      ? buildWarehouse()
      : id === 'apartments'
        ? buildAbandonedApartments()
        : id === 'hospital'
          ? buildAbandonedHospital()
          : id === 'platform1'
            ? buildPlatformOne()
          : buildConstructionSite();
  for (const o of map.objectives) setObjColor(o, 0xb7c1cb, o.id === 'A' ? 'rgba(190,200,210,0.9)' : 'rgba(190,200,210,0.9)');
  return map;
}

export function setObjectiveVisual(o: ObjectiveSite, owner: 'blue' | 'red' | 'none', contested: boolean) {
  if (owner === 'blue') setObjColor(o, 0x2f7fd6, 'rgba(90,170,255,0.9)');
  else if (owner === 'red') setObjColor(o, 0xd8552f, 'rgba(255,110,70,0.9)');
  else setObjColor(o, 0xb7c1cb, 'rgba(190,200,210,0.9)');
  o.beamMat.opacity = contested ? 0.3 : 0.13;
}
