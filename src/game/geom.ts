import * as THREE from 'three';

/** Axis-aligned bounding box used for all level collision + hit detection. */
export interface Box {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export function makeBox(cx: number, cy: number, cz: number, w: number, h: number, d: number): Box {
  return {
    minX: cx - w / 2,
    maxX: cx + w / 2,
    minY: cy - h / 2,
    maxY: cy + h / 2,
    minZ: cz - d / 2,
    maxZ: cz + d / 2,
  };
}

export function boxCenter(b: Box): THREE.Vector3 {
  return new THREE.Vector3((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2);
}

export function boxSize(b: Box): THREE.Vector3 {
  return new THREE.Vector3(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ);
}

/**
 * Ray/AABB intersection. Returns distance along the (normalised) ray or Infinity.
 */
export function rayBoxT(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  b: Box,
): number {
  let tmin = 0;
  let tmax = Infinity;
  const o = [ox, oy, oz];
  const d = [dx, dy, dz];
  const mn = [b.minX, b.minY, b.minZ];
  const mx = [b.maxX, b.maxY, b.maxZ];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-8) {
      if (o[i] < mn[i] || o[i] > mx[i]) return Infinity;
      continue;
    }
    const inv = 1 / d[i];
    let t1 = (mn[i] - o[i]) * inv;
    let t2 = (mx[i] - o[i]) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return Infinity;
  }
  return tmin;
}

export function raySphereT(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cy: number,
  cz: number,
  r: number,
): number {
  const mx = ox - cx;
  const my = oy - cy;
  const mz = oz - cz;
  const b = mx * dx + my * dy + mz * dz;
  const c = mx * mx + my * my + mz * mz - r * r;
  if (c > 0 && b > 0) return Infinity;
  const disc = b * b - c;
  if (disc < 0) return Infinity;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : Infinity;
}

/** Is a segment between two points blocked by any of the boxes? */
export function segmentBlocked(
  a: THREE.Vector3,
  b: THREE.Vector3,
  boxes: Box[],
  ignoreLow = true,
): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (len < 1e-4) return false;
  const ix = dx / len;
  const iy = dy / len;
  const iz = dz / len;
  for (let i = 0; i < boxes.length; i++) {
    const bx = boxes[i];
    if (ignoreLow && bx.maxY < 0.55) continue;
    const t = rayBoxT(a.x, a.y, a.z, ix, iy, iz, bx);
    if (t !== Infinity && t <= len) return true;
  }
  return false;
}

/** Cheapest possible LOS test used by AI many times per second. */
export function hasLineOfSight(a: THREE.Vector3, b: THREE.Vector3, boxes: Box[]): boolean {
  return !segmentBlocked(a, b, boxes, true);
}

/** Ground support height directly under a point (for standing on crates / stairs). */
export function supportHeight(x: number, z: number, feetY: number, boxes: Box[], step = 0.42): number {
  let best = 0;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.maxY > feetY + step) continue;
    if (x < b.minX - 0.3 || x > b.maxX + 0.3 || z < b.minZ - 0.3 || z > b.maxZ + 0.3) continue;
    if (b.maxY > best) best = b.maxY;
  }
  return best;
}

/**
 * Push a cylinder (radius r, from feetY to feetY+height) out of level geometry.
 * Returns true when the cylinder intersected something.
 */
export function resolveCollisions(
  pos: THREE.Vector3,
  r: number,
  feetY: number,
  height: number,
  boxes: Box[],
  step = 0.42,
): boolean {
  let hit = false;
  const headY = feetY + height;
  for (let iter = 0; iter < 2; iter++) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.maxY <= feetY + step) continue; // walkable step, not a wall
      if (b.minY >= headY) continue; // fully above the head
      if (b.minY >= headY - 0.05 && b.maxY >= headY) continue;
      const exMinX = b.minX - r;
      const exMaxX = b.maxX + r;
      const exMinZ = b.minZ - r;
      const exMaxZ = b.maxZ + r;
      if (pos.x <= exMinX || pos.x >= exMaxX || pos.z <= exMinZ || pos.z >= exMaxZ) continue;
      const pxLeft = pos.x - exMinX;
      const pxRight = exMaxX - pos.x;
      const pzNear = pos.z - exMinZ;
      const pzFar = exMaxZ - pos.z;
      const minPen = Math.min(pxLeft, pxRight, pzNear, pzFar);
      if (minPen <= 0) continue;
      hit = true;
      if (minPen === pxLeft) pos.x = exMinX;
      else if (minPen === pxRight) pos.x = exMaxX;
      else if (minPen === pzNear) pos.z = exMinZ;
      else pos.z = exMaxZ;
    }
  }
  return hit;
}

/**
 * Lowest surface that sits above the agent's head (head-bump test).
 * Only geometry whose underside is above the current head height counts, so
 * standing next to a low parapet or wall does not drag the agent downwards.
 */
export function ceilingAt(x: number, z: number, feetY: number, height: number, boxes: Box[]): number {
  let best = Infinity;
  const headY = feetY + height - 0.06;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.minY <= headY) continue;
    if (x < b.minX - 0.35 || x > b.maxX + 0.35 || z < b.minZ - 0.35 || z > b.maxZ + 0.35) continue;
    if (b.minY < best) best = b.minY;
  }
  return best;
}

export function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function angleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function randRange(a: number, b: number): number {
  return a + Math.random() * (b - a);
}
