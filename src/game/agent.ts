import * as THREE from 'three';
import { buildCharacter, headHeight, updateCharacter, type CharacterRig } from './character';
import { weaponById, type WeaponSpec } from './weapons';
import {
  ceilingAt,
  clamp,
  damp,
  hasLineOfSight,
  resolveCollisions,
  supportHeight,
  terrainHeightAt,
  angleDelta,
  randRange,
  type Box,
  type TerrainHeightField,
} from './geom';
import { findPath, type NavGraph } from './nav';
import { audio } from './audio';
import type { ObjectiveSite } from './maps';

export type Team = 'blue' | 'red';

export const MOVE = {
  walk: 4.5,
  sprint: 7.0,
  crouch: 2.5,
  accel: 13,
  airAccel: 3.0,
  jump: 7.0,
  gravity: 21,
  radius: 0.42,
  standHeight: 1.75,
  crouchHeight: 1.15,
  step: 0.5,
};

export interface MoveInput {
  x: number;
  y: number;
  sprint: boolean;
  crouch: boolean;
  jump: boolean;
  aim: boolean;
  fire: boolean;
}

export interface WeaponSlot {
  spec: WeaponSpec;
  ammo: number;
  reserve: number;
}

export const RESPAWN_TIME = 5;

const NAMES = ['HAVEN', 'CINDER', 'TALUS', 'ONYX', 'VANTA', 'PIKE', 'RUNE', 'DRIFT', 'SABRE', 'LUMEN', 'QUILL', 'MORROW'];

export interface AIWorld {
  colliders: Box[];
  terrain?: TerrainHeightField;
  nav: NavGraph;
  agents: Agent[];
  objectives: ObjectiveSite[];
  time: number;
  onDamage(target: Agent, attacker: Agent, amount: number, headshot: boolean, point: THREE.Vector3, weaponName?: string): void;
  tryFire(shooter: Agent, wantFire: boolean): void;
}

let nextId = 1;

export class Agent {
  id = nextId++;
  name: string;
  team: Team;
  isPlayer: boolean;
  rig: CharacterRig;

  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  crouch = 0;
  airborne = false;
  alive = true;
  health = 100;
  maxHealth = 100;
  respawnTimer = 0;
  deathAnim = 0;
  spawnProtect = 0;

  slots: WeaponSlot[];
  slot = 0;
  fireCooldown = 0;
  reloadTimer = -1;
  fireKick = 0;
  footstepTimer = 0;
  shotsFired = 0;
  fireLatch = false;

  kills = 0;
  deaths = 0;
  score = 0;
  damageDone = 0;
  streak = 0;

  input: MoveInput = { x: 0, y: 0, sprint: false, crouch: false, jump: false, aim: false, fire: false };

  // AI state
  target: Agent | null = null;
  reaction = 0;
  aimErrorYaw = 0;
  aimErrorPitch = 0;
  errorTimer = 0;
  thinkTimer = Math.random() * 0.15;
  path: THREE.Vector3[] = [];
  pathIndex = 0;
  repathTimer = 0;
  strafeTimer = 0;
  strafeDir = 1;
  burstTimer = 0;
  burstRest = 0;
  stuckTimer = 0;
  crouchTimer = 0;
  crouchNow = false;
  lastPos = new THREE.Vector3();
  accuracy: number;
  aggression: number;
  hunting = false;

  constructor(team: Team, isPlayer: boolean, name?: string, loadout?: string[], accuracy = 1) {
    this.team = team;
    this.isPlayer = isPlayer;
    this.name = name ?? NAMES[Math.floor(Math.random() * NAMES.length)];
    this.accuracy = accuracy;
    this.aggression = randRange(0.65, 1.15);
    const ids = loadout ?? ['ar9', 'smg7', 'dmr12'];
    this.slots = ids.map((id) => {
      const spec = weaponById(id);
      return { spec, ammo: spec.mag, reserve: spec.reserve };
    });
    this.rig = buildCharacter(team, this.name, this.slots[0].spec.model);
    this.rig.root.visible = true;
  }

  get slotState(): WeaponSlot {
    return this.slots[this.slot];
  }
  get height(): number {
    return MOVE.crouchHeight + (MOVE.standHeight - MOVE.crouchHeight) * (1 - this.crouch);
  }
  get eyeHeight(): number {
    return headHeight(this.crouch) - 0.06;
  }
  get reloading(): boolean {
    return this.reloadTimer >= 0;
  }

  spawnAt(p: THREE.Vector3, yaw: number) {
    this.pos.copy(p);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.alive = true;
    this.health = this.maxHealth;
    this.respawnTimer = 0;
    this.deathAnim = 0;
    this.crouch = 0;
    this.airborne = false;
    this.reloadTimer = -1;
    this.fireCooldown = 0.3;
    this.spawnProtect = 1.4;
    this.target = null;
    this.path = [];
    this.pathIndex = 0;
    this.repathTimer = 0;
    this.burstRest = 0;
    this.burstTimer = 0;
    for (const s of this.slots) {
      s.ammo = s.spec.mag;
      s.reserve = s.spec.reserve;
    }
    this.slot = 0;
    this.rig.setWeapon(this.slots[0].spec.model);
    this.rig.nameplate.visible = true;
    this.rig.hitFlash = 0;
    this.rig.root.rotation.set(0, yaw, 0);
    this.rig.body.rotation.set(0, 0, 0);
    this.rig.upper.rotation.set(0, 0, 0);
    this.lastPos.copy(p);
  }

  switchSlot(i: number): boolean {
    if (i < 0 || i >= this.slots.length || i === this.slot) return false;
    this.slot = i;
    this.reloadTimer = -1;
    this.fireCooldown = Math.max(this.fireCooldown, 0.4);
    this.rig.setWeapon(this.slots[i].spec.model);
    return true;
  }

  unlockWeapon(id: string): boolean {
    const spec = weaponById(id);
    if (spec.id !== id || this.slots.some((slot) => slot.spec.id === id)) return false;
    this.slots.push({ spec, ammo: spec.mag, reserve: spec.reserve });
    return true;
  }

  startReload(): boolean {
    const s = this.slotState;
    if (this.reloading || s.ammo >= s.spec.mag || s.reserve <= 0) return false;
    this.reloadTimer = 0;
    audio.reloadStart(this.isPlayer);
    return true;
  }

  /* ------------------------------------------------------------ movement */
  stepMovement(dt: number, colliders: Box[], soundDistance = Infinity, terrain?: TerrainHeightField) {
    const input = this.input;
    if (!this.alive) {
      input.x = 0;
      input.y = 0;
      input.sprint = false;
      input.crouch = false;
      input.jump = false;
      input.aim = false;
      input.fire = false;
      const damp = Math.exp(-6 * dt);
      this.vel.x *= damp;
      this.vel.z *= damp;
    }
    this.crouch = damp(this.crouch, input.crouch ? 1 : 0, 13, dt);
    const height = this.height;

    const forwardX = Math.sin(this.yaw);
    const forwardZ = Math.cos(this.yaw);
    const rightX = -Math.cos(this.yaw);
    const rightZ = Math.sin(this.yaw);

    let speed = input.crouch ? MOVE.crouch : input.sprint && input.y > 0.15 ? MOVE.sprint : MOVE.walk;
    if (input.aim) speed *= 0.62;
    speed *= this.slotState.spec.mobility;

    let wx = forwardX * input.y + rightX * input.x;
    let wz = forwardZ * input.y + rightZ * input.x;
    const len = Math.hypot(wx, wz);
    if (len > 1) {
      wx /= len;
      wz /= len;
    }
    wx *= speed;
    wz *= speed;

    const accel = this.airborne ? MOVE.airAccel : MOVE.accel;
    this.vel.x = damp(this.vel.x, wx, accel, dt);
    this.vel.z = damp(this.vel.z, wz, accel, dt);

    if (input.jump && !this.airborne) {
      this.vel.y = MOVE.jump;
      this.airborne = true;
      if (this.isPlayer) audio.jump();
    }

    const prevFeet = this.pos.y;
    const prevX = this.pos.x;
    const prevZ = this.pos.z;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    resolveCollisions(this.pos, MOVE.radius, this.pos.y, height, colliders, MOVE.step);
    if (terrain && terrainHeightAt(this.pos.x, this.pos.z, terrain) === undefined) {
      this.pos.x = prevX;
      this.pos.z = prevZ;
      this.vel.x = 0;
      this.vel.z = 0;
    }

    this.vel.y -= MOVE.gravity * dt;
    this.pos.y += this.vel.y * dt;

    const terrainSupport = terrain ? terrainHeightAt(this.pos.x, this.pos.z, terrain) : undefined;
    const support = Math.max(supportHeight(this.pos.x, this.pos.z, prevFeet, colliders, MOVE.step), terrainSupport ?? 0);
    if (this.pos.y <= support) {
      if (this.vel.y < -7 && (this.isPlayer || soundDistance < 38)) audio.footstep(true, soundDistance);
      this.pos.y = support;
      this.vel.y = 0;
      this.airborne = false;
    } else if (this.pos.y > support + 0.05) {
      this.airborne = true;
    }

    if (this.vel.y > 0) {
      const ceil = ceilingAt(this.pos.x, this.pos.z, this.pos.y, height, colliders);
      if (this.pos.y + height > ceil) {
        this.pos.y = ceil - height;
        this.vel.y = 0;
      }
    }

    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (!this.airborne && hSpeed > 0.9) {
      this.footstepTimer += dt;
      const interval = clamp(2.6 / hSpeed, 0.25, 0.75);
      if (this.footstepTimer >= interval) {
        this.footstepTimer = 0;
        if (this.isPlayer || soundDistance < 38) audio.footstep(hSpeed > 5, soundDistance);
      }
    }
  }

  updateAnim(dt: number, time: number) {
    const speed = Math.hypot(this.vel.x, this.vel.z);
    this.rig.root.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.rig.root.rotation.y = this.yaw;
    if (!this.alive) this.deathAnim += dt;
    updateCharacter(this.rig, {
      dt,
      time,
      speed,
      moving: speed > 0.4,
      sprinting: speed > 5.2,
      crouch: this.crouch,
      airborne: this.airborne,
      aimPitch: this.pitch,
      aiming: this.input.aim,
      reloadProgress: this.reloading ? this.reloadTimer / this.slotState.spec.reloadTime : -1,
      fireKick: this.fireKick,
      dead: !this.alive,
      deathT: this.deathAnim,
      yaw: this.yaw,
    });
    this.fireKick = Math.max(0, this.fireKick - dt * 6.5);
    if (this.spawnProtect > 0) this.spawnProtect -= dt;
    if (this.reloading) {
      this.reloadTimer += dt;
      const spec = this.slotState.spec;
      if (this.reloadTimer >= spec.reloadTime) {
        const need = spec.mag - this.slotState.ammo;
        const take = Math.min(need, this.slotState.reserve);
        this.slotState.ammo += take;
        this.slotState.reserve -= take;
        this.reloadTimer = -1;
        audio.reloadEnd();
      }
    }
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
  }

  /* ---------------------------------------------------------------- AI */
  updateAI(world: AIWorld, dt: number) {
    if (!this.alive) return;
    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = 0.12;
      this.acquireTarget(world);
    }
    const input = this.input;
    input.fire = false;
    input.jump = false;
    input.sprint = false;
    input.aim = false;

    if (this.target && this.target.alive) {
      this.combatMovement(world, dt);
    } else {
      this.target = null;
      this.objectiveMovement(world, dt);
    }

    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (hSpeed < 0.6) {
      this.stuckTimer += dt;
      if (this.stuckTimer > 1.1) {
        this.stuckTimer = 0;
        input.jump = true;
        this.path = [];
        this.repathTimer = 0;
      }
    } else {
      this.stuckTimer = 0;
    }

    // reload when it is safe
    const s = this.slotState;
    if (!this.target && !this.reloading && (s.ammo <= s.spec.mag * 0.35 || (s.ammo === 0 && s.reserve > 0))) {
      this.startReload();
    }
  }

  private acquireTarget(world: AIWorld) {
    const eye = new THREE.Vector3(this.pos.x, this.pos.y + this.eyeHeight, this.pos.z);
    let best: Agent | null = null;
    let bestScore = Infinity;
    for (const a of world.agents) {
      if (a.team === this.team || !a.alive) continue;
      const d = a.pos.distanceTo(this.pos);
      if (d > 78) continue;
      const chest = new THREE.Vector3(a.pos.x, a.pos.y + headHeight(a.crouch) - 0.25, a.pos.z);
      if (!hasLineOfSight(eye, chest, world.colliders, world.terrain)) continue;
      if (d > 5) {
        const dx = chest.x - eye.x;
        const dz = chest.z - eye.z;
        const ang = Math.atan2(dx, dz);
        if (Math.abs(angleDelta(this.yaw, ang)) > 1.5) continue;
      }
      const score = d * (this.target === a ? 0.55 : 1) * (a.isPlayer ? 0.85 : 1);
      if (score < bestScore) {
        bestScore = score;
        best = a;
      }
    }
    if (best && best !== this.target) {
      this.target = best;
      this.reaction = randRange(0.15, 0.45) / clamp(this.accuracy, 0.4, 2);
      this.burstRest = 0;
    }
    if (!best) this.target = null;
  }

  private combatMovement(world: AIWorld, dt: number) {
    const t = this.target!;
    const dx = t.pos.x - this.pos.x;
    const dz = t.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const desiredYaw = Math.atan2(dx, dz);
    const aimY = t.pos.y + headHeight(t.crouch) - 0.22;
    const dy = aimY - (this.pos.y + this.eyeHeight);
    const desiredPitch = Math.atan2(dy, Math.max(0.5, dist));

    // smooth aim with wandering error
    this.errorTimer -= dt;
    if (this.errorTimer <= 0) {
      this.errorTimer = randRange(0.3, 0.7);
      this.aimErrorYaw = randRange(-1, 1) * 0.045 / this.accuracy;
      this.aimErrorPitch = randRange(-1, 1) * 0.03 / this.accuracy;
    }
    const turn = 7.5 * clamp(this.accuracy, 0.4, 2);
    const yawErr = angleDelta(this.yaw, desiredYaw + this.aimErrorYaw);
    this.yaw += clamp(yawErr, -turn * dt, turn * dt);
    this.pitch = damp(this.pitch, desiredPitch + this.aimErrorPitch, 9, dt);

    // positioning
    this.strafeTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafeTimer = randRange(0.7, 1.9);
      this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    }
    const ideal = this.slotState.spec.kind === 'dmr' ? 26 : this.slotState.spec.kind === 'smg' ? 9 : 16;
    let moveY = 0;
    if (dist > ideal + 6) {
      moveY = 1;
      this.input.sprint = dist > ideal + 14;
    } else if (dist < ideal - 6) {
      moveY = -0.7;
    }
    const moveX = this.strafeDir * 0.85;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);
    this.input.x = moveX;
    this.input.y = moveY;
    void fx;
    void fz;
    void rx;
    void rz;
    this.crouchTimer -= dt;
    if (this.crouchTimer <= 0) {
      this.crouchTimer = randRange(1.6, 4.2);
      this.crouchNow = dist < 26 && Math.random() < 0.35;
    }
    this.input.crouch = this.crouchNow;
    this.input.aim = dist > 14;

    // fire control
    this.reaction -= dt;
    const aligned = Math.abs(yawErr) < 0.05 && Math.abs(this.pitch - desiredPitch) < 0.06;
    const s = this.slotState;
    if (s.ammo <= 0 && s.reserve > 0 && !this.reloading) this.startReload();
    if (aligned && this.reaction <= 0 && !this.reloading && s.ammo > 0) {
      if (this.burstRest > 0) {
        this.burstRest -= dt;
        this.fireLatch = false;
      } else {
        this.burstTimer += dt;
        this.input.fire = true;
        world.tryFire(this, true);
        const burstLen = s.spec.auto ? randRange(0.28, 0.8) : 0.12;
        if (this.burstTimer > burstLen) {
          this.burstTimer = 0;
          this.burstRest = randRange(0.22, 0.6) / this.aggression;
        }
      }
    }
  }

  private objectiveMovement(world: AIWorld, dt: number) {
    const input = this.input;
    const own = world.objectives.filter((o) => o.owner === this.team).length;
    let goal: THREE.Vector3;
    if (own >= world.objectives.length) {
      const enemy = world.agents.find((a) => a.team !== this.team);
      goal = enemy ? enemy.pos.clone() : new THREE.Vector3(0, 0, 0);
      this.hunting = true;
    } else {
      // head for the objective that is least friendly
      let best: ObjectiveSite | null = null;
      let bestScore = -Infinity;
      for (const o of world.objectives) {
        let score = 0;
        if (o.owner === this.team) score -= 100;
        else if (o.owner === 'none') score += 30;
        else score += 60;
        if (o.owner === 'none' && o.progress > 0) score += 25;
        score -= o.position.distanceTo(this.pos) * 0.4;
        if (score > bestScore) {
          bestScore = score;
          best = o;
        }
      }
      goal = best ? best.position.clone() : new THREE.Vector3();
      this.hunting = false;
    }
    goal.y = 0;

    this.repathTimer -= dt;
    if (this.path.length === 0 || this.repathTimer <= 0) {
      this.repathTimer = randRange(2.2, 4.5);
      this.path = findPath(world.nav, this.pos, goal);
      this.pathIndex = 0;
    }

    let steer: THREE.Vector3;
    const directDist = this.pos.distanceTo(goal);
    if (directDist < 6 || this.path.length === 0) {
      steer = goal.clone().sub(this.pos).setY(0);
    } else {
      const node = this.path[Math.min(this.pathIndex, this.path.length - 1)];
      const d = new THREE.Vector3(node.x - this.pos.x, 0, node.z - this.pos.z);
      if (d.length() < 2.2 && this.pathIndex < this.path.length - 1) {
        this.pathIndex++;
      }
      steer = d;
    }
    if (steer.lengthSq() < 0.001) steer.set(0, 0, 1);
    steer.normalize();

    const desiredYaw = Math.atan2(steer.x, steer.z);
    this.yaw += clamp(angleDelta(this.yaw, desiredYaw), -6 * dt, 6 * dt);
    this.pitch = damp(this.pitch, 0, 6, dt);
    input.x = 0;
    input.y = 1;
    input.sprint = directDist > 12;
    input.aim = false;
    input.crouch = false;

    // strafe a little when close to the objective to feel alive
    if (directDist < 12) {
      this.strafeTimer -= dt;
      if (this.strafeTimer <= 0) {
        this.strafeTimer = randRange(0.8, 2.0);
        this.strafeDir = Math.random() < 0.5 ? -1 : 1;
      }
      input.x = this.strafeDir * 0.35;
    }
  }

  applyDamage(amount: number, attacker: Agent, headshot: boolean, world: AIWorld, point: THREE.Vector3, weaponName?: string) {
    if (!this.alive) return;
    const dmg = this.spawnProtect > 0 ? amount * 0.5 : amount;
    this.health -= dmg;
    this.rig.hitFlash = 1;
    world.onDamage(this, attacker, dmg, headshot, point, weaponName);
    if (this.health <= 0) {
      this.alive = false;
      this.deaths++;
      this.health = 0;
      this.respawnTimer = RESPAWN_TIME;
      this.deathAnim = 0;
      this.target = null;
      audio.death(!this.isPlayer && attacker.isPlayer && attacker.team !== this.team);
    }
  }

  hitSpheres(): { c: THREE.Vector3; r: number; head: boolean }[] {
    const c = this.crouch;
    const y = this.pos.y;
    return [
      { c: new THREE.Vector3(this.pos.x, y + headHeight(c), this.pos.z), r: 0.175, head: true },
      { c: new THREE.Vector3(this.pos.x, y + headHeight(c) - 0.34, this.pos.z), r: 0.3, head: false },
      { c: new THREE.Vector3(this.pos.x, y + headHeight(c) - 0.66, this.pos.z), r: 0.3, head: false },
      { c: new THREE.Vector3(this.pos.x, y + lerpN(0.52, 0.4, c), this.pos.z), r: 0.26, head: false },
      { c: new THREE.Vector3(this.pos.x, y + lerpN(0.26, 0.2, c), this.pos.z), r: 0.22, head: false },
    ];
  }
}

function lerpN(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
