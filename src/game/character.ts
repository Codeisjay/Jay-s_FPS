import * as THREE from 'three';
import { fabricTexture } from './textures';
import { buildGun, weaponById, type WeaponSpec } from './weapons';
import { clamp, lerp } from './geom';

export interface TeamStyle {
  id: 'blue' | 'red';
  name: string;
  uniform: string;
  uniformDark: string;
  vest: string;
  pack: string;
  helmet: string;
  accent: number;
  glow: string;
}

export const TEAMS: Record<'blue' | 'red', TeamStyle> = {
  blue: {
    id: 'blue',
    name: 'NOVA VECTOR',
    uniform: '#20304a',
    uniformDark: '#16202f',
    vest: '#121a26',
    pack: '#1b2430',
    helmet: '#151d29',
    accent: 0x4aa3ff,
    glow: 'rgba(90,170,255,0.9)',
  },
  red: {
    id: 'red',
    name: 'IRON MERIDIAN',
    uniform: '#52342e',
    uniformDark: '#322421',
    vest: '#282323',
    pack: '#3a302a',
    helmet: '#3f2a25',
    accent: 0xff6a3c,
    glow: 'rgba(255,110,70,0.9)',
  },
};

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  upper: THREE.Group;
  hips: THREE.Group;
  head: THREE.Group;
  legL: { thigh: THREE.Group; knee: THREE.Group; ankle: THREE.Group };
  legR: { thigh: THREE.Group; knee: THREE.Group; ankle: THREE.Group };
  armL: { shoulder: THREE.Group; elbow: THREE.Group };
  armR: { shoulder: THREE.Group; elbow: THREE.Group };
  gunMount: THREE.Group;
  gun: THREE.Group;
  magazine: THREE.Object3D | null;
  muzzle: THREE.Object3D;
  flash: THREE.Sprite;
  nameplate: THREE.Sprite;
  enemyPointer: THREE.Sprite;
  uniforms: THREE.MeshStandardMaterial[];
  phase: number;
  hitFlash: number;
  gunKind: WeaponSpec['kind'];
  setWeapon(kind: WeaponSpec['kind']): void;
  dispose(): void;
}

const UP_AXIS = new THREE.Vector3(0, -1, 0);
const L1_ARM = 0.3;
const L2_ARM = 0.28;

function stdMat(color: string | number, rough = 0.75, metal = 0.1, map?: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: rough, metalness: metal });
  if (map) m.map = map;
  return m;
}

function solveTwoBone(
  shoulderPos: THREE.Vector3,
  target: THREE.Vector3,
  pole: THREE.Vector3,
  shoulder: THREE.Group,
  elbow: THREE.Group,
) {
  const d = new THREE.Vector3().subVectors(target, shoulderPos);
  let dist = d.length();
  const maxReach = L1_ARM + L2_ARM - 0.02;
  if (dist > maxReach) dist = maxReach;
  if (dist < 0.08) dist = 0.08;
  const dir = d.normalize();
  const cosElbow = clamp((L1_ARM * L1_ARM + dist * dist - L2_ARM * L2_ARM) / (2 * L1_ARM * dist), -1, 1);
  const elbowAngle = Math.acos(cosElbow);
  const axis = new THREE.Vector3().crossVectors(dir, pole);
  if (axis.lengthSq() < 1e-6) axis.set(0, 1, 0);
  axis.normalize();
  const upperDir = dir.clone().applyAxisAngle(axis, elbowAngle).normalize();
  shoulder.quaternion.setFromUnitVectors(UP_AXIS, upperDir);
  const elbowPos = shoulderPos.clone().addScaledVector(upperDir, L1_ARM);
  const foreDir = new THREE.Vector3().subVectors(target, elbowPos).normalize();
  const inv = shoulder.quaternion.clone().invert();
  elbow.quaternion.copy(inv.multiply(new THREE.Quaternion().setFromUnitVectors(UP_AXIS, foreDir)));
}

function nameplateSprite(name: string, color: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(8,12,18,0.72)';
  ctx.beginPath();
  ctx.roundRect(4, 12, 248, 40, 8);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.toUpperCase(), 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }),
  );
  spr.scale.set(1.15, 0.29, 1);
  spr.position.set(0, 0.42, 0);
  spr.renderOrder = 10;
  return spr;
}

let enemyPointerTexture: THREE.Texture | null = null;

function makeEnemyPointer(): THREE.Sprite {
  if (!enemyPointerTexture) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const glow = ctx.createRadialGradient(32, 30, 2, 32, 30, 31);
    glow.addColorStop(0, 'rgba(255,35,55,0.55)');
    glow.addColorStop(1, 'rgba(255,25,45,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);
    const fill = ctx.createLinearGradient(0, 7, 0, 56);
    fill.addColorStop(0, '#fff0f0');
    fill.addColorStop(0.18, '#ff5261');
    fill.addColorStop(1, '#c90020');
    ctx.shadowColor = '#ff1c36';
    ctx.shadowBlur = 12;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(32, 6);
    ctx.lineTo(53, 47);
    ctx.lineTo(32, 40);
    ctx.lineTo(11, 47);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,245,245,0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    enemyPointerTexture = new THREE.CanvasTexture(c);
    enemyPointerTexture.colorSpace = THREE.SRGBColorSpace;
  }

  const pointer = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: enemyPointerTexture,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      fog: false,
      sizeAttenuation: false,
    }),
  );
  pointer.scale.set(0.075, 0.09, 1);
  pointer.position.set(0, 2.18, 0);
  pointer.renderOrder = 12;
  pointer.visible = false;
  return pointer;
}

export function buildCharacter(team: 'blue' | 'red', name: string, weapon: WeaponSpec['kind']): CharacterRig {
  const style = TEAMS[team];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const uniformMat = stdMat(style.uniform, 0.85, 0.05, fabricTexture(style.uniform));
  const uniformDarkMat = stdMat(style.uniformDark, 0.9, 0.05, fabricTexture(style.uniformDark));
  const vestMat = stdMat(style.vest, 0.62, 0.12);
  const packMat = stdMat(style.pack, 0.8, 0.08);
  const helmetMat = stdMat(style.helmet, 0.55, 0.2);
  const skinMat = stdMat('#b98a6a', 0.85, 0.02);
  const bootMat = stdMat('#1a1a1c', 0.7, 0.15);
  const gloveMat = stdMat(team === 'blue' ? '#1a2230' : '#3a3b30', 0.8, 0.08);
  const accentMat = new THREE.MeshStandardMaterial({
    color: style.accent,
    emissive: new THREE.Color(style.accent),
    emissiveIntensity: 0.9,
    roughness: 0.4,
  });

  const uniforms = [uniformMat, uniformDarkMat, vestMat, packMat, helmetMat, bootMat, gloveMat];

  const castShadows = (o: THREE.Object3D) =>
    o.traverse((c) => {
      if (c instanceof THREE.Mesh) c.castShadow = true;
    });

  // ---------------------------------------------------------------- hips / legs
  const hips = new THREE.Group();
  hips.position.y = 0.92;
  body.add(hips);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.24, 0.24), uniformDarkMat);
  pelvis.position.y = -0.02;
  hips.add(pelvis);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.27), bootMat);
  belt.position.y = -0.13;
  hips.add(belt);

  const mkLeg = (side: number) => {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.11, -0.06, 0);
    hips.add(thigh);
    const thighMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.2, 4, 10), uniformMat);
    thighMesh.position.y = -0.16;
    thigh.add(thighMesh);
    const knee = new THREE.Group();
    knee.position.y = -0.34;
    thigh.add(knee);
    const shinMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.26, 4, 10), uniformMat);
    shinMesh.position.y = -0.17;
    knee.add(shinMesh);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.11, 0.13), vestMat);
    pad.position.set(0, -0.02, 0.02);
    knee.add(pad);
    const ankle = new THREE.Group();
    ankle.position.y = -0.44;
    knee.add(ankle);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.27), bootMat);
    boot.position.set(0, -0.05, 0.05);
    ankle.add(boot);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.29), bootMat);
    sole.position.set(0, -0.13, 0.05);
    ankle.add(sole);
    return { thigh, knee, ankle };
  };
  const legL = mkLeg(-1);
  const legR = mkLeg(1);

  // ---------------------------------------------------------------- upper body
  // the torso hangs off the hips so crouching lowers the whole upper body
  const upper = new THREE.Group();
  upper.position.y = 0.5;
  hips.add(upper);

  const abdomen = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.22), uniformMat);
  abdomen.position.y = -0.3;
  upper.add(abdomen);
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.24), uniformMat);
  chest.position.y = -0.1;
  upper.add(chest);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.3), vestMat);
  vest.position.set(0, -0.07, 0.005);
  upper.add(vest);
  for (let i = 0; i < 3; i++) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.08), packMat);
    pouch.position.set(-0.13 + i * 0.13, -0.13, 0.17);
    upper.add(pouch);
  }
  const radio = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.05), bootMat);
  radio.position.set(0.16, 0.02, -0.13);
  upper.add(radio);
  const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.14), packMat);
  backplate.position.set(0, -0.1, -0.21);
  upper.add(backplate);
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.18), packMat);
  backpack.position.set(0, -0.12, -0.3);
  upper.add(backpack);
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 8), uniformDarkMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.12, -0.32);
  upper.add(bedroll);
  const shoulderPadL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.24), vestMat);
  shoulderPadL.position.set(-0.26, 0.09, 0.01);
  upper.add(shoulderPadL);
  const shoulderPadR = shoulderPadL.clone();
  shoulderPadR.position.x = 0.26;
  upper.add(shoulderPadR);
  const teamBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.26), accentMat);
  teamBar.position.set(team === 'blue' ? -0.3 : 0.3, 0.02, -0.1);
  upper.add(teamBar);
  const chestMark = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.035), accentMat);
  chestMark.position.set(team === 'blue' ? -0.12 : 0.12, 0.055, 0.17);
  upper.add(chestMark);
  for (const side of [-1, 1]) {
    const shoulderMark = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.035), accentMat);
    shoulderMark.position.set(side * 0.26, 0.09, 0.14);
    upper.add(shoulderMark);
  }

  // head
  const head = new THREE.Group();
  head.position.set(0, 0.2, 0.01);
  upper.add(head);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 8), skinMat);
  neck.position.set(0, -0.08, 0);
  head.add(neck);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), skinMat);
  skull.scale.set(1, 1.15, 1.05);
  skull.position.y = 0.03;
  head.add(skull);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.128, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), helmetMat);
  helmet.position.y = 0.045;
  head.add(helmet);
  const helmetRim = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.018, 6, 16), helmetMat);
  helmetRim.rotation.x = Math.PI / 2;
  helmetRim.position.y = 0.02;
  head.add(helmetRim);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.05, 0.05), bootMat);
  visor.position.set(0, 0.05, 0.1);
  head.add(visor);
  const lens = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.032, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x2a3f55, emissive: style.accent, emissiveIntensity: 0.5, roughness: 0.2 }),
  );
  lens.position.set(0, 0.05, 0.13);
  head.add(lens);
  const earcupL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.08), helmetMat);
  earcupL.position.set(-0.115, 0.02, 0);
  head.add(earcupL);
  const earcupR = earcupL.clone();
  earcupR.position.x = 0.115;
  head.add(earcupR);

  // arms (two-bone IK driven)
  const mkArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.25, 0.06, 0.02);
    upper.add(shoulder);
    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.17, 4, 10), uniformMat);
    upperArm.position.y = -0.15;
    shoulder.add(upperArm);
    const teamBand = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 8, 20), accentMat);
    teamBand.rotation.x = Math.PI / 2;
    teamBand.position.y = -0.15;
    shoulder.add(teamBand);
    const elbow = new THREE.Group();
    elbow.position.y = -L1_ARM;
    shoulder.add(elbow);
    const foreArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.16, 4, 10), uniformMat);
    foreArm.position.y = -0.13;
    elbow.add(foreArm);
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.13, 0.09), gloveMat);
    glove.position.y = -L2_ARM - 0.03;
    elbow.add(glove);
    return { shoulder, elbow };
  };
  const armR = mkArm(-1);
  const armL = mkArm(1);

  // weapon
  const gunMount = new THREE.Group();
  gunMount.position.set(-0.15, 0.01, 0.08);
  upper.add(gunMount);
  const gun = buildGun(weapon);
  gun.rotation.y = Math.PI;
  gunMount.add(gun);
  const muzzle = new THREE.Object3D();
  const bodyLen = weapon === 'dmr' ? 0.62 : weapon === 'smg' ? 0.36 : 0.48;
  const barrelLen = weapon === 'dmr' ? 0.55 : weapon === 'smg' ? 0.26 : 0.4;
  muzzle.position.set(0, 0.008, bodyLen * 0.72 + barrelLen + 0.08);
  gunMount.add(muzzle);

  const flashMat = new THREE.SpriteMaterial({
    color: 0xffd08a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flash = new THREE.Sprite(flashMat);
  flash.scale.set(0.5, 0.5, 1);
  flash.position.set(0, 0.01, bodyLen * 0.72 + barrelLen + 0.1);
  gunMount.add(flash);

  const nameplate = nameplateSprite(name, style.glow);
  nameplate.position.set(0, 2.05, 0);
  root.add(nameplate);
  const enemyPointer = makeEnemyPointer();
  root.add(enemyPointer);

  castShadows(root);

  const rig: CharacterRig = {
    root,
    body,
    upper,
    hips,
    head,
    legL,
    legR,
    armL,
    armR,
    gunMount,
    gun,
    magazine: gun.getObjectByName('magazine') ?? null,
    muzzle,
    flash,
    nameplate,
    enemyPointer,
    uniforms,
    phase: Math.random() * 6,
    hitFlash: 0,
    gunKind: weapon,
    setWeapon(kind: WeaponSpec['kind']) {
      if (kind === rig.gunKind) return;
      const spec = weaponById(kind);
      rig.gunKind = spec.kind;
      gunMount.remove(rig.gun);
      const newGun = buildGun(spec.kind);
      newGun.rotation.y = Math.PI;
      gunMount.add(newGun);
      rig.gun = newGun;
      rig.magazine = newGun.getObjectByName('magazine') ?? null;
      const bl = spec.kind === 'dmr' ? 0.62 : spec.kind === 'smg' ? 0.36 : 0.48;
      const brl = spec.kind === 'dmr' ? 0.55 : spec.kind === 'smg' ? 0.26 : 0.4;
      muzzle.position.set(0, 0.008, bl * 0.72 + brl + 0.08);
      flash.position.set(0, 0.01, bl * 0.72 + brl + 0.1);
    },
    dispose() {
      root.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
        }
      });
      uniforms.forEach((m) => m.dispose());
      nameplate.material.map?.dispose();
      nameplate.material.dispose();
      enemyPointer.material.dispose();
    },
  };

  return rig;
}

export interface AnimState {
  dt: number;
  time: number;
  speed: number;
  moving: boolean;
  sprinting: boolean;
  crouch: number;
  airborne: boolean;
  aimPitch: number;
  aiming: boolean;
  reloadProgress: number; // -1 when not reloading
  fireKick: number;
  dead: boolean;
  deathT: number;
  yaw: number;
}

const GRIP_RIGHT = new THREE.Vector3(-0.15, -0.08, 0.11);
const GRIP_LEFT = new THREE.Vector3(-0.02, -0.02, 0.44);
const SHOULDER_R = new THREE.Vector3(-0.25, 0.06, 0.02);
const SHOULDER_L = new THREE.Vector3(0.25, 0.06, 0.02);
const POLE_R = new THREE.Vector3(-0.9, -0.35, 0.25);
const POLE_L = new THREE.Vector3(0.9, -0.35, 0.25);

export function updateCharacter(rig: CharacterRig, s: AnimState) {
  const dt = Math.min(s.dt, 0.05);
  const crouch = s.crouch;

  if (s.moving && !s.airborne) {
    rig.phase += dt * (4.4 + s.speed * 1.35) * (s.sprinting ? 1.15 : 1);
  } else if (!s.moving) {
    rig.phase += dt * 1.6;
  }

  const swing = s.moving && !s.airborne ? clamp(s.speed / 3.0, 0.18, 1) : 0;
  const ph = rig.phase;

  // ---- legs
  const crouchThigh = 0.75 * crouch;
  const crouchKnee = -1.5 * crouch;
  const bob = Math.abs(Math.sin(ph)) * 0.045 * swing;

  for (const [leg, sign] of [
    [rig.legL, 1],
    [rig.legR, -1],
  ] as const) {
    const walk = Math.sin(ph) * sign;
    const thigh = crouchThigh + walk * 0.55 * swing;
    const knee = crouchKnee - Math.max(0, walk) * 1.05 * swing;
    leg.thigh.rotation.x = thigh;
    leg.knee.rotation.x = knee;
    leg.ankle.rotation.x = -(thigh + knee) * 0.45;
    leg.thigh.rotation.y = walk * 0.06 * swing;
  }

  // ---- body placement
  const hipY = 0.92 - 0.21 * crouch;
  rig.hips.position.y = hipY - bob * 0.6;
  rig.body.position.y = s.airborne ? -0.04 : 0;
  rig.body.rotation.z = lerp(rig.body.rotation.z, Math.sin(ph) * 0.045 * swing, 0.3);
  if (s.dead) {
    const t = clamp(s.deathT / 0.7, 0, 1);
    const ease = t * t;
    rig.body.rotation.x = -ease * 0.35;
    rig.body.rotation.z = ease * 1.45;
    rig.body.position.y = -ease * 0.62;
    rig.body.rotation.y = ease * 0.2;
    rig.upper.rotation.x = -0.2 * ease;
    rig.hips.position.y = hipY;
    rig.nameplate.visible = false;
    return;
  }

  // ---- upper body aim
  const aimLerp = s.aiming ? 1 : 0.35;
  rig.upper.rotation.x = -s.aimPitch * aimLerp - s.fireKick * 0.09;
  rig.upper.rotation.y = s.aiming ? 0 : 0.08;
  rig.upper.rotation.z = -0.03 - Math.sin(ph) * 0.02 * swing;
  rig.head.rotation.x = s.aimPitch * 0.5;
  rig.head.rotation.y = s.aiming ? 0 : -0.08;

  // ---- gun pose + recoil + reload
  const kick = s.fireKick;
  const aiming = s.aiming;
  rig.gunMount.position.x = lerp(-0.15, -0.11, aiming ? 1 : 0);
  rig.gunMount.position.y = 0.01 + kick * 0.012;
  rig.gunMount.position.z = 0.08 - kick * 0.06;
  rig.gunMount.rotation.x = kick * 0.16;
  rig.gunMount.rotation.z = 0;

  let reloadDip = 0;
  let magT = 0;
  if (s.reloadProgress >= 0) {
    const p = s.reloadProgress;
    reloadDip = Math.sin(Math.min(p * 1.15, 1) * Math.PI) * 1;
    magT = Math.sin(clamp((p - 0.25) / 0.45, 0, 1) * Math.PI);
    rig.gunMount.rotation.x += reloadDip * 0.22;
    rig.gunMount.rotation.z = reloadDip * 0.12;
  }
  if (rig.magazine) {
    rig.magazine.position.y = -0.055 - (rig.gunKind === 'smg' ? 0.16 : 0.22) / 2 + 0.03 - magT * 0.24;
  }

  // ---- arms via IK
  const rightTarget = GRIP_RIGHT.clone();
  rightTarget.x += kick * 0.02;
  rightTarget.y -= kick * 0.03 + reloadDip * 0.05;
  rightTarget.z -= kick * 0.05;
  const leftTarget = GRIP_LEFT.clone();
  leftTarget.y -= reloadDip * 0.22 + magT * 0.14;
  leftTarget.x -= reloadDip * 0.1;
  leftTarget.z -= reloadDip * 0.18;
  solveTwoBone(SHOULDER_R, rightTarget, POLE_R, rig.armR.shoulder, rig.armR.elbow);
  solveTwoBone(SHOULDER_L, leftTarget, POLE_L, rig.armL.shoulder, rig.armL.elbow);

  // ---- muzzle flash decay
  const fm = rig.flash.material as THREE.SpriteMaterial;
  fm.opacity = Math.max(0, fm.opacity - dt * 18);

  // ---- hit flash
  if (rig.hitFlash > 0) {
    rig.hitFlash = Math.max(0, rig.hitFlash - dt * 5);
    for (const m of rig.uniforms) m.emissive.setRGB(rig.hitFlash * 0.8, 0, 0);
  }
}

export function headHeight(crouch: number): number {
  return lerp(1.62, 1.41, crouch);
}
