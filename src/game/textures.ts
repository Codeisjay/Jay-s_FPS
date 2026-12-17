import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();

function noiseOverlay(
  ctx: CanvasRenderingContext2D,
  size: number,
  amount: number,
  alpha: number,
  dark = true,
) {
  for (let i = 0; i < amount; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * size * 0.04 + 1;
    const v = dark ? Math.random() * 60 : 200 + Math.random() * 55;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function grain(ctx: CanvasRenderingContext2D, size: number, count: number, alpha: number) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = `rgba(0,0,0,${alpha * Math.random()})`;
    ctx.fillRect(x, y, Math.random() * 3 + 1, Math.random() * 3 + 1);
  }
}

function canvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d') as CanvasRenderingContext2D];
}

function finish(c: HTMLCanvasElement, repeat: number, aniso = 8): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = aniso;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function concreteTexture(base: string, speck: string, repeat: number, seams: boolean): THREE.Texture {
  const size = 512;
  const [c, ctx] = canvas(size);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  noiseOverlay(ctx, size, 900, 0.16);
  noiseOverlay(ctx, size, 260, 0.1, false);
  ctx.strokeStyle = speck;
  ctx.globalAlpha = 0.28;
  for (let i = 0; i < 60; i++) {
    ctx.beginPath();
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 70, y + (Math.random() - 0.5) * 70);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (seams) {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, size, size);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();
  }
  grain(ctx, size, 2200, 0.12);
  return finish(c, repeat);
}

function metalTexture(base: string, repeat: number): THREE.Texture {
  const size = 512;
  const [c, ctx] = canvas(size);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 2) {
    ctx.fillStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.06})`;
    ctx.fillRect(0, y, size, 1);
    ctx.fillStyle = `rgba(0,0,0,${0.02 + Math.random() * 0.07})`;
    ctx.fillRect(0, y + 1, size, 1);
  }
  // rivets
  for (let x = 16; x < size; x += 64) {
    for (let y = 16; y < size; y += 64) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(x - 1, y - 1, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  noiseOverlay(ctx, size, 200, 0.08);
  return finish(c, repeat);
}

function woodTexture(repeat: number): THREE.Texture {
  const size = 512;
  const [c, ctx] = canvas(size);
  ctx.fillStyle = '#a8814e';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 120; i++) {
    const y = Math.random() * size;
    ctx.strokeStyle = `rgba(${90 + Math.random() * 40},${60 + Math.random() * 30},${25 + Math.random() * 20},0.5)`;
    ctx.lineWidth = 1 + Math.random() * 4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x < size; x += 24) {
      ctx.lineTo(x, y + Math.sin((x + i) * 0.05) * 3 + (Math.random() - 0.5) * 2);
    }
    ctx.stroke();
  }
  grain(ctx, size, 1200, 0.14);
  return finish(c, repeat);
}

function corrugatedTexture(base: string, repeat: number): THREE.Texture {
  const size = 512;
  const [c, ctx] = canvas(size);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 32) {
    const g = ctx.createLinearGradient(x, 0, x + 32, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.45)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 32, size);
  }
  noiseOverlay(ctx, size, 260, 0.1);
  return finish(c, repeat);
}

function hazardTexture(repeat: number): THREE.Texture {
  const size = 256;
  const [c, ctx] = canvas(size);
  ctx.fillStyle = '#d8a515';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#1a1a1a';
  for (let i = -size; i < size * 2; i += 48) {
    ctx.save();
    ctx.translate(i, 0);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(0, -size, 20, size * 3);
    ctx.restore();
  }
  grain(ctx, size, 500, 0.2);
  return finish(c, repeat);
}

function brickTexture(): THREE.Texture {
  const size = 512;
  const [c, ctx] = canvas(size);
  ctx.fillStyle = '#625950';
  ctx.fillRect(0, 0, size, size);
  const colors = ['#7b5545', '#865d4b', '#705044', '#916a53', '#684b40'];
  const brickW = 66;
  const brickH = 31;
  for (let row = 0; row < size / brickH; row++) {
    const offset = row % 2 ? -brickW / 2 : 0;
    for (let x = offset; x < size; x += brickW) {
      ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
      ctx.fillRect(x + 2, row * brickH + 2, brickW - 4, brickH - 4);
      ctx.fillStyle = 'rgba(255,230,200,0.08)';
      ctx.fillRect(x + 4, row * brickH + 4, brickW - 8, 2);
      if (Math.random() < 0.22) {
        ctx.strokeStyle = 'rgba(35,31,29,0.58)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const crackX = x + 12 + Math.random() * (brickW - 24);
        ctx.moveTo(crackX, row * brickH + 5);
        ctx.lineTo(crackX - 2, row * brickH + 13);
        ctx.lineTo(crackX + 3, row * brickH + 20);
        ctx.lineTo(crackX + 1, row * brickH + 26);
        ctx.stroke();
      }
    }
  }
  noiseOverlay(ctx, size, 800, 0.13);
  grain(ctx, size, 1800, 0.14);
  return finish(c, 1, 8);
}

function plasterTexture(): THREE.Texture {
  const size = 512;
  const [c, ctx] = canvas(size);
  ctx.fillStyle = '#8c877c';
  ctx.fillRect(0, 0, size, size);
  noiseOverlay(ctx, size, 1100, 0.12);
  for (let i = 0; i < 16; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 30 + Math.random() * 90;
    const stain = ctx.createRadialGradient(x, y, 2, x, y, r);
    stain.addColorStop(0, 'rgba(49,43,38,0.22)');
    stain.addColorStop(1, 'rgba(49,43,38,0)');
    ctx.fillStyle = stain;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.strokeStyle = 'rgba(45,40,36,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
    let x = Math.random() * size;
    let y = Math.random() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let step = 0; step < 5; step++) {
      x += (Math.random() - 0.5) * 24;
      y += 8 + Math.random() * 18;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  grain(ctx, size, 2200, 0.12);
  return finish(c, 1, 8);
}

export type TexKind =
  | 'concrete'
  | 'concreteWall'
  | 'concreteFloor'
  | 'brick'
  | 'plaster'
  | 'asphalt'
  | 'steel'
  | 'steelDark'
  | 'rust'
  | 'wood'
  | 'containerBlue'
  | 'containerRed'
  | 'containerGrey'
  | 'hazard'
  | 'scaffold';

export function getTexture(kind: TexKind): THREE.Texture {
  const hit = cache.get(kind);
  if (hit) return hit;
  let t: THREE.Texture;
  switch (kind) {
    case 'concrete':
      t = concreteTexture('#8f8f8c', '#6f6f6c', 1, false);
      break;
    case 'concreteWall':
      t = concreteTexture('#9a978f', '#74716a', 1, false);
      break;
    case 'concreteFloor':
      t = concreteTexture('#7d7c78', '#5f5e5a', 1, true);
      break;
    case 'brick':
      t = brickTexture();
      break;
    case 'plaster':
      t = plasterTexture();
      break;
    case 'asphalt':
      t = concreteTexture('#55565a', '#3e3f42', 1, false);
      break;
    case 'steel':
      t = metalTexture('#8d939b', 1);
      break;
    case 'steelDark':
      t = metalTexture('#5b6167', 1);
      break;
    case 'rust':
      t = metalTexture('#8a5a37', 1);
      break;
    case 'wood':
      t = woodTexture(1);
      break;
    case 'containerBlue':
      t = corrugatedTexture('#2f5c86', 1);
      break;
    case 'containerRed':
      t = corrugatedTexture('#8e3a30', 1);
      break;
    case 'containerGrey':
      t = corrugatedTexture('#6b6d63', 1);
      break;
    case 'hazard':
      t = hazardTexture(1);
      break;
    case 'scaffold':
    default:
      t = metalTexture('#7c7f78', 1);
      break;
  }
  cache.set(kind, t);
  return t;
}

/** Fabric-like texture for uniforms. */
export function fabricTexture(color: string): THREE.Texture {
  const key = 'fabric-' + color;
  const hit = cache.get(key);
  if (hit) return hit;
  const size = 256;
  const [c, ctx] = canvas(size);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    ctx.fillRect(0, y, size, 1);
  }
  for (let x = 0; x < size; x += 3) {
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(x, 0, 1, size);
  }
  noiseOverlay(ctx, size, 320, 0.14);
  const t = finish(c, 1, 4);
  cache.set(key, t);
  return t;
}

/** Radial glow sprite used for muzzle flashes / objective markers. */
export function glowTexture(inner: string, outer: string): THREE.Texture {
  const key = 'glow-' + inner + outer;
  const hit = cache.get(key);
  if (hit) return hit;
  const size = 128;
  const [c, ctx] = canvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.4, outer);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}
