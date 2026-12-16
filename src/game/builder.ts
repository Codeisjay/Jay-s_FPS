import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getTexture, type TexKind } from './textures';
import { makeBox, type Box } from './geom';

interface MatOpts {
  rough?: number;
  metal?: number;
  color?: number;
  emissive?: number;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
}

const MAT_DEFS: Record<string, { kind?: TexKind; uvScale?: number } & MatOpts> = {
  concrete: { kind: 'concrete', uvScale: 0.45, rough: 0.92, metal: 0.02 },
  concreteWall: { kind: 'concreteWall', uvScale: 0.45, rough: 0.9, metal: 0.02 },
  concreteFloor: { kind: 'concreteFloor', uvScale: 0.28, rough: 0.95, metal: 0.02 },
  brick: { kind: 'brick', uvScale: 0.52, rough: 0.94, metal: 0.01 },
  plaster: { kind: 'plaster', uvScale: 0.44, rough: 0.93, metal: 0.01 },
  asphalt: { kind: 'asphalt', uvScale: 0.3, rough: 0.98, metal: 0.02 },
  steel: { kind: 'steel', uvScale: 0.8, rough: 0.45, metal: 0.75 },
  steelDark: { kind: 'steelDark', uvScale: 0.8, rough: 0.5, metal: 0.7 },
  rust: { kind: 'rust', uvScale: 0.7, rough: 0.85, metal: 0.4 },
  wood: { kind: 'wood', uvScale: 0.7, rough: 0.9, metal: 0.02 },
  containerBlue: { kind: 'containerBlue', uvScale: 0.6, rough: 0.6, metal: 0.35 },
  containerRed: { kind: 'containerRed', uvScale: 0.6, rough: 0.6, metal: 0.35 },
  containerGrey: { kind: 'containerGrey', uvScale: 0.6, rough: 0.6, metal: 0.35 },
  hazard: { kind: 'hazard', uvScale: 1.4, rough: 0.7, metal: 0.1 },
  paintYellow: { color: 0xd7b13c, rough: 0.6, metal: 0.2 },
  paintOrange: { color: 0xc9622a, rough: 0.6, metal: 0.2 },
  paintBlue: { color: 0x2b5c8a, rough: 0.6, metal: 0.2 },
  dark: { color: 0x1c1f24, rough: 0.7, metal: 0.3 },
  glass: { color: 0x9fc4d8, rough: 0.15, metal: 0.1, transparent: true, opacity: 0.28 },
  light: { color: 0xfff4dd, emissive: 0xfff0cf, emissiveIntensity: 2.4, rough: 0.4 },
  lightCool: { color: 0xdcefff, emissive: 0xcfe6ff, emissiveIntensity: 2.0, rough: 0.4 },
  concretePaint: { color: 0xa8a49c, rough: 0.9, metal: 0.03 },
};

function tileBoxUVs(geo: THREE.BufferGeometry, w: number, h: number, d: number, scale: number) {
  const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv) return;
  const pairs: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const idx = f * 4 + i;
      uv.setXY(idx, uv.getX(idx) * pairs[f][0] * scale, uv.getY(idx) * pairs[f][1] * scale);
    }
  }
  uv.needsUpdate = true;
}

const matCache = new Map<string, THREE.Material>();

function getMat(key: string): THREE.Material {
  const hit = matCache.get(key);
  if (hit) return hit;
  const def = MAT_DEFS[key] ?? MAT_DEFS.concrete;
  const mat = new THREE.MeshStandardMaterial({
    color: def.color ?? 0xffffff,
    roughness: def.rough ?? 0.8,
    metalness: def.metal ?? 0.1,
    emissive: def.emissive ?? 0x000000,
    emissiveIntensity: def.emissiveIntensity ?? 1,
  });
  if (def.transparent) {
    mat.transparent = true;
    mat.opacity = def.opacity ?? 1;
  }
  if (def.side) mat.side = def.side;
  if (def.kind) mat.map = getTexture(def.kind);
  matCache.set(key, mat);
  return mat;
}

export interface BuildOptions {
  collide?: boolean;
  rotY?: number;
  uvScale?: number;
  minimap?: boolean;
}

export class MapBuilder {
  group = new THREE.Group();
  colliders: Box[] = [];
  minimapWalls: { x: number; z: number; w: number; d: number }[] = [];
  private parts = new Map<string, THREE.BufferGeometry[]>();

  add(
    geo: THREE.BufferGeometry,
    mat: string,
    x: number,
    y: number,
    z: number,
    opts: BuildOptions = {},
  ): THREE.BufferGeometry {
    if (opts.rotY) geo.rotateY(opts.rotY);
    geo.translate(x, y, z);
    const list = this.parts.get(mat) ?? [];
    list.push(geo);
    this.parts.set(mat, list);
    return geo;
  }

  /** Axis aligned box: x,y,z is the centre. */
  addBox(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: string,
    opts: BuildOptions = {},
  ): void {
    const geo = new THREE.BoxGeometry(w, h, d);
    tileBoxUVs(geo, w, h, d, opts.uvScale ?? MAT_DEFS[mat]?.uvScale ?? 0.45);
    this.add(geo, mat, x, y, z, opts);
    if (opts.collide !== false) {
      this.colliders.push(makeBox(x, y, z, w, h, d));
      if ((opts.minimap ?? true) && h >= 1.2 && y - h / 2 < 2.2) {
        this.minimapWalls.push({ x, z, w, d });
      }
    }
  }

  /** Solid wall between two points (axis aligned). */
  wall(x1: number, z1: number, x2: number, z2: number, height: number, thickness: number, mat: string, y0 = 0): void {
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const w = Math.max(Math.abs(x2 - x1), thickness);
    const d = Math.max(Math.abs(z2 - z1), thickness);
    this.addBox(cx, y0 + height / 2, cz, w, height, d, mat);
  }

  stairs(
    cx: number,
    cz: number,
    dir: 'x+' | 'x-' | 'z+' | 'z-',
    width: number,
    steps: number,
    rise: number,
    run: number,
    mat: string,
    y0 = 0,
  ): void {
    const sign = dir === 'x+' || dir === 'z+' ? 1 : -1;
    const alongX = dir === 'x+' || dir === 'x-';
    for (let i = 0; i < steps; i++) {
      const h = (i + 1) * rise;
      const off = (i + 0.5) * run * sign;
      const px = alongX ? cx + off : cx;
      const pz = alongX ? cz : cz + off;
      const w = alongX ? run : width;
      const d = alongX ? width : run;
      this.addBox(px, y0 + h / 2, pz, w, h, d, mat);
    }
  }

  container(x: number, y: number, z: number, axis: 'x' | 'z', tone: 'blue' | 'red' | 'grey'): void {
    const mat = tone === 'blue' ? 'containerBlue' : tone === 'red' ? 'containerRed' : 'containerGrey';
    const long = 6.1;
    const short = 2.45;
    const w = axis === 'x' ? long : short;
    const d = axis === 'x' ? short : long;
    this.addBox(x, y + 1.25, z, w, 2.5, d, mat);
    // door detail at one end
    const dx = axis === 'x' ? x + long / 2 + 0.03 : x;
    const dz = axis === 'x' ? z : z + long / 2 + 0.03;
    const dw = axis === 'x' ? 0.1 : 2.1;
    const dd = axis === 'x' ? 2.1 : 0.1;
    this.addBox(dx, y + 1.25, dz, dw, 2.3, dd, 'steelDark', { collide: false, minimap: false });
  }

  crate(x: number, y: number, z: number, s = 1.15, rotY = 0): void {
    this.addBox(x, y + s / 2, z, s, s, s, 'wood', { rotY });
  }

  crateStack(x: number, y: number, z: number): void {
    this.crate(x, y, z, 1.2);
    this.crate(x + 1.25, y, z, 1.2, 0.2);
    this.crate(x, y + 1.2, z, 1.1, 0.5);
  }

  barrier(x: number, z: number, rotY: number, tone: 'concrete' | 'yellow' = 'concrete'): void {
    const mat = tone === 'yellow' ? 'paintYellow' : 'concrete';
    this.addBox(x, 0.55, z, 2.0, 1.1, 0.45, mat, { rotY });
    this.addBox(x, 1.25, z, 2.0, 0.28, 0.5, tone === 'yellow' ? 'paintOrange' : 'concretePaint', {
      rotY,
      collide: false,
      minimap: false,
    });
  }

  sandbags(x: number, z: number, rotY: number): void {
    for (let row = 0; row < 3; row++) {
      const count = 4 - row;
      for (let i = 0; i < count; i++) {
        this.addBox(x + (i - (count - 1) / 2) * 0.62, 0.2 + row * 0.3, z, 0.6, 0.28, 0.42, 'paintYellow', {
          rotY,
          collide: row === 0,
          minimap: false,
        });
      }
    }
  }

  drum(x: number, z: number, y = 0, color = 'paintYellow'): void {
    this.add(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 12), color, x, y + 0.45, z, { collide: false });
    this.add(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 12), 'steelDark', x, y + 0.72, z, { collide: false });
    this.add(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 12), 'steelDark', x, y + 0.18, z, { collide: false });
  }

  cone(x: number, z: number): void {
    this.add(new THREE.ConeGeometry(0.22, 0.55, 10), 'paintOrange', x, 0.3, z, { collide: false });
    this.add(new THREE.BoxGeometry(0.5, 0.04, 0.5), 'dark', x, 0.03, z, { collide: false, minimap: false });
  }

  scaffoldTower(x: number, z: number, w: number, d: number, levels: number, levelH: number): void {
    const t = 0.09;
    const h = levels * levelH;
    const legs: [number, number][] = [
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [-w / 2, d / 2],
      [w / 2, d / 2],
    ];
    for (const [lx, lz] of legs) {
      this.addBox(x + lx, h / 2, z + lz, t, h, t, 'steelDark', { collide: false, minimap: false });
    }
    for (let l = 1; l <= levels; l++) {
      const y = l * levelH;
      for (const [lx, lz] of legs) {
        this.addBox(x + lx, y, z + lz, t, t, d, 'steelDark', { collide: false, minimap: false });
        this.addBox(x + lx, y, z + lz, w, t, t, 'steelDark', { collide: false, minimap: false });
      }
      // diagonal braces
      const brace1 = new THREE.BoxGeometry(0.06, Math.hypot(d, levelH), 0.06);
      this.add(brace1, 'steelDark', x - w / 2, y - levelH / 2, z, { rotY: 0, collide: false });
      const brace2 = new THREE.BoxGeometry(Math.hypot(w, levelH), 0.06, 0.06);
      this.add(brace2, 'steelDark', x, y - levelH / 2, z - d / 2, { rotY: 0, collide: false });
      // platform
      this.addBox(x, y - 0.08, z, w, 0.12, d, 'hazard', { minimap: false });
      // guard rails
      this.addBox(x, y + 0.55, z - d / 2, w, 0.07, 0.07, 'paintYellow', { collide: false, minimap: false });
      this.addBox(x, y + 0.55, z + d / 2, w, 0.07, 0.07, 'paintYellow', { collide: false, minimap: false });
      this.addBox(x - w / 2, y + 0.55, z, 0.07, 0.07, d, 'paintYellow', { collide: false, minimap: false });
      this.addBox(x + w / 2, y + 0.55, z, 0.07, 0.07, d, 'paintYellow', { collide: false, minimap: false });
    }
  }

  finalize(): THREE.Group {
    for (const [key, geos] of this.parts) {
      const merged = BufferGeometryUtils.mergeGeometries(geos, false);
      if (!merged) continue;
      geos.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, getMat(key));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = 'static_' + key;
      this.group.add(mesh);
    }
    this.parts.clear();
    return this.group;
  }
}
