import * as THREE from 'three';
import { buildGun } from './weapons';
import { fabricTexture } from './textures';
import { TEAMS } from './character';
import { clamp, lerp } from './geom';

interface ViewModelState {
  time: number;
  dt: number;
  speed: number;
  sprinting: boolean;
  crouching: number;
  airborne: boolean;
  aiming: boolean;
  reloadProgress: number;
}

function fabric(color: string) {
  return new THREE.MeshStandardMaterial({ color: 0xffffff, map: fabricTexture(color), roughness: 0.92 });
}

function glove(color: number) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.03 });
}

function segment(a: THREE.Vector3, b: THREE.Vector3, mesh: THREE.Mesh, geometryHeight: number) {
  const delta = b.clone().sub(a);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  mesh.scale.y = delta.length() / geometryHeight;
}

function makeArm(sleeveMaterial: THREE.Material, gloveMaterial: THREE.Material) {
  const group = new THREE.Group();
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 5, 12), sleeveMaterial);
  const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.067, 0.27, 5, 12), sleeveMaterial);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.069, 0.012, 8, 20), gloveMaterial);
  cuff.rotation.x = Math.PI / 2;
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), gloveMaterial);
  palm.scale.set(0.071, 0.045, 0.09);
  const fingers = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.055, 3, 7), gloveMaterial);
    finger.rotation.x = Math.PI / 2;
    finger.position.set(-0.043 + i * 0.029, -0.005, -0.065);
    fingers.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.055, 3, 7), gloveMaterial);
  thumb.rotation.set(0.3, 0, -0.95);
  thumb.position.set(0.08, -0.005, -0.015);
  const glove = new THREE.Group();
  glove.add(palm, fingers, thumb);
  group.add(upper, forearm, cuff, glove);
  group.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = false;
      object.receiveShadow = false;
    }
  });
  return { group, upper, forearm, cuff, glove };
}

export class PlayerViewModel {
  readonly root = new THREE.Group();
  readonly muzzle = new THREE.Object3D();

  private readonly leftArm: ReturnType<typeof makeArm>;
  private readonly rightArm: ReturnType<typeof makeArm>;
  private readonly gunHolder = new THREE.Group();
  private flash: THREE.Mesh;
  private gun: THREE.Group;
  private gunKind: 'rifle' | 'dmr' | 'smg';
  private fireFlash = 0;
  private interactionTime = 0;
  private weaponChange = 0;
  private sway = new THREE.Vector2();
  private bob = new THREE.Vector2();

  constructor(camera: THREE.PerspectiveCamera, team: 'blue' | 'red', kind: 'rifle' | 'dmr' | 'smg') {
    const sleeveMaterial = fabric(TEAMS[team].uniform);
    const gloveMaterial = glove(team === 'blue' ? 0x202a38 : 0x3a3b30);
    this.leftArm = makeArm(sleeveMaterial, gloveMaterial);
    this.rightArm = makeArm(sleeveMaterial, gloveMaterial);

    this.gunKind = kind;
    this.gun = buildGun(kind);
    this.gun.scale.setScalar(0.9);
    this.gunHolder.add(this.gun);
    this.root.add(this.leftArm.group, this.rightArm.group, this.gunHolder);

    this.muzzle.position.set(0, 0.008, -(kind === 'dmr' ? 0.62 * 0.72 + 0.55 : kind === 'smg' ? 0.36 * 0.72 + 0.26 : 0.48 * 0.72 + 0.4) - 0.08);
    this.gun.add(this.muzzle);
    this.flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffc36b, transparent: true, opacity: 0, depthWrite: false }),
    );
    this.flash.position.copy(this.muzzle.position);
    this.gun.add(this.flash);

    this.root.frustumCulled = false;
    this.root.renderOrder = 20;
    camera.add(this.root);
    this.updateArms(0, 0);
  }

  setWeapon(kind: 'rifle' | 'dmr' | 'smg') {
    if (kind === this.gunKind) return;
    this.gunHolder.clear();
    this.gunKind = kind;
    this.gun = buildGun(kind);
    this.gun.scale.setScalar(0.9);
    this.gunHolder.add(this.gun);
    const barrel = kind === 'dmr' ? 0.62 * 0.72 + 0.55 : kind === 'smg' ? 0.36 * 0.72 + 0.26 : 0.48 * 0.72 + 0.4;
    this.muzzle.position.set(0, 0.008, -barrel - 0.08);
    this.gun.add(this.muzzle);
    this.flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffc36b, transparent: true, opacity: 0, depthWrite: false }),
    );
    this.flash.position.copy(this.muzzle.position);
    this.gun.add(this.flash);
    this.weaponChange = 0.28;
  }

  fire() {
    this.fireFlash = 0.055;
  }

  interact() {
    this.interactionTime = 0.55;
  }

  getMuzzleWorldPosition(target: THREE.Vector3) {
    this.root.updateMatrixWorld(true);
    return this.muzzle.getWorldPosition(target);
  }

  update(state: ViewModelState) {
    const dt = Math.min(state.dt, 0.05);
    this.weaponChange = Math.max(0, this.weaponChange - dt);
    this.interactionTime = Math.max(0, this.interactionTime - dt);
    this.fireFlash = Math.max(0, this.fireFlash - dt);
    (this.flash.material as THREE.MeshBasicMaterial).opacity = this.fireFlash > 0 ? this.fireFlash / 0.055 : 0;

    const moving = clamp(state.speed / (state.sprinting ? 7 : 4.5), 0, 1);
    const phase = state.time * (state.sprinting ? 12 : 9);
    const targetSwayX = Math.sin(phase * 0.5) * 0.012 + (state.sprinting ? 0.025 : 0);
    const targetSwayY = Math.cos(phase) * 0.009 * moving - (state.airborne ? 0.035 : 0);
    this.sway.x = lerp(this.sway.x, targetSwayX, 1 - Math.exp(-10 * dt));
    this.sway.y = lerp(this.sway.y, targetSwayY, 1 - Math.exp(-10 * dt));
    this.bob.x = Math.sin(phase) * 0.014 * moving;
    this.bob.y = Math.abs(Math.cos(phase)) * 0.017 * moving;

    const aim = state.aiming ? 1 : 0;
    const run = state.sprinting ? 1 : 0;
    const reload = state.reloadProgress >= 0 ? Math.sin(state.reloadProgress * Math.PI) : 0;
    const interact = this.interactionTime > 0 ? Math.sin((1 - this.interactionTime / 0.55) * Math.PI) : 0;
    const changeDip = this.weaponChange > 0 ? Math.sin((1 - this.weaponChange / 0.28) * Math.PI) : 0;

    this.root.position.set(this.bob.x + this.sway.x, this.bob.y + this.sway.y - run * 0.075 - state.crouching * 0.025, 0);
    this.root.rotation.set(-run * 0.045 - this.sway.y * 0.4, this.sway.x * 0.5, -this.sway.x * 0.6);
    this.gunHolder.position.set(0.25 - aim * 0.13, -0.29 + aim * 0.075 - run * 0.05 - reload * 0.045 - interact * 0.07 - changeDip * 0.12, -0.72 + aim * 0.12);
    this.gunHolder.rotation.set((this.fireFlash > 0 ? this.fireFlash / 0.055 : 0) * 0.08 + reload * 0.12 + interact * 0.14 - run * 0.04, 0, -run * 0.055);
    this.updateArms(reload, interact);
  }

  private updateArms(reload: number, interact: number) {
    const leftShoulder = new THREE.Vector3(-0.62, -0.64, -0.42);
    const leftElbow = new THREE.Vector3(-0.34 + reload * 0.13 + interact * 0.14, -0.49 - reload * 0.03, -0.73);
    const rightShoulder = new THREE.Vector3(0.64, -0.61, -0.4);
    const rightElbow = new THREE.Vector3(0.49, -0.47, -0.68);
    const rightHand = new THREE.Vector3(0.25, -0.36, -0.77);
    const leftHand = new THREE.Vector3(0.17 + reload * 0.18 + interact * 0.18, -0.34 - reload * 0.1 - interact * 0.1, -1.12 + reload * 0.08);

    for (const [arm, shoulder, elbow, hand] of [
      [this.leftArm, leftShoulder, leftElbow, leftHand],
      [this.rightArm, rightShoulder, rightElbow, rightHand],
    ] as const) {
      segment(shoulder, elbow, arm.upper, 0.45);
      segment(elbow, hand, arm.forearm, 0.404);
      arm.cuff.position.copy(hand);
      arm.cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3().subVectors(hand, elbow).normalize());
      arm.glove.position.copy(hand);
      arm.glove.rotation.set(0.15, 0, 0.1);
    }
  }

}
