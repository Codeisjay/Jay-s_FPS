import * as THREE from 'three';

export interface WeaponSpec {
  id: string;
  name: string;
  kind: 'rifle' | 'dmr' | 'smg';
  model: WeaponModelKind;
  unlockLevel: number;
  purchasePrice?: number;
  damage: number;
  headMult: number;
  rpm: number;
  auto: boolean;
  mag: number;
  reserve: number;
  reloadTime: number;
  /** radians of cone spread while hip-firing */
  spread: number;
  /** radians of cone spread while aiming */
  aimSpread: number;
  recoil: number;
  /** movement speed multiplier while carried */
  mobility: number;
  range: number;
  falloffStart: number;
  minDamageMult: number;
  tracerColor: number;
}

export type WeaponModelKind = 'rifle' | 'dmr' | 'smg' | 'shotgun' | 'lmg' | 'pistol';

export const WEAPONS: WeaponSpec[] = [
  {
    id: 'ar9',
    name: 'VANGUARD AR-9',
    kind: 'rifle',
    model: 'rifle',
    unlockLevel: 1,
    damage: 24,
    headMult: 2.1,
    rpm: 660,
    auto: true,
    mag: 30,
    reserve: 150,
    reloadTime: 2.0,
    spread: 0.022,
    aimSpread: 0.0055,
    recoil: 1.0,
    mobility: 1.0,
    range: 90,
    falloffStart: 34,
    minDamageMult: 0.62,
    tracerColor: 0xffd9a0,
  },
  {
    id: 'dmr12',
    name: 'LONGSHADOW DMR-12',
    kind: 'dmr',
    model: 'dmr',
    unlockLevel: 3,
    purchasePrice: 1000,
    damage: 58,
    headMult: 2.3,
    rpm: 150,
    auto: false,
    mag: 10,
    reserve: 50,
    reloadTime: 2.6,
    spread: 0.028,
    aimSpread: 0.0022,
    recoil: 2.6,
    mobility: 0.9,
    range: 140,
    falloffStart: 60,
    minDamageMult: 0.8,
    tracerColor: 0xfff0c0,
  },
  {
    id: 'smg7',
    name: 'BREACHER SMG-7',
    kind: 'smg',
    model: 'smg',
    unlockLevel: 2,
    purchasePrice: 500,
    damage: 17,
    headMult: 1.8,
    rpm: 920,
    auto: true,
    mag: 36,
    reserve: 180,
    reloadTime: 1.7,
    spread: 0.03,
    aimSpread: 0.012,
    recoil: 0.65,
    mobility: 1.1,
    range: 60,
    falloffStart: 18,
    minDamageMult: 0.5,
    tracerColor: 0xffc080,
  },
  {
    id: 'm9pistol',
    name: 'M9 SERVICE PISTOL',
    kind: 'smg',
    model: 'pistol',
    unlockLevel: 2,
    purchasePrice: 400,
    damage: 29,
    headMult: 2.1,
    rpm: 360,
    auto: false,
    mag: 15,
    reserve: 75,
    reloadTime: 1.65,
    spread: 0.024,
    aimSpread: 0.007,
    recoil: 1.2,
    mobility: 1.08,
    range: 70,
    falloffStart: 24,
    minDamageMult: 0.55,
    tracerColor: 0xffc080,
  },
  {
    id: 'ak47',
    name: 'KALASHNIKOV AK-47',
    kind: 'rifle',
    model: 'rifle',
    unlockLevel: 3,
    purchasePrice: 850,
    damage: 29,
    headMult: 2.1,
    rpm: 600,
    auto: true,
    mag: 30,
    reserve: 120,
    reloadTime: 2.3,
    spread: 0.03,
    aimSpread: 0.007,
    recoil: 1.35,
    mobility: 0.96,
    range: 100,
    falloffStart: 40,
    minDamageMult: 0.6,
    tracerColor: 0xffd9a0,
  },
  {
    id: 'breach12',
    name: 'BREACH-12 SHOTGUN',
    kind: 'dmr',
    model: 'shotgun',
    unlockLevel: 4,
    purchasePrice: 800,
    damage: 72,
    headMult: 1.45,
    rpm: 78,
    auto: false,
    mag: 8,
    reserve: 40,
    reloadTime: 2.8,
    spread: 0.11,
    aimSpread: 0.065,
    recoil: 2.3,
    mobility: 0.88,
    range: 34,
    falloffStart: 9,
    minDamageMult: 0.2,
    tracerColor: 0xffbd70,
  },
  {
    id: 'ravenlmg',
    name: 'RAVEN LMG',
    kind: 'rifle',
    model: 'lmg',
    unlockLevel: 5,
    purchasePrice: 1400,
    damage: 20,
    headMult: 2,
    rpm: 600,
    auto: true,
    mag: 60,
    reserve: 180,
    reloadTime: 3.7,
    spread: 0.035,
    aimSpread: 0.011,
    recoil: 1.3,
    mobility: 0.78,
    range: 100,
    falloffStart: 42,
    minDamageMult: 0.58,
    tracerColor: 0xffd9a0,
  },
  {
    id: 'm24sniper',
    name: 'M24 SNIPER RIFLE',
    kind: 'dmr',
    model: 'dmr',
    unlockLevel: 5,
    purchasePrice: 1400,
    damage: 100,
    headMult: 2.5,
    rpm: 52,
    auto: false,
    mag: 5,
    reserve: 25,
    reloadTime: 3.2,
    spread: 0.032,
    aimSpread: 0.0016,
    recoil: 3.2,
    mobility: 0.82,
    range: 180,
    falloffStart: 90,
    minDamageMult: 0.78,
    tracerColor: 0xfff0c0,
  },
  {
    id: 'viper45',
    name: 'VIPER .45',
    kind: 'smg',
    model: 'pistol',
    unlockLevel: 6,
    purchasePrice: 550,
    damage: 36,
    headMult: 2,
    rpm: 260,
    auto: false,
    mag: 12,
    reserve: 72,
    reloadTime: 1.65,
    spread: 0.026,
    aimSpread: 0.008,
    recoil: 1.5,
    mobility: 1.04,
    range: 75,
    falloffStart: 28,
    minDamageMult: 0.6,
    tracerColor: 0xffc080,
  },
];

export function weaponById(id: string): WeaponSpec {
  return WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];
}

const gunCache = new Map<string, THREE.Group>();

export function gunDimensions(kind: WeaponModelKind) {
  switch (kind) {
    case 'dmr':
      return { bodyLen: 0.62, barrelLen: 0.55, magHeight: 0.22 };
    case 'smg':
      return { bodyLen: 0.36, barrelLen: 0.26, magHeight: 0.16 };
    case 'shotgun':
      return { bodyLen: 0.55, barrelLen: 0.34, magHeight: 0.16 };
    case 'lmg':
      return { bodyLen: 0.68, barrelLen: 0.48, magHeight: 0.3 };
    case 'pistol':
      return { bodyLen: 0.3, barrelLen: 0.22, magHeight: 0.16 };
    default:
      return { bodyLen: 0.48, barrelLen: 0.4, magHeight: 0.22 };
  }
}

function mat(color: number, rough = 0.6, metal = 0.35): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

/** Original fictional weapon models built from primitives. */
export function buildGun(kind: WeaponModelKind): THREE.Group {
  const cached = gunCache.get(kind);
  if (cached) return cached.clone();

  const g = new THREE.Group();
  const body = mat(0x25282c, 0.55, 0.5);
  const metalDark = mat(0x1b1e21, 0.4, 0.75);
  const accent = mat(0x3c4147, 0.45, 0.7);
  const gripMat = mat(0x15181a, 0.85, 0.15);

  const { bodyLen, barrelLen, magHeight } = gunDimensions(kind);
  const isSmg = kind === 'smg';

  // receiver
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, bodyLen), body);
  receiver.position.set(0, 0, -bodyLen * 0.35);
  g.add(receiver);

  // upper rail
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, bodyLen * 0.9), accent);
  rail.position.set(0, 0.07, -bodyLen * 0.35);
  g.add(rail);

  // barrel
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, barrelLen, 8), metalDark);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.008, -bodyLen * 0.72 - barrelLen * 0.4);
  g.add(barrel);

  const brake = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.09), metalDark);
  brake.position.set(0, 0.008, -bodyLen * 0.72 - barrelLen - 0.02);
  g.add(brake);

  // handguard
  const hg = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.068, barrelLen * 0.62), accent);
  hg.position.set(0, 0.008, -bodyLen * 0.72 - barrelLen * 0.34);
  g.add(hg);
  if (kind === 'shotgun') {
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.075, barrelLen * 0.32), gripMat);
    pump.position.set(0, -0.035, -bodyLen * 0.72 - barrelLen * 0.25);
    g.add(pump);
  }

  // magazine
  const mag = new THREE.Mesh(new THREE.BoxGeometry(kind === 'lmg' ? 0.07 : 0.05, magHeight, kind === 'lmg' ? 0.11 : 0.075), metalDark);
  mag.position.set(0, -0.055 - magHeight / 2 + 0.03, -bodyLen * 0.34);
  mag.rotation.x = -0.06;
  mag.name = 'magazine';
  g.add(mag);

  // pistol grip
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.14, 0.06), gripMat);
  grip.position.set(0, -0.09, -0.03);
  grip.rotation.x = 0.32;
  g.add(grip);

  // stock
  if (kind !== 'pistol') {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, isSmg ? 0.14 : kind === 'lmg' ? 0.27 : 0.24), body);
    stock.position.set(0, -0.01, 0.12);
    g.add(stock);
  }

  // optic
  const optic = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, 0.13), metalDark);
  optic.position.set(0, 0.115, -bodyLen * 0.42);
  g.add(optic);
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(0.02, 12),
    new THREE.MeshBasicMaterial({ color: 0x66ddff, transparent: true, opacity: 0.65 }),
  );
  lens.position.set(0, 0.115, -bodyLen * 0.42 - 0.066);
  g.add(lens);

  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = false;
    }
  });

  gunCache.set(kind, g);
  const out = g.clone(true);
  return out;
}

/** Where the hands should grip this gun, in gun-local space. */
export function gripPoints(kind: WeaponModelKind): { right: THREE.Vector3; left: THREE.Vector3 } {
  const { bodyLen, barrelLen } = gunDimensions(kind);
  return {
    right: new THREE.Vector3(0, -0.09, -0.03),
    left: new THREE.Vector3(0, -0.02, -bodyLen * 0.72 - barrelLen * 0.3),
  };
}
