import * as THREE from 'three';

export interface WeaponSpec {
  id: string;
  name: string;
  kind: 'rifle' | 'dmr' | 'smg';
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

export const WEAPONS: WeaponSpec[] = [
  {
    id: 'ar9',
    name: 'VANGUARD AR-9',
    kind: 'rifle',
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
];

export function weaponById(id: string): WeaponSpec {
  return WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];
}

const gunCache = new Map<string, THREE.Group>();

function mat(color: number, rough = 0.6, metal = 0.35): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

/** Original fictional weapon models built from primitives. */
export function buildGun(kind: 'rifle' | 'dmr' | 'smg'): THREE.Group {
  const cached = gunCache.get(kind);
  if (cached) return cached.clone();

  const g = new THREE.Group();
  const body = mat(0x25282c, 0.55, 0.5);
  const metalDark = mat(0x1b1e21, 0.4, 0.75);
  const accent = mat(0x3c4147, 0.45, 0.7);
  const gripMat = mat(0x15181a, 0.85, 0.15);

  const isDmr = kind === 'dmr';
  const isSmg = kind === 'smg';
  const bodyLen = isDmr ? 0.62 : isSmg ? 0.36 : 0.48;

  // receiver
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, bodyLen), body);
  receiver.position.set(0, 0, -bodyLen * 0.35);
  g.add(receiver);

  // upper rail
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, bodyLen * 0.9), accent);
  rail.position.set(0, 0.07, -bodyLen * 0.35);
  g.add(rail);

  // barrel
  const barrelLen = isDmr ? 0.55 : isSmg ? 0.26 : 0.4;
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

  // magazine
  const magH = isSmg ? 0.16 : 0.22;
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.05, magH, 0.075), metalDark);
  mag.position.set(0, -0.055 - magH / 2 + 0.03, -bodyLen * 0.34);
  mag.rotation.x = -0.06;
  mag.name = 'magazine';
  g.add(mag);

  // pistol grip
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.14, 0.06), gripMat);
  grip.position.set(0, -0.09, -0.03);
  grip.rotation.x = 0.32;
  g.add(grip);

  // stock
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, isSmg ? 0.14 : 0.24), body);
  stock.position.set(0, -0.01, 0.12);
  g.add(stock);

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
export function gripPoints(kind: 'rifle' | 'dmr' | 'smg'): { right: THREE.Vector3; left: THREE.Vector3 } {
  const bodyLen = kind === 'dmr' ? 0.62 : kind === 'smg' ? 0.36 : 0.48;
  const barrelLen = kind === 'dmr' ? 0.55 : kind === 'smg' ? 0.26 : 0.4;
  return {
    right: new THREE.Vector3(0, -0.09, -0.03),
    left: new THREE.Vector3(0, -0.02, -bodyLen * 0.72 - barrelLen * 0.3),
  };
}
