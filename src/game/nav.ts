import * as THREE from 'three';
import { terrainHeightAt, type Box, type TerrainHeightField } from './geom';

export interface NavGraph {
  nodes: { x: number; z: number; y: number }[];
  neighbors: number[][];
  spacing: number;
  cols: number;
  rows: number;
  originX: number;
  originZ: number;
  /** grid cell index -> node index (-1 when blocked) */
  grid: Int32Array;
}

const AGENT_RADIUS = 0.5;
const AGENT_HEIGHT = 1.75;

function blockedAt(x: number, z: number, boxes: Box[], allowLow: boolean): boolean {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.maxY <= 0.05) continue;
    if (allowLow && b.maxY <= 0.55) continue;
    if (b.minY >= AGENT_HEIGHT) continue;
    if (x > b.minX - AGENT_RADIUS && x < b.maxX + AGENT_RADIUS && z > b.minZ - AGENT_RADIUS && z < b.maxZ + AGENT_RADIUS) {
      return true;
    }
  }
  return false;
}

/** Builds a walkable node grid with automatic neighbour links. */
export function buildNav(
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  boxes: Box[],
  spacing = 3,
  terrain?: TerrainHeightField,
): NavGraph {
  const cols = Math.floor((bounds.maxX - bounds.minX) / spacing) + 1;
  const rows = Math.floor((bounds.maxZ - bounds.minZ) / spacing) + 1;
  const nodes: { x: number; z: number; y: number }[] = [];
  const index = new Int32Array(cols * rows).fill(-1);
  for (let iz = 0; iz < rows; iz++) {
    for (let ix = 0; ix < cols; ix++) {
      const x = bounds.minX + ix * spacing;
      const z = bounds.minZ + iz * spacing;
      if (blockedAt(x, z, boxes, false)) continue;
      const terrainHeight = terrain ? terrainHeightAt(x, z, terrain) : undefined;
      if (terrain && terrainHeight === undefined) continue;
      let y = terrainHeight ?? 0;
      if (!terrain) {
        for (let i = 0; i < boxes.length; i++) {
          const b = boxes[i];
          if (b.maxY > y && b.maxY < 3.9 && x > b.minX - 0.3 && x < b.maxX + 0.3 && z > b.minZ - 0.3 && z < b.maxZ + 0.3) {
            y = b.maxY;
          }
        }
      }
      index[iz * cols + ix] = nodes.length;
      nodes.push({ x, z, y });
    }
  }
  const neighbors: number[][] = nodes.map(() => []);
  const offs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  const a = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let iz = 0; iz < rows; iz++) {
    for (let ix = 0; ix < cols; ix++) {
      const self = index[iz * cols + ix];
      if (self < 0) continue;
      for (const [dx, dz] of offs) {
        const nx = ix + dx;
        const nz = iz + dz;
        if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
        const other = index[nz * cols + nx];
        if (other < 0) continue;
        const na = nodes[self];
        const nc = nodes[other];
        if (Math.abs(na.y - nc.y) > (terrain ? 1.25 : 0.9)) continue;
        a.set(na.x, na.y + 1.0, na.z);
        c.set(nc.x, nc.y + 1.0, nc.z);
        const dxs = c.x - a.x;
        const dzs = c.z - a.z;
        const len = Math.hypot(dxs, dzs);
        let clear = true;
        const steps = Math.ceil(len / 0.6);
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          if (blockedAt(a.x + dxs * t, a.z + dzs * t, boxes, true)) {
            clear = false;
            break;
          }
        }
        if (clear) neighbors[self].push(other);
      }
    }
  }
  return {
    nodes,
    neighbors,
    spacing,
    cols,
    rows,
    originX: bounds.minX,
    originZ: bounds.minZ,
    grid: index,
  };
}

export function nearestNode(g: NavGraph, x: number, z: number): number {
  let best = -1;
  let bestD = Infinity;
  const ix = Math.round((x - g.originX) / g.spacing);
  const iz = Math.round((z - g.originZ) / g.spacing);
  for (let r = 0; r < 8; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (r > 0 && Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const gx = ix + dx;
        const gz = iz + dz;
        if (gx < 0 || gz < 0 || gx >= g.cols || gz >= g.rows) continue;
        const nodeIdx = g.grid[gz * g.cols + gx];
        if (nodeIdx < 0) continue;
        const n = g.nodes[nodeIdx];
        const d = (n.x - x) * (n.x - x) + (n.z - z) * (n.z - z);
        if (d < bestD) {
          bestD = d;
          best = nodeIdx;
        }
      }
    }
    if (best >= 0 && bestD < g.spacing * g.spacing * 1.5) break;
  }
  if (best < 0) {
    for (let i = 0; i < g.nodes.length; i++) {
      const n = g.nodes[i];
      const d = (n.x - x) * (n.x - x) + (n.z - z) * (n.z - z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return best;
}

class Heap {
  private items: [number, number][] = [];
  get size() {
    return this.items.length;
  }
  push(v: number, p: number) {
    this.items.push([v, p]);
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.items[parent][1] <= this.items[i][1]) break;
      [this.items[parent], this.items[i]] = [this.items[i], this.items[parent]];
      i = parent;
    }
  }
  pop(): [number, number] | undefined {
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length && last) {
      this.items[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < this.items.length && this.items[l][1] < this.items[m][1]) m = l;
        if (r < this.items.length && this.items[r][1] < this.items[m][1]) m = r;
        if (m === i) break;
        [this.items[m], this.items[i]] = [this.items[i], this.items[m]];
        i = m;
      }
    }
    return top;
  }
}

/** A* path between two world positions, returned as a list of world points. */
export function findPath(g: NavGraph, from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
  const start = nearestNode(g, from.x, from.z);
  const goal = nearestNode(g, to.x, to.z);
  if (start < 0 || goal < 0) return [];
  if (start === goal) return [new THREE.Vector3(to.x, g.nodes[goal].y, to.z)];
  const n = g.nodes.length;
  const gScore = new Float32Array(n).fill(Infinity);
  const came = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const gx = g.nodes[goal].x;
  const gz = g.nodes[goal].z;
  const h = (i: number) => Math.hypot(g.nodes[i].x - gx, g.nodes[i].z - gz);
  gScore[start] = 0;
  const heap = new Heap();
  heap.push(start, h(start));
  let found = false;
  let guard = 0;
  while (heap.size && guard++ < 20000) {
    const [cur] = heap.pop()!;
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) {
      found = true;
      break;
    }
    for (const nb of g.neighbors[cur]) {
      if (closed[nb]) continue;
      const d = Math.hypot(g.nodes[nb].x - g.nodes[cur].x, g.nodes[nb].z - g.nodes[cur].z);
      const cand = gScore[cur] + d;
      if (cand < gScore[nb]) {
        gScore[nb] = cand;
        came[nb] = cur;
        heap.push(nb, cand + h(nb) * 1.05);
      }
    }
  }
  if (!found) return [];
  const out: THREE.Vector3[] = [];
  let node = goal;
  while (node !== -1) {
    const nd = g.nodes[node];
    out.push(new THREE.Vector3(nd.x, nd.y, nd.z));
    if (node === start) break;
    node = came[node];
  }
  out.reverse();
  out.push(new THREE.Vector3(to.x, g.nodes[goal].y, to.z));
  return out;
}
