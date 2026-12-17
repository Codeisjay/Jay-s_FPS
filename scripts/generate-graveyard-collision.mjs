import fs from 'node:fs';
import path from 'node:path';
import { Matrix4, Quaternion, Vector3 } from 'three';

const [inputPath, outputPath = 'src/game/graveyard-collision.json'] = process.argv.slice(2);
if (!inputPath) throw new Error('Usage: node scripts/generate-graveyard-collision.mjs <source.glb> [output.json]');

const file = fs.readFileSync(inputPath);
if (file.readUInt32LE(0) !== 0x46546c67) throw new Error('Input is not a binary glTF (GLB) file.');
const jsonLength = file.readUInt32LE(12);
const document = JSON.parse(file.toString('utf8', 20, 20 + jsonLength));
const binaryStart = 28 + jsonLength;
const parents = new Int32Array(document.nodes.length).fill(-1);
for (let i = 0; i < document.nodes.length; i++) {
  for (const child of document.nodes[i].children ?? []) parents[child] = i;
}

const worldMatrices = new Array(document.nodes.length);
function worldMatrix(index) {
  if (worldMatrices[index]) return worldMatrices[index];
  const node = document.nodes[index];
  const local = new Matrix4();
  if (node.matrix) {
    local.fromArray(node.matrix);
  } else {
    local.compose(
      new Vector3(...(node.translation ?? [0, 0, 0])),
      new Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
      new Vector3(...(node.scale ?? [1, 1, 1])),
    );
  }
  worldMatrices[index] = parents[index] < 0 ? local : worldMatrix(parents[index]).clone().multiply(local);
  return worldMatrices[index];
}

function getView(accessor) {
  const view = document.bufferViews[accessor.bufferView];
  return {
    offset: binaryStart + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0),
    stride: view.byteStride ?? 12,
  };
}

function readComponent(accessor, offset) {
  if (accessor.componentType === 5126) return file.readFloatLE(offset);
  if (accessor.componentType === 5125) return file.readUInt32LE(offset);
  if (accessor.componentType === 5123) return file.readUInt16LE(offset);
  if (accessor.componentType === 5121) return file.readUInt8(offset);
  throw new Error(`Unsupported accessor component type: ${accessor.componentType}`);
}

function getPrimitive(nodeIndex, primitive) {
  const positions = document.accessors[primitive.attributes.POSITION];
  if (positions.componentType !== 5126 || positions.type !== 'VEC3') {
    throw new Error('Expected floating-point VEC3 positions in the source GLB.');
  }
  const positionView = getView(positions);
  const indices = primitive.indices == null ? null : document.accessors[primitive.indices];
  const indexView = indices ? getView(indices) : null;
  const matrix = worldMatrix(nodeIndex).elements;
  const index = (i) =>
    indices
      ? readComponent(
          indices,
          indexView.offset + i * (indices.componentType === 5125 ? 4 : indices.componentType === 5123 ? 2 : 1),
        )
      : i;
  const point = (i) => {
    const offset = positionView.offset + i * positionView.stride;
    const x = readComponent(positions, offset);
    const y = readComponent(positions, offset + 4);
    const z = readComponent(positions, offset + 8);
    return [
      matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
      matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
      matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
    ];
  };
  return { positions, index, point };
}

const bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
for (let nodeIndex = 0; nodeIndex < document.nodes.length; nodeIndex++) {
  const node = document.nodes[nodeIndex];
  if (node.mesh == null) continue;
  for (const primitive of document.meshes[node.mesh].primitives) {
    const { positions, point } = getPrimitive(nodeIndex, primitive);
    for (let i = 0; i < positions.count; i++) {
      const p = point(i);
      bounds.minX = Math.min(bounds.minX, p[0]);
      bounds.maxX = Math.max(bounds.maxX, p[0]);
      bounds.minY = Math.min(bounds.minY, p[1]);
      bounds.maxY = Math.max(bounds.maxY, p[1]);
      bounds.minZ = Math.min(bounds.minZ, p[2]);
      bounds.maxZ = Math.max(bounds.maxZ, p[2]);
    }
  }
}

const centerX = (bounds.minX + bounds.maxX) / 2;
const centerZ = (bounds.minZ + bounds.maxZ) / 2;
const terrainCellSize = 0.75;
const terrainOriginX = Math.floor((bounds.minX - centerX) / terrainCellSize) * terrainCellSize;
const terrainOriginZ = Math.floor((bounds.minZ - centerZ) / terrainCellSize) * terrainCellSize;
const terrainWidth = Math.ceil((bounds.maxX - centerX - terrainOriginX) / terrainCellSize);
const terrainDepth = Math.ceil((bounds.maxZ - centerZ - terrainOriginZ) / terrainCellSize);
const ground = new Float32Array(terrainWidth * terrainDepth).fill(NaN);

function sampleGround(x, z, values = ground) {
  const ix = Math.floor((x - terrainOriginX) / terrainCellSize);
  const iz = Math.floor((z - terrainOriginZ) / terrainCellSize);
  if (ix < 0 || iz < 0 || ix >= terrainWidth || iz >= terrainDepth) return NaN;
  const value = values[iz * terrainWidth + ix];
  return Number.isFinite(value) ? value : NaN;
}

for (let nodeIndex = 0; nodeIndex < document.nodes.length; nodeIndex++) {
  const node = document.nodes[nodeIndex];
  if (node.mesh == null) continue;
  for (const primitive of document.meshes[node.mesh].primitives) {
    const { positions, index, point } = getPrimitive(nodeIndex, primitive);
    const triangleCount = (primitive.indices == null ? positions.count : document.accessors[primitive.indices].count) / 3;
    for (let triangle = 0; triangle < triangleCount; triangle++) {
      const a = point(index(triangle * 3));
      const b = point(index(triangle * 3 + 1));
      const c = point(index(triangle * 3 + 2));
      const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
      const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
      const nx = aby * acz - abz * acy;
      const ny = abz * acx - abx * acz;
      const nz = abx * acy - aby * acx;
      const area = Math.hypot(nx, ny, nz);
      if (area < 1e-8 || ny / area < 0.55 || (a[1] + b[1] + c[1]) / 3 > 5) continue;

      const denominator = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(denominator) < 1e-8) continue;
      const minX = Math.max(0, Math.floor((Math.min(a[0], b[0], c[0]) - centerX - terrainOriginX) / terrainCellSize));
      const maxX = Math.min(terrainWidth - 1, Math.floor((Math.max(a[0], b[0], c[0]) - centerX - terrainOriginX) / terrainCellSize));
      const minZ = Math.max(0, Math.floor((Math.min(a[2], b[2], c[2]) - centerZ - terrainOriginZ) / terrainCellSize));
      const maxZ = Math.min(terrainDepth - 1, Math.floor((Math.max(a[2], b[2], c[2]) - centerZ - terrainOriginZ) / terrainCellSize));
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          const sampleX = centerX + terrainOriginX + (x + 0.5) * terrainCellSize;
          const sampleZ = centerZ + terrainOriginZ + (z + 0.5) * terrainCellSize;
          const u = ((b[2] - c[2]) * (sampleX - c[0]) + (c[0] - b[0]) * (sampleZ - c[2])) / denominator;
          const v = ((c[2] - a[2]) * (sampleX - c[0]) + (a[0] - c[0]) * (sampleZ - c[2])) / denominator;
          const w = 1 - u - v;
          if (u < -1e-5 || v < -1e-5 || w < -1e-5) continue;
          const height = w * a[1] + u * b[1] + v * c[1];
          const offset = z * terrainWidth + x;
          if (!Number.isFinite(ground[offset]) || height > ground[offset]) ground[offset] = height;
        }
      }
    }
  }
}

const smoothedGround = ground.slice();
for (let z = 1; z < terrainDepth - 1; z++) {
  for (let x = 1; x < terrainWidth - 1; x++) {
    const offset = z * terrainWidth + x;
    if (!Number.isFinite(ground[offset])) continue;
    const neighbors = [];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const height = ground[(z + dz) * terrainWidth + x + dx];
        if (Number.isFinite(height)) neighbors.push(height);
      }
    }
    if (neighbors.length < 6) continue;
    neighbors.sort((a, b) => a - b);
    const median = neighbors[Math.floor(neighbors.length / 2)];
    if (Math.abs(ground[offset] - median) > 1.6) smoothedGround[offset] = median;
  }
}

let filledGround = smoothedGround;
for (let radius = 1; radius <= 2; radius++) {
  const next = filledGround.slice();
  for (let z = radius; z < terrainDepth - radius; z++) {
    for (let x = radius; x < terrainWidth - radius; x++) {
      const offset = z * terrainWidth + x;
      if (Number.isFinite(filledGround[offset])) continue;
      const neighbors = [];
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const height = filledGround[(z + dz) * terrainWidth + x + dx];
          if (Number.isFinite(height)) neighbors.push(height);
        }
      }
      if (neighbors.length < 5) continue;
      neighbors.sort((a, b) => a - b);
      next[offset] = neighbors[Math.floor(neighbors.length / 2)];
    }
  }
  filledGround = next;
}

const groundSamples = [...filledGround].filter(Number.isFinite).sort((a, b) => a - b);
if (groundSamples.length < terrainWidth * terrainDepth * 0.35) throw new Error('Insufficient ground coverage for a playable heightfield.');
const groundOffset = -groundSamples[0];
const obstacleCellSize = 1.5;
const obstacleOriginX = Math.floor((bounds.minX - centerX) / obstacleCellSize) * obstacleCellSize;
const obstacleOriginZ = Math.floor((bounds.minZ - centerZ) / obstacleCellSize) * obstacleCellSize;
const obstacleWidth = Math.ceil((bounds.maxX - centerX - obstacleOriginX) / obstacleCellSize);
const obstacleDepth = Math.ceil((bounds.maxZ - centerZ - obstacleOriginZ) / obstacleCellSize);
const obstacleMin = new Float32Array(obstacleWidth * obstacleDepth).fill(Infinity);
const obstacleMax = new Float32Array(obstacleWidth * obstacleDepth).fill(-Infinity);

function markObstacle(x, z, minY, maxY) {
  const ix = Math.floor((x - obstacleOriginX) / obstacleCellSize);
  const iz = Math.floor((z - obstacleOriginZ) / obstacleCellSize);
  if (ix < 0 || iz < 0 || ix >= obstacleWidth || iz >= obstacleDepth) return;
  const offset = iz * obstacleWidth + ix;
  obstacleMin[offset] = Math.min(obstacleMin[offset], minY);
  obstacleMax[offset] = Math.max(obstacleMax[offset], maxY);
}

for (let nodeIndex = 0; nodeIndex < document.nodes.length; nodeIndex++) {
  const node = document.nodes[nodeIndex];
  if (node.mesh == null) continue;
  for (const primitive of document.meshes[node.mesh].primitives) {
    const { positions, index, point } = getPrimitive(nodeIndex, primitive);
    const triangleCount = (primitive.indices == null ? positions.count : document.accessors[primitive.indices].count) / 3;
    for (let triangle = 0; triangle < triangleCount; triangle++) {
      const a = point(index(triangle * 3));
      const b = point(index(triangle * 3 + 1));
      const c = point(index(triangle * 3 + 2));
      const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
      const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
      const ny = abz * acx - abx * acz;
      const area = Math.hypot(aby * acz - abz * acy, ny, abx * acy - aby * acx);
      const minY = Math.min(a[1], b[1], c[1]), maxY = Math.max(a[1], b[1], c[1]);
      if (area < 1e-8 || Math.abs(ny / area) >= 0.7 || maxY - minY < 0.45) continue;
      const centerY = (a[1] + b[1] + c[1]) / 3;
      if (centerY > 5) continue;
      const edges = [[a, b], [b, c], [c, a]];
      for (const [from, to] of edges) {
        const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[2] - from[2]) / (obstacleCellSize * 0.45)));
        for (let step = 0; step <= steps; step++) {
          const t = step / steps;
          markObstacle(
            (from[0] + (to[0] - from[0]) * t) - centerX,
            (from[2] + (to[2] - from[2]) * t) - centerZ,
            minY,
            maxY,
          );
        }
      }
    }
  }
}

const runsByRow = [];
for (let z = 0; z < obstacleDepth; z++) {
  const runs = [];
  let start = -1, lowBin = 0, highBin = 0;
  for (let x = 0; x <= obstacleWidth; x++) {
    const offset = z * obstacleWidth + x;
    let nextLow = Infinity, nextHigh = -Infinity;
    if (x < obstacleWidth && Number.isFinite(obstacleMin[offset])) {
      const centerXAtCell = obstacleOriginX + (x + 0.5) * obstacleCellSize;
      const centerZAtCell = obstacleOriginZ + (z + 0.5) * obstacleCellSize;
      const floor = sampleGround(centerXAtCell, centerZAtCell, filledGround);
      if (Number.isFinite(floor) && obstacleMin[offset] <= floor + 0.8) {
        nextLow = Math.max(obstacleMin[offset], floor - 0.2);
        nextHigh = Math.min(obstacleMax[offset], floor + 3.5);
      }
    }
    const nextLowBin = Number.isFinite(nextLow) ? Math.floor(nextLow * 2) : 0;
    const nextHighBin = Number.isFinite(nextHigh) ? Math.ceil(nextHigh * 2) : 0;
    const sameRun = start >= 0 && x < obstacleWidth && nextLowBin === lowBin && nextHighBin === highBin;
    if (sameRun) continue;
    if (start >= 0) runs.push({ start, end: x - 1, lowBin, highBin });
    if (x < obstacleWidth && Number.isFinite(nextLow) && nextHighBin > nextLowBin) {
      start = x;
      lowBin = nextLowBin;
      highBin = nextHighBin;
    } else {
      start = -1;
    }
  }
  runsByRow.push(runs);
}

const colliderBoxes = [];
let activeRuns = new Map();
for (let z = 0; z <= obstacleDepth; z++) {
  const nextRuns = new Map();
  for (const run of runsByRow[z] ?? []) {
    const key = `${run.start}:${run.end}:${run.lowBin}:${run.highBin}`;
    const existing = activeRuns.get(key);
    if (existing) {
      existing.endZ = z;
      nextRuns.set(key, existing);
    } else {
      nextRuns.set(key, { ...run, startZ: z, endZ: z });
    }
  }
  for (const [key, run] of activeRuns) {
    if (nextRuns.has(key)) continue;
    const minX = obstacleOriginX + run.start * obstacleCellSize;
    const maxX = obstacleOriginX + (run.end + 1) * obstacleCellSize;
    const minZ = obstacleOriginZ + run.startZ * obstacleCellSize;
    const maxZ = obstacleOriginZ + (run.endZ + 1) * obstacleCellSize;
    const minY = run.lowBin / 2 + groundOffset;
    const maxY = run.highBin / 2 + groundOffset;
    colliderBoxes.push({ minX, maxX, minY, maxY, minZ, maxZ });
  }
  activeRuns = nextRuns;
}

const terrainValues = Array.from(filledGround, (height) =>
  Number.isFinite(height) ? Math.round((height + groundOffset) * 100) / 100 : null,
);
const terrainMask = terrainValues.map((height) => (height === null ? 0 : 1));
const output = {
  source: 'Cragg Graveyard Ballyard TN031-010003-',
  centerX,
  centerZ,
  groundOffset,
  sourceBounds: bounds,
  terrain: {
    cellSize: terrainCellSize,
    originX: terrainOriginX,
    originZ: terrainOriginZ,
    width: terrainWidth,
    depth: terrainDepth,
    heights: terrainValues,
    valid: terrainMask,
  },
  colliders: colliderBoxes,
};

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(output)}\n`);
console.log(
  JSON.stringify(
    {
      outputPath,
      bytes: fs.statSync(outputPath).size,
      terrainCells: terrainMask.reduce((sum, value) => sum + value, 0),
      terrainTotalCells: terrainMask.length,
      groundHeightRange: [groundSamples[0] + groundOffset, groundSamples.at(-1) + groundOffset],
      colliderCount: colliderBoxes.length,
      sourceBounds: bounds,
    },
    null,
    2,
  ),
);
