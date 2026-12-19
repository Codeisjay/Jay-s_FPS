import * as THREE from 'three';
import { Agent, type AIWorld, type Team } from './agent';
import { buildMap, baseLights, setObjectiveVisual, type GameMap, type ObjectiveSite } from './maps';
import { buildNav, type NavGraph } from './nav';
import {
  rayBoxT,
  raySphereT,
  rayTerrainT,
  segmentBlocked,
  supportHeight,
  terrainHeightAt,
  clamp,
  randRange,
  lerp,
  type Box,
  type TerrainHeightField,
} from './geom';
import { audio } from './audio';
import { glowTexture } from './textures';
import { PlayerViewModel } from './viewmodel';
import { headHeight } from './character';
import {
  addPlayerXp,
  GRENADE_PACK_PRICE,
  KILL_CREDIT_REWARD,
  KILL_XP,
  loadPlayerProgress,
  OBJECTIVE_CREDIT_REWARD,
  OBJECTIVE_CAPTURE_XP,
  savePlayerProgress,
  unlockedWeapons,
  xpToNextLevel,
  type PlayerProgress,
} from './progression';
import { WEAPONS } from './weapons';

export type Difficulty = 'recruit' | 'operator' | 'veteran';
export type Phase = 'playing' | 'paused' | 'ended';
export type TouchAction = 'fire' | 'aim' | 'jump' | 'grenade' | 'medkit' | 'interact' | 'weapon-next' | 'weapon-previous';

export interface MatchOptions {
  mapId: string;
  team: Team;
  difficulty: Difficulty;
  teamSize: number;
  matchTime: number;
  scoreLimit: number;
  sensitivity: number;
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  killerTeam: Team;
  victimTeam: Team;
  head: boolean;
  weapon: string;
  t: number;
}

const KILL_SCORE = 100;
const KILL_REWARD_DURATION = 2.4;

export interface HudState {
  phase: Phase;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnIn: number;
  ammo: number;
  mag: number;
  reserve: number;
  weaponName: string;
  grenadesRemaining: number;
  grenadePackPrice: number;
  medkitsRemaining: number;
  grenadeSelected: boolean;
  credits: number;
  inventoryOpen: boolean;
  purchaseNotice: string | null;
  shopWeapons: { id: string; name: string; unlockLevel: number; price: number; owned: boolean }[];
  weaponIndex: number;
  weaponCount: number;
  reloading: boolean;
  reloadProgress: number;
  crouching: boolean;
  sprinting: boolean;
  aiming: boolean;
  spread: number;
  scoreBlue: number;
  scoreRed: number;
  timeLeft: number;
  objectives: { id: string; name: string; owner: 'blue' | 'red' | 'none'; progress: number; contested: boolean; distance: number }[];
  killfeed: KillFeedEntry[];
  killReward: { id: number; points: number; headshot: boolean; remaining: number } | null;
  scoreboard: { name: string; team: Team; kills: number; deaths: number; score: number; isPlayer: boolean; alive: boolean }[];
  hitMarker: number;
  headshotMarker: boolean;
  damage: number;
  damageDir: number;
  winner: 'blue' | 'red' | 'draw' | null;
  playerTeam: Team;
  kills: number;
  deaths: number;
  streak: number;
  playerLevel: number;
  playerXp: number;
  nextLevelXp: number;
  fps: number;
  canInteract: boolean;
  interactHint: string;
  agents: { x: number; z: number; team: Team; alive: boolean; isPlayer: boolean; yaw: number }[];
  nearObjective: string | null;
  captureProgress: number;
  yaw: number;
  mapName: string;
}

const DIFFICULTY: Record<Difficulty, { accuracy: number; hp: number; reaction: number }> = {
  recruit: { accuracy: 0.45, hp: 60, reaction: 1.5 },
  operator: { accuracy: 0.65, hp: 70, reaction: 1.0 },
  veteran: { accuracy: 0.85, hp: 80, reaction: 0.7 },
};

const BLUE_CALLSIGNS = ['HAVEN', 'CINDER', 'TALUS', 'ONYX', 'VANTA', 'PIKE'];
const RED_CALLSIGNS = ['RUNE', 'DRIFT', 'SABRE', 'LUMEN', 'QUILL', 'MORROW'];

interface Tracer {
  mesh: THREE.Mesh;
  life: number;
}
interface Puff {
  sprite: THREE.Sprite;
  life: number;
  max: number;
  grow: number;
}
interface GrenadeProjectile {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  fuse: number;
}
interface ExplosionEffect {
  mesh: THREE.Mesh;
  life: number;
  duration: number;
}

export class Game implements AIWorld {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  map: GameMap;
  nav: NavGraph;
  agents: Agent[] = [];
  player: Agent;
  private spawnedAgents = new Set<Agent>();
  private viewModel: PlayerViewModel;
  colliders: Box[];
  terrain?: TerrainHeightField;
  objectives: ObjectiveSite[];

  phase: Phase = 'playing';
  time = 0;
  timeLeft: number;
  scoreBlue = 0;
  scoreRed = 0;
  scoreLimit: number;
  winner: 'blue' | 'red' | 'draw' | null = null;
  killfeed: KillFeedEntry[] = [];
  private feedId = 1;
  private killReward: { id: number; points: number; headshot: boolean; t: number } | null = null;
  hitMarker = 0;
  headshotMarker = false;
  damageFlash = 0;
  damageDir = 0;
  camKick = 0;
  camRoll = 0;
  fps = 60;
  private cameraShakeTime = 0;
  private cameraShakeStrength = 0;

  private opts: MatchOptions;
  private progress: PlayerProgress;
  private keys = new Set<string>();
  private mouseDown = [false, false];
  private justPressed = [false, false];
  private touchMoveX = 0;
  private touchMoveY = 0;
  touchAutoTarget = false;
  touchAutoFire = false;
  private touchTarget: Agent | null = null;
  private touchAimOrigin = new THREE.Vector3();
  private touchAimPoint = new THREE.Vector3();
  private onStateCb: (s: HudState) => void;
  private raf = 0;
  private lastTime = 0;
  private stateTimer = 0;
  private fpsAccum = 0;
  private fpsCount = 0;
  private renderScale = 1;
  private renderQualityTimer = 0;
  private tracers: Tracer[] = [];
  private puffs: Puff[] = [];
  private decals: THREE.Mesh[] = [];
  private grenades: GrenadeProjectile[] = [];
  private explosions: ExplosionEffect[] = [];
  private grenadesRemaining = 0;
  private medkitsRemaining = 1;
  private grenadeSelected = false;
  private inventoryOpen = false;
  private relockAfterInventory = false;
  private skipInventoryUnlockPause = false;
  private purchaseNotice = '';
  private purchaseNoticeUntil = 0;
  private decalIndex = 0;
  private caches: { pos: THREE.Vector3; team: Team; group: THREE.Group; cooldown: number }[] = [];
  private sens: number;
  private disposed = false;
  private interactReady = false;
  private interactHint = '';
  private scoreboardOpen = false;
  private cameraTarget = new THREE.Vector3();
  private tmpV = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private objectiveTakenAt: Record<string, number> = { A: -10, B: -10 };
  private readonly diagnosticsEnabled = new URLSearchParams(window.location.search).get('perf') === '1';
  private diagnosticsOverlay: HTMLDivElement | null = null;
  private diagnosticsFrameTimes: number[] = [];
  private diagnosticsTimer = 0;

  constructor(canvas: HTMLCanvasElement, opts: MatchOptions, onState: (s: HudState) => void, onReady: (data: unknown) => void) {
    this.opts = opts;
    this.sens = opts.sensitivity;
    this.onStateCb = onState;
    this.timeLeft = opts.matchTime;
    this.scoreLimit = opts.scoreLimit;
    this.progress = loadPlayerProgress();

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.applyRenderResolution();
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.08, 500);
    this.scene.add(this.camera);

    this.map = buildMap(opts.mapId);
    this.scene.add(this.map.group);
    this.scene.background = new THREE.Color(this.map.fog.color);
    this.scene.fog = new THREE.Fog(this.map.fog.color, this.map.fog.near, this.map.fog.far);
    const [hemi, sun] = baseLights(this.map);
    this.scene.add(hemi, sun, sun.target);
    for (const l of this.map.extraLights) {
      const p = new THREE.PointLight(l.color, l.intensity, l.distance, 2);
      p.position.copy(l.pos);
      this.scene.add(p);
    }

    this.colliders = this.map.colliders;
    this.terrain = this.map.terrain;
    this.objectives = this.map.objectives;
    this.nav = buildNav(this.map.bounds, this.colliders, 3, this.terrain);

    // ---- agents
    const diff = DIFFICULTY[opts.difficulty];
    const loadout = unlockedWeapons(this.progress.level).map((weapon) => weapon.id);
    const ownedWeaponIds = new Set(this.progress.ownedWeapons);
    const ownedWeapons = WEAPONS.filter((weapon) => ownedWeaponIds.has(weapon.id) && weapon.unlockLevel <= this.progress.level).sort(
      (a, b) => a.unlockLevel - b.unlockLevel,
    );
    for (const weapon of ownedWeapons) {
      if (!loadout.includes(weapon.id)) loadout.push(weapon.id);
    }
    this.player = new Agent(opts.team, true, 'RAVEN-1', loadout, 1);
    this.player.maxHealth = 100;
    this.agents.push(this.player);
    const blueBots = opts.teamSize - (opts.team === 'blue' ? 1 : 0);
    const redBots = opts.teamSize - (opts.team === 'red' ? 1 : 0);
    const loadouts = [['ar9'], ['ar9', 'smg7'], ['dmr12'], ['smg7'], ['ar9', 'dmr12']];
    for (let i = 0; i < blueBots; i++) {
      const a = new Agent('blue', false, BLUE_CALLSIGNS[i % BLUE_CALLSIGNS.length], loadouts[i % loadouts.length], diff.accuracy);
      a.maxHealth = diff.hp;
      a.health = diff.hp;
      this.agents.push(a);
    }
    for (let i = 0; i < redBots; i++) {
      const a = new Agent('red', false, RED_CALLSIGNS[i % RED_CALLSIGNS.length], loadouts[(i + 2) % loadouts.length], diff.accuracy);
      a.maxHealth = diff.hp;
      a.health = diff.hp;
      this.agents.push(a);
    }
    for (const a of this.agents) {
      this.scene.add(a.rig.root);
      a.rig.root.visible = !a.isPlayer;
      a.rig.nameplate.visible = !a.isPlayer && a.team === opts.team;
      this.respawn(a, true);
    }
    this.viewModel = new PlayerViewModel(this.camera, this.player.team, this.player.slotState.spec.model);

    this.buildCaches();
    this.initEffects();

    onReady({
      walls: this.map.minimapWalls,
      bounds: this.map.bounds,
      objectives: this.objectives.map((o) => ({ id: o.id, name: o.name, x: o.position.x, z: o.position.z, radius: o.radius })),
      mapName: this.map.name,
      team: opts.team,
    });

    this.bindEvents();
    this.lastTime = performance.now();
    this.pushState();
    if (this.diagnosticsEnabled) this.initDiagnostics();
    this.loop();
  }

  private initDiagnostics() {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99999;padding:8px 10px;background:rgba(0,0,0,.78);color:#dff;font:11px/1.35 monospace;white-space:pre;pointer-events:none;';
    document.body.appendChild(overlay);
    this.diagnosticsOverlay = overlay;
  }

  private updateDiagnostics(dt: number) {
    if (!this.diagnosticsEnabled || !this.diagnosticsOverlay) return;
    const frameMs = dt * 1000;
    if (Number.isFinite(frameMs) && frameMs > 0) this.diagnosticsFrameTimes.push(frameMs);
    this.diagnosticsTimer += dt;
    if (this.diagnosticsTimer < 1) return;
    this.diagnosticsTimer = 0;
    const frames = this.diagnosticsFrameTimes.splice(0);
    const sorted = [...frames].sort((a, b) => a - b);
    const avg = frames.length ? frames.reduce((sum, frame) => sum + frame, 0) / frames.length : 0;
    const p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
    const lowCount = Math.max(1, Math.floor(sorted.length * 0.01));
    const lowFrames = sorted.slice(-lowCount);
    const lowAvg = lowFrames.length ? lowFrames.reduce((sum, frame) => sum + frame, 0) / lowFrames.length : 0;
    const activeEnemies = this.agents.filter((agent) => !agent.isPlayer && agent.alive).length;
    const activeEffects = this.tracers.filter((tracer) => tracer.life > 0).length
      + this.puffs.filter((puff) => puff.life > 0).length
      + this.explosions.length;
    this.diagnosticsOverlay.textContent =
      `FPS ${avg ? (1000 / avg).toFixed(1) : '0'}  1% low ${lowAvg ? (1000 / lowAvg).toFixed(1) : '0'}\n`
      + `P95 ${p95.toFixed(1)} ms  worst ${sorted.length ? sorted[sorted.length - 1].toFixed(1) : '0'} ms\n`
      + `draw calls ${this.renderer.info.render.calls}  triangles ${this.renderer.info.render.triangles}\n`
      + `geometries ${this.renderer.info.memory.geometries}  textures ${this.renderer.info.memory.textures}\n`
      + `pixel ratio ${this.renderer.getPixelRatio()}  buffer ${this.renderer.domElement.width}x${this.renderer.domElement.height}\n`
      + `enemies ${activeEnemies}  grenades ${this.grenades.length}  active effects ${activeEffects}`;
  }

  /* ------------------------------------------------------------- setup */
  private buildCaches() {
    for (const team of ['blue', 'red'] as Team[]) {
      const base = this.agents.find((agent) => agent.team === team)?.pos ?? this.map.spawns[team][0];
      const x = base.x + (team === 'blue' ? 2.6 : -2.6);
      const y = this.terrain ? terrainHeightAt(x, base.z, this.terrain) : 0;
      if (y === undefined) throw new Error(`No walkable ground was sampled for the ${team} rearm cache.`);
      const pos = new THREE.Vector3(x, y, base.z);
      const g = new THREE.Group();
      const crateMat = new THREE.MeshStandardMaterial({ color: team === 'blue' ? 0x24405e : 0x4a4232, roughness: 0.7, metalness: 0.2 });
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 1.0), crateMat);
      crate.position.set(pos.x, pos.y + 0.5, pos.z);
      crate.castShadow = true;
      g.add(crate);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 1.05), new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5 }));
      lid.position.set(pos.x, pos.y + 1.05, pos.z);
      g.add(lid);
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture(team === 'blue' ? 'rgba(120,200,255,0.95)' : 'rgba(255,150,90,0.95)', 'rgba(80,120,180,0.35)'),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      glow.scale.set(3.4, 3.4, 1);
      glow.position.set(pos.x, pos.y + 1.6, pos.z);
      g.add(glow);
      this.scene.add(g);
      this.caches.push({ pos, team, group: g, cooldown: 0 });
    }
  }
  private initEffects() {
    const tracerGeo = new THREE.BoxGeometry(0.03, 0.03, 1);
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffdca8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const m = new THREE.Mesh(tracerGeo, mat);
      m.visible = false;
      m.frustumCulled = false;
      this.scene.add(m);
      this.tracers.push({ mesh: m, life: 0 });
    }
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glowTexture('rgba(255,240,200,0.95)', 'rgba(255,170,90,0.5)'), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      s.visible = false;
      this.scene.add(s);
      this.puffs.push({ sprite: s, life: 0, max: 0.3, grow: 1 });
    }
    const decalGeo = new THREE.PlaneGeometry(0.18, 0.18);
    const decalTex = glowTexture('rgba(18,16,14,0.9)', 'rgba(40,36,30,0.55)');
    for (let i = 0; i < 34; i++) {
      const m = new THREE.Mesh(
        decalGeo,
        new THREE.MeshBasicMaterial({ map: decalTex, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      );
      m.visible = false;
      this.scene.add(m);
      this.decals.push(m);
    }
  }

  /* ------------------------------------------------------------- events */
  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('resize', this.onResize);
    document.addEventListener('pointerlockchange', this.onPointerLock);
    window.addEventListener('contextmenu', this.onContext);
    window.addEventListener('blur', this.onBlur);
  }

  private onBlur = () => {
    this.keys.clear();
    this.mouseDown[0] = false;
    this.mouseDown[2] = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
  };

  private unbindEvents() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('pointerlockchange', this.onPointerLock);
    window.removeEventListener('contextmenu', this.onContext);
    window.removeEventListener('blur', this.onBlur);
  }

  private onContext = (e: Event) => {
    if (this.phase === 'playing') e.preventDefault();
  };

  private onResize = () => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.applyRenderResolution();
  };

  private applyRenderResolution() {
    const touchDevice = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    const deviceRatio = Math.min(window.devicePixelRatio || 1, touchDevice ? 1.35 : 2);
    this.renderer.setPixelRatio(deviceRatio * this.renderScale);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  private adaptRenderResolution(dt: number) {
    this.renderQualityTimer += dt;
    if (this.renderQualityTimer < 1.5) return;
    this.renderQualityTimer = 0;

    let nextScale = this.renderScale;
    if (this.fps < 50) nextScale = Math.max(0.7, this.renderScale - 0.1);
    else if (this.fps > 58) nextScale = Math.min(1, this.renderScale + 0.05);

    if (nextScale !== this.renderScale) {
      this.renderScale = nextScale;
      this.applyRenderResolution();
    }
  }

  private onPointerLock = () => {
    if (document.pointerLockElement) {
      this.skipInventoryUnlockPause = false;
      return;
    }
    if (!document.pointerLockElement && this.phase === 'playing') {
      if (this.skipInventoryUnlockPause) {
        this.skipInventoryUnlockPause = false;
        return;
      }
      if (this.inventoryOpen) return;
      this.setPhase('paused');
    }
  };

  requestLock() {
    const el = this.renderer.domElement;
    if (document.pointerLockElement !== el) {
      const p = el.requestPointerLock() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') p.catch(() => undefined);
    }
    audio.resume();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Tab') e.preventDefault();
    if (this.phase !== 'playing') return;
    this.keys.add(e.code);
    if (e.code.startsWith('Digit')) this.selectWeapon(Number(e.code.slice(5)) - 1);
    if (e.code === 'KeyQ') this.selectWeapon((this.player.slot + 1) % this.player.slots.length);
    if (e.code === 'KeyG' && !e.repeat) this.toggleGrenade();
    if (e.code === 'KeyB' && !e.repeat) this.toggleInventory();
    if (e.code === 'KeyH' && !e.repeat) this.useMedkit();
    if (e.code === 'KeyE') this.tryInteract();
    if (e.code === 'KeyR' && !e.repeat && this.player.alive) this.player.startReload();
    if (e.code === 'KeyI' && !e.repeat) this.viewModel.inspect();
    if (e.code === 'Space') e.preventDefault();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing' || !document.pointerLockElement) return;
    const p = this.player;
    if (!p.alive) return;
    const s = this.sens * 0.0016;
    p.yaw -= e.movementX * s;
    p.pitch = clamp(p.pitch - e.movementY * s, -1.35, 1.35);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing' || e.target !== this.renderer.domElement) return;
    if (e.button === 0) {
      this.mouseDown[0] = true;
      this.justPressed[0] = true;
    }
    if (e.button === 2) this.mouseDown[2] = true;
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseDown[0] = false;
    if (e.button === 2) this.mouseDown[2] = false;
  };

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    const dir = e.deltaY > 0 ? 1 : -1;
    this.selectWeapon((this.player.slot + dir + this.player.slots.length) % this.player.slots.length);
  };

  setTouchMove(x: number, y: number) {
    this.touchMoveX = clamp(x, -1, 1);
    this.touchMoveY = clamp(y, -1, 1);
  }

  touchLook(deltaX: number, deltaY: number) {
    if (this.phase !== 'playing' || !this.player.alive) return;
    const sensitivity = this.sens * 0.0032;
    this.player.yaw -= deltaX * sensitivity;
    this.player.pitch = clamp(this.player.pitch - deltaY * sensitivity, -1.35, 1.35);
  }

  setTouchAssist(autoTarget: boolean, autoFire: boolean) {
    this.touchAutoTarget = autoTarget;
    this.touchAutoFire = autoFire;
    if (!autoTarget && !autoFire) this.touchTarget = null;
  }

  private updateTouchAim(dt: number) {
    const p = this.player;
    if (!p.alive || (!this.touchAutoTarget && !this.touchAutoFire)) {
      this.touchTarget = null;
      return false;
    }

    this.touchAimOrigin.set(p.pos.x, p.pos.y + p.eyeHeight, p.pos.z);
    const range = p.slotState.spec.range;
    const maxYaw = this.touchAutoTarget ? 0.55 : 0.045;
    const maxPitch = this.touchAutoTarget ? 0.45 : 0.045;
    let best: Agent | null = null;
    let bestYaw = 0;
    let bestPitch = 0;
    let bestScore = Infinity;

    for (const agent of this.agents) {
      if (!agent.alive || agent.team === p.team) continue;

      const dx = agent.pos.x - p.pos.x;
      const dz = agent.pos.z - p.pos.z;
      const distance = Math.hypot(dx, dz);
      if (distance > range) continue;

      const aimY = agent.pos.y + headHeight(agent.crouch) - 0.22;
      this.touchAimPoint.set(agent.pos.x, aimY, agent.pos.z);
      if (segmentBlocked(this.touchAimOrigin, this.touchAimPoint, this.colliders, false, this.terrain)) continue;

      const desiredYaw = Math.atan2(dx, dz);
      const desiredPitch = Math.atan2(aimY - this.touchAimOrigin.y, distance);
      const yawError = Math.atan2(Math.sin(desiredYaw - p.yaw), Math.cos(desiredYaw - p.yaw));
      const pitchError = desiredPitch - p.pitch;
      if (Math.abs(yawError) > maxYaw || Math.abs(pitchError) > maxPitch) continue;

      const score =
        (Math.abs(yawError) + Math.abs(pitchError) * 0.75 + distance * 0.0005) *
        (agent === this.touchTarget ? 0.75 : 1);
      if (score < bestScore) {
        best = agent;
        bestYaw = desiredYaw;
        bestPitch = desiredPitch;
        bestScore = score;
      }
    }

    this.touchTarget = best;
    if (!best) return false;

    if (this.touchAutoTarget) {
      const turnSpeed = 12 * dt;
      const yawError = Math.atan2(Math.sin(bestYaw - p.yaw), Math.cos(bestYaw - p.yaw));
      p.yaw += clamp(yawError, -turnSpeed, turnSpeed);
      p.pitch += clamp(bestPitch - p.pitch, -turnSpeed, turnSpeed);
    }

    const yawError = Math.atan2(Math.sin(bestYaw - p.yaw), Math.cos(bestYaw - p.yaw));
    return this.touchAutoFire && Math.abs(yawError) <= 0.035 && Math.abs(bestPitch - p.pitch) <= 0.035;
  }

  setTouchAction(action: TouchAction, pressed: boolean) {
    if (this.phase !== 'playing') return;
    switch (action) {
      case 'fire':
        if (pressed && !this.mouseDown[0]) this.justPressed[0] = true;
        this.mouseDown[0] = pressed;
        break;
      case 'aim':
        this.mouseDown[2] = pressed;
        break;
      case 'jump':
        if (pressed) this.keys.add('Space');
        else this.keys.delete('Space');
        break;
      case 'grenade':
        if (pressed) this.toggleGrenade();
        break;
      case 'medkit':
        if (pressed) this.useMedkit();
        break;
      case 'interact':
        if (pressed) this.tryInteract();
        break;
      case 'weapon-next':
        if (pressed) this.selectWeapon((this.player.slot + 1) % this.player.slots.length);
        break;
      case 'weapon-previous':
        if (pressed) this.selectWeapon((this.player.slot + this.player.slots.length - 1) % this.player.slots.length);
        break;
    }
  }

  private selectWeapon(index: number) {
    if (index < 0 || index >= this.player.slots.length) return;
    this.grenadeSelected = false;
    this.player.switchSlot(index);
  }

  private toggleGrenade() {
    if (this.grenadesRemaining > 0) {
      this.grenadeSelected = !this.grenadeSelected;
      return;
    }
    this.buyGrenadePack();
  }

  private buyGrenadePack() {
    if (!this.player.alive) {
      this.setPurchaseNotice('Respawn before buying a grenade pack.');
      return;
    }
    if (this.progress.credits < GRENADE_PACK_PRICE) {
      this.setPurchaseNotice(`Need ${GRENADE_PACK_PRICE} Credits for a grenade pack.`);
      return;
    }
    this.progress = { ...this.progress, credits: this.progress.credits - GRENADE_PACK_PRICE };
    savePlayerProgress(this.progress);
    this.grenadesRemaining = 3;
    this.grenadeSelected = true;
    this.setPurchaseNotice(`Bought 3 grenades · −${GRENADE_PACK_PRICE} Credits`);
  }

  toggleInventory() {
    if (this.phase !== 'playing') return;
    if (this.inventoryOpen) {
      this.closeInventory();
      return;
    }
    this.inventoryOpen = true;
    if (document.pointerLockElement) {
      this.relockAfterInventory = true;
      this.skipInventoryUnlockPause = true;
      document.exitPointerLock();
    }
    this.pushState();
  }

  private closeInventory() {
    this.inventoryOpen = false;
    if (this.relockAfterInventory) {
      this.relockAfterInventory = false;
      this.requestLock();
    }
    this.pushState();
  }

  purchaseOrEquipWeapon(id: string) {
    const weapon = WEAPONS.find((item) => item.id === id);
    if (!weapon) return;
    if (weapon.unlockLevel > this.progress.level) {
      this.setPurchaseNotice(`Unlocks at Level ${weapon.unlockLevel}.`);
      return;
    }

    const ownedSlot = this.player.slots.findIndex((slot) => slot.spec.id === id);
    if (ownedSlot >= 0) {
      this.selectWeapon(ownedSlot);
      this.closeInventory();
      return;
    }

    const price = weapon.purchasePrice ?? 0;
    if (price <= 0) {
      this.setPurchaseNotice('This weapon is not available to purchase.');
      return;
    }
    if (this.progress.credits < price) {
      this.setPurchaseNotice(`Need ${price} Credits for ${weapon.name}.`);
      return;
    }

    this.progress = {
      ...this.progress,
      credits: this.progress.credits - price,
      ownedWeapons: [...new Set([...this.progress.ownedWeapons, id])],
    };
    savePlayerProgress(this.progress);
    this.player.unlockWeapon(id);
    this.selectWeapon(this.player.slots.length - 1);
    this.setPurchaseNotice(`Purchased ${weapon.name} · −${price} Credits`);
    this.closeInventory();
  }

  private setPurchaseNotice(message: string) {
    this.purchaseNotice = message;
    this.purchaseNoticeUntil = this.time + 3;
    this.pushState();
  }

  private useMedkit() {
    const player = this.player;
    if (!player.alive || this.medkitsRemaining <= 0 || player.health >= player.maxHealth) return;
    player.health = Math.min(player.maxHealth, player.health + 60);
    this.medkitsRemaining--;
    this.grenadeSelected = false;
  }

  /* ------------------------------------------------------------- loop */
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (dt > 0.25) dt = 0.25;
    this.fpsAccum += dt;
    this.fpsCount++;
    if (this.fpsAccum > 0.5) {
      this.fps = Math.round(this.fpsCount / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsCount = 0;
    }
    this.adaptRenderResolution(dt);

    if (this.phase === 'playing') {
      this.update(dt);
    }
    this.renderer.render(this.scene, this.camera);
    this.updateDiagnostics(dt);
    this.stateTimer += dt;
    if (this.stateTimer > 0.1) {
      this.stateTimer = 0;
      this.pushState();
    }
  };

  private update(dt: number) {
    this.time += dt;
    this.timeLeft -= dt;

    // ---- player input
    const p = this.player;
    const k = this.keys;
    const input = p.input;
    input.x = clamp((k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + this.touchMoveX, -1, 1);
    input.y = clamp((k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0) + this.touchMoveY, -1, 1);
    input.sprint = k.has('ShiftLeft') || k.has('ShiftRight') || Math.hypot(this.touchMoveX, this.touchMoveY) > 0.92;
    input.crouch = k.has('KeyC') || k.has('ControlLeft');
    input.jump = k.has('Space');
    input.aim = this.mouseDown[2] && p.alive;
    input.fire = (this.mouseDown[0] || this.justPressed[0]) && p.alive;
    if (p.alive && !p.reloading && p.slotState.ammo === 0 && p.slotState.reserve > 0) p.startReload();

    // ---- simulate agents
    for (const a of this.agents) {
      if (a.isPlayer) {
        a.stepMovement(dt, this.colliders, 0, this.terrain);
      } else {
        if (a.alive) a.updateAI(this, dt);
        a.stepMovement(dt, this.colliders, a.pos.distanceTo(p.pos), this.terrain);
      }
      a.updateAnim(dt, this.time);
      if (!a.input.fire) a.fireLatch = false;
    }

    const autoFireReady = this.updateTouchAim(dt);
    input.fire = (this.mouseDown[0] || this.justPressed[0] || autoFireReady) && p.alive;

    // aim the camera first so shots leave exactly where the crosshair sits
    this.updateCamera(dt);

    // player fire
    if (p.alive && input.fire) {
      if (this.grenadeSelected) {
        if (this.justPressed[0]) this.throwGrenade();
      } else {
        const autoFire = this.touchAutoFire && autoFireReady;
        if (autoFire && !p.slotState.spec.auto && p.fireCooldown <= 0) p.fireLatch = false;
        this.tryFire(p, p.slotState.spec.auto || this.justPressed[0] || autoFire);
      }
    }
    this.justPressed[0] = false;
    this.updateGrenades(dt);

    // clamp world bounds
    const b = this.map.bounds;
    for (const a of this.agents) {
      a.pos.x = clamp(a.pos.x, b.minX + 1, b.maxX - 1);
      a.pos.z = clamp(a.pos.z, b.minZ + 1, b.maxZ - 1);
    }

    // ---- objectives
    this.updateObjectives(dt);

    // ---- respawn + match flow
    for (const a of this.agents) {
      if (!a.alive) {
        a.respawnTimer -= dt;
        if (a.respawnTimer <= 0) this.respawn(a, false);
      }
    }
    if (this.timeLeft <= 0 || this.scoreBlue >= this.scoreLimit || this.scoreRed >= this.scoreLimit) {
      this.endMatch();
    }

    // ---- caches
    for (const c of this.caches) c.cooldown = Math.max(0, c.cooldown - dt);
    const dist = Math.hypot(p.pos.x - this.caches[this.cacheIndexFor(p.team)].pos.x, p.pos.z - this.caches[this.cacheIndexFor(p.team)].pos.z);
    this.interactReady = dist < 3.2 && p.alive;
    this.interactHint = this.interactReady ? (this.caches[this.cacheIndexFor(p.team)].cooldown > 0 ? 'CACHE REARMING…' : 'REARM & HEAL [E]') : '';

    // ---- effects + camera
    this.updateEffects(dt);
    this.updateCamera(dt);
    this.viewModel.setWeapon(p.slotState.spec.model);
    this.viewModel.update({
      time: this.time,
      dt,
      speed: Math.hypot(p.vel.x, p.vel.z),
      sprinting: p.input.sprint && Math.hypot(p.vel.x, p.vel.z) > 4,
      crouching: p.crouch,
      airborne: p.airborne,
      aiming: p.input.aim,
      reloadProgress: p.reloading ? p.reloadTimer / p.slotState.spec.reloadTime : -1,
    });
    this.updateNameplates();

    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.6);
    this.camKick = Math.max(0, this.camKick - dt * 7);
    this.camRoll = lerp(this.camRoll, -this.player.input.x * 0.02, 1 - Math.exp(-8 * dt));
    this.cameraShakeTime = Math.max(0, this.cameraShakeTime - dt);
    if (this.cameraShakeTime === 0) this.cameraShakeStrength = 0;
    this.hitMarker = Math.max(0, this.hitMarker - dt);
  }

  private cacheIndexFor(team: Team) {
    return team === 'blue' ? 0 : 1;
  }

  private tryInteract() {
    const p = this.player;
    const cache = this.caches[this.cacheIndexFor(p.team)];
    if (Math.hypot(p.pos.x - cache.pos.x, p.pos.z - cache.pos.z) > 3.2 || !p.alive || cache.cooldown > 0) return;
    for (const s of p.slots) s.reserve = s.spec.reserve;
    p.health = Math.min(p.maxHealth, p.health + 45);
    cache.cooldown = 12;
    this.viewModel.interact();
    audio.reloadEnd();
  }

  private throwGrenade() {
    if (!this.player.alive || this.grenadesRemaining <= 0) return;
    const direction = new THREE.Vector3();
    this.camera.getWorldDirection(direction);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x536343, roughness: 0.78, metalness: 0.18 }),
    );
    mesh.position.copy(this.camera.position).addScaledVector(direction, 0.55);
    mesh.castShadow = true;
    this.scene.add(mesh);
    this.grenades.push({
      mesh,
      velocity: direction.multiplyScalar(12).add(new THREE.Vector3(0, 3.8, 0)),
      fuse: 2,
    });
    this.grenadesRemaining--;
    this.player.fireCooldown = Math.max(this.player.fireCooldown, 0.35);
    if (this.grenadesRemaining === 0) this.grenadeSelected = false;
  }

  private updateGrenades(dt: number) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const grenade = this.grenades[i];
      const previous = grenade.mesh.position.clone();
      grenade.velocity.y -= 9.81 * dt;
      const next = previous.clone().addScaledVector(grenade.velocity, dt);
      if (segmentBlocked(previous, next, this.colliders, true)) {
        grenade.velocity.multiplyScalar(-0.42);
      } else {
        const terrainFloor = this.terrain ? terrainHeightAt(next.x, next.z, this.terrain) ?? 0 : 0;
        const floor = Math.max(terrainFloor, supportHeight(next.x, next.z, previous.y, this.colliders, 1));
        if (next.y - 0.16 <= floor && grenade.velocity.y < 0) {
          next.y = floor + 0.16;
          grenade.velocity.y = Math.abs(grenade.velocity.y) * 0.42;
          grenade.velocity.x *= 0.76;
          grenade.velocity.z *= 0.76;
        }
        grenade.mesh.position.copy(next);
      }
      grenade.fuse -= dt;
      if (grenade.fuse <= 0) {
        this.detonateGrenade(grenade);
        this.grenades.splice(i, 1);
      }
    }
  }

  private detonateGrenade(grenade: GrenadeProjectile) {
    const origin = grenade.mesh.position.clone();
    this.scene.remove(grenade.mesh);
    grenade.mesh.geometry.dispose();
    (grenade.mesh.material as THREE.Material).dispose();
    const blastDistance = this.player.pos.distanceTo(origin);
    audio.explosion(blastDistance);
    const shake = clamp(1 - blastDistance / 26, 0, 1);
    this.cameraShakeStrength = Math.max(this.cameraShakeStrength, shake);
    this.cameraShakeTime = Math.max(this.cameraShakeTime, 0.42 * shake);

    const radius = 10;
    for (const target of this.agents) {
      if (!target.alive || target.team === this.player.team) continue;
      const point = new THREE.Vector3(target.pos.x, target.pos.y + target.eyeHeight * 0.65, target.pos.z);
      const distance = origin.distanceTo(point);
      if (distance >= radius) continue;
      const obstructionFactor = segmentBlocked(origin, point, this.colliders, false, this.terrain) ? 0.8 : 1;
      const damage = 300 * Math.pow(1 - distance / radius, 0.9) * obstructionFactor;
      target.applyDamage(damage, this.player, false, this, point, 'FRAG GRENADE');
    }

    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xff8a35, transparent: true, opacity: 0.62, depthWrite: false }),
    );
    mesh.position.copy(origin);
    mesh.scale.setScalar(0.4);
    this.scene.add(mesh);
    this.explosions.push({ mesh, life: 0.36, duration: 0.36 });
    this.spawnPuff(origin, 0xff8a35, 5);
  }

  private clearGrenadeEffects() {
    for (const grenade of this.grenades) {
      this.scene.remove(grenade.mesh);
      grenade.mesh.geometry.dispose();
      (grenade.mesh.material as THREE.Material).dispose();
    }
    for (const effect of this.explosions) {
      this.scene.remove(effect.mesh);
      effect.mesh.geometry.dispose();
      (effect.mesh.material as THREE.Material).dispose();
    }
    this.grenades = [];
    this.explosions = [];
  }

  private awardProgress(amount: number) {
    const previousLevel = this.progress.level;
    this.progress = addPlayerXp(this.progress, amount);
    savePlayerProgress(this.progress);
    if (this.progress.level > previousLevel) {
      for (const weapon of unlockedWeapons(this.progress.level)) this.player.unlockWeapon(weapon.id);
    }
  }

  private awardCredits(amount: number) {
    if (amount <= 0) return;
    this.progress = { ...this.progress, credits: this.progress.credits + amount };
    savePlayerProgress(this.progress);
  }

  /* ------------------------------------------------------------ combat */
  tryFire(shooter: Agent, wantFire: boolean) {
    if (!shooter.alive || !wantFire) return;
    if (shooter.fireCooldown > 0 || shooter.reloading) return;
    const slot = shooter.slotState;
    const spec = slot.spec;
    if (!spec.auto && shooter.fireLatch) return;
    if (slot.ammo <= 0) {
      if (shooter.isPlayer) audio.dryFire();
      shooter.fireCooldown = 0.3;
      if (slot.reserve > 0) shooter.startReload();
      return;
    }
    slot.ammo--;
    shooter.fireLatch = true;
    shooter.fireCooldown = 60 / spec.rpm;
    shooter.fireKick = 1;
    shooter.shotsFired++;

    const origin = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const muzzle = new THREE.Vector3();
    if (shooter.isPlayer) {
      const cameraDirection = new THREE.Vector3();
      this.camera.getWorldDirection(cameraDirection);
      this.camera.getWorldPosition(origin);

      let cameraBestT = spec.range;
      for (const bx of this.colliders) cameraBestT = Math.min(cameraBestT, rayBoxT(origin.x, origin.y, origin.z, cameraDirection.x, cameraDirection.y, cameraDirection.z, bx));
      if (this.terrain) cameraBestT = Math.min(cameraBestT, rayTerrainT(origin, cameraDirection, cameraBestT, this.terrain));
      for (const a of this.agents) {
        if (a === shooter || !a.alive) continue;
        for (const s of a.hitSpheres()) {
          cameraBestT = Math.min(cameraBestT, raySphereT(origin.x, origin.y, origin.z, cameraDirection.x, cameraDirection.y, cameraDirection.z, s.c.x, s.c.y, s.c.z, s.r));
        }
      }
      const aimTarget = origin.clone().addScaledVector(cameraDirection, cameraBestT);

      const moving = Math.hypot(shooter.vel.x, shooter.vel.z) > 1.2;
      let spread = shooter.input.aim ? spec.aimSpread : spec.spread;
      if (moving) spread *= 1.7;
      if (shooter.airborne) spread *= 2.2;
      if (shooter.crouch > 0.5) spread *= 0.65;
      if (spread > 0) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * spread;
        const up = new THREE.Vector3(0, 1, 0);
        const right = new THREE.Vector3().crossVectors(cameraDirection, up).normalize();
        const trueUp = new THREE.Vector3().crossVectors(right, cameraDirection).normalize();
        aimTarget.addScaledVector(right, Math.cos(a) * r).addScaledVector(trueUp, Math.sin(a) * r);
      }

      this.viewModel.getMuzzleWorldPosition(muzzle);
      origin.copy(muzzle);
      dir.subVectors(aimTarget, origin).normalize();
    } else {
      dir.set(Math.sin(shooter.yaw) * Math.cos(shooter.pitch), Math.sin(shooter.pitch), Math.cos(shooter.yaw) * Math.cos(shooter.pitch)).normalize();
      origin.set(shooter.pos.x, shooter.pos.y + shooter.eyeHeight, shooter.pos.z);
      shooter.rig.root.updateMatrixWorld(true);
      shooter.rig.muzzle.getWorldPosition(muzzle);

      let spread = shooter.input.aim ? spec.aimSpread : spec.spread;
      const moving = Math.hypot(shooter.vel.x, shooter.vel.z) > 1.2;
      if (moving) spread *= 1.7;
      if (shooter.airborne) spread *= 2.2;
      if (shooter.crouch > 0.5) spread *= 0.65;
      spread *= lerp(1.5, 1.0, clamp(shooter.accuracy, 0.4, 1.6));
      if (spread > 0) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * spread;
        const up = new THREE.Vector3(0, 1, 0);
        const right = new THREE.Vector3().crossVectors(dir, up).normalize();
        const trueUp = new THREE.Vector3().crossVectors(right, dir).normalize();
        dir.addScaledVector(right, Math.cos(a) * r).addScaledVector(trueUp, Math.sin(a) * r).normalize();
      }
    }

    // hitscan uses the exact muzzle-origin/tracer trajectory
    let bestT = spec.range;
    let hitAgent: Agent | null = null;
    let head = false;
    for (const bx of this.colliders) {
      const t = rayBoxT(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, bx);
      if (t < bestT) {
        bestT = t;
        hitAgent = null;
      }
    }
    if (this.terrain) {
      const terrainHit = rayTerrainT(origin, dir, bestT, this.terrain);
      if (terrainHit < bestT) {
        bestT = terrainHit;
        hitAgent = null;
      }
    }
    for (const a of this.agents) {
      if (a === shooter || !a.alive || a.team === shooter.team) continue;
      const spheres = a.hitSpheres();
      for (const s of spheres) {
        const t = raySphereT(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, s.c.x, s.c.y, s.c.z, s.r);
        if (t < bestT) {
          bestT = t;
          hitAgent = a;
          head = s.head;
        }
      }
    }
    const end = origin.clone().addScaledVector(dir, Math.min(bestT, spec.range));
    this.spawnTracer(muzzle, end, spec.tracerColor);
    if (shooter.isPlayer) {
      this.viewModel.fire();
      this.spawnPuff(muzzle, 0x9b9b91, 0.32);
    }

    if (hitAgent) {
      const falloff =
        bestT <= spec.falloffStart ? 1 : lerp(1, spec.minDamageMult, clamp((bestT - spec.falloffStart) / (spec.range - spec.falloffStart), 0, 1));
      const dmg = spec.damage * (head ? spec.headMult : 1) * falloff;
      this.tmpV.copy(end);
      hitAgent.applyDamage(dmg, shooter, head, this, this.tmpV);
      this.spawnPuff(end, head ? 0xff4d4d : 0xff2222, head ? 1.5 : 1.0);
    } else {
      this.lastNormal.copy(this.computeRayNormal(origin, dir, bestT));
      this.spawnImpact(end);
    }

    // recoil
    if (shooter.isPlayer) {
      this.camKick += spec.recoil * 0.0075;
      shooter.pitch += spec.recoil * 0.0011;
      shooter.pitch = clamp(shooter.pitch, -1.35, 1.35);
      shooter.yaw += randRange(-1, 1) * spec.recoil * 0.0006;
    }

    const dist = shooter.isPlayer ? 0 : shooter.pos.distanceTo(this.player.pos);
    audio.shot(spec.kind, dist);
    const fm = shooter.rig.flash.material as THREE.SpriteMaterial;
    fm.opacity = 1;
    shooter.rig.flash.scale.setScalar(randRange(0.32, 0.5));
  }

  onDamage(target: Agent, attacker: Agent, amount: number, headshot: boolean, point: THREE.Vector3, weaponName?: string) {
    attacker.damageDone += amount;
    if (attacker.isPlayer) {
      this.hitMarker = 0.28;
      this.headshotMarker = headshot;
      if (headshot) audio.headshot();
      else audio.hitMarker();
    }
    if (target.isPlayer) {
      this.damageFlash = Math.min(1.2, this.damageFlash + amount * 0.02);
      audio.hurt();
      const dx = attacker.pos.x - target.pos.x;
      const dz = attacker.pos.z - target.pos.z;
      this.damageDir = Math.atan2(dx, dz) - target.yaw;
      this.camKick += 0.06;
    } else if (attacker.isPlayer && target.team !== attacker.team && target.health > 0) {
      audio.enemyHurt();
    }
    if (target.health <= 0) {
      target.streak = 0;
      attacker.kills++;
      attacker.streak++;
      attacker.score += KILL_SCORE;
      if (attacker.isPlayer) {
        this.awardProgress(KILL_XP);
        this.awardCredits(KILL_CREDIT_REWARD);
      }
      const killId = this.feedId++;
      this.killfeed.push({
        id: killId,
        killer: attacker.name,
        victim: target.name,
        killerTeam: attacker.team,
        victimTeam: target.team,
        head: headshot,
        weapon: weaponName ?? attacker.slotState.spec.name,
        t: this.time,
      });
      if (attacker.isPlayer) {
        this.killReward = { id: killId, points: KILL_SCORE, headshot, t: this.time };
      }
      if (this.killfeed.length > 6) this.killfeed.shift();
      if (attacker.isPlayer) audio.objectiveTaken(attacker.team);
      void point;
    }
  }

  /* ---------------------------------------------------------- objectives */
  private updateObjectives(dt: number) {
    for (const o of this.objectives) {
      let blue = 0;
      let red = 0;
      for (const a of this.agents) {
        if (!a.alive) continue;
        const d = Math.hypot(a.pos.x - o.position.x, a.pos.z - o.position.z);
        if (d > o.radius) continue;
        if (a.team === 'blue') blue++;
        else red++;
      }
      const contested = blue > 0 && red > 0;
      const presence = blue > 0 ? 'blue' : red > 0 ? 'red' : null;
      let tick = false;
      if (presence && !contested && presence !== o.owner) {
        const rate = 0.2 + Math.min(0.4, (blue > 0 ? blue : red) - 1) * 0.16;
        o.progress += rate * dt;
        tick = true;
        if (o.progress >= 1) {
          o.progress = 0;
          o.owner = presence;
          this.objectiveTakenAt[o.id] = this.time;
          audio.objectiveTaken(presence);
          for (const a of this.agents) {
            if (a.team === presence && Math.hypot(a.pos.x - o.position.x, a.pos.z - o.position.z) < o.radius + 6) {
              a.score += 150;
              if (a.isPlayer) {
                this.awardProgress(OBJECTIVE_CAPTURE_XP);
                this.awardCredits(OBJECTIVE_CREDIT_REWARD);
              }
            }
          }
        }
      } else if (!presence && o.owner === 'none' && o.progress > 0) {
        o.progress = Math.max(0, o.progress - dt * 0.1);
      }
      if (tick && this.time % 0.5 < dt) audio.captureTick(presence!);
      setObjectiveVisual(o, o.owner, contested || o.progress > 0.02);

      // team score from ownership
      if (o.owner === 'blue') this.scoreBlue += dt * 1.4;
      else if (o.owner === 'red') this.scoreRed += dt * 1.4;
    }
    // animate markers
    for (const o of this.objectives) {
      const dia = o.marker.getObjectByName('diamond');
      if (dia) {
        dia.rotation.y += dt * 1.6;
        dia.rotation.x += dt * 0.8;
        dia.position.y = 5.2 + Math.sin(this.time * 1.5 + (o.id === 'A' ? 0 : 1.4)) * 0.25;
      }
    }
  }

  /* -------------------------------------------------------------- flow */
  private respawn(a: Agent, initial: boolean) {
    const spawns = this.map.spawns[a.team];
    const placed = this.agents.filter(
      (other) => other !== a && (initial ? this.spawnedAgents.has(other) : other.alive),
    );
    let best = spawns[Math.floor(Math.random() * spawns.length)];
    let bestScore = -Infinity;
    if (placed.length > 0) {
      for (const s of spawns) {
        let minDist = Infinity;
        for (const other of placed) {
          minDist = Math.min(minDist, Math.hypot(other.pos.x - s.x, other.pos.z - s.z));
        }
        const score = minDist + randRange(0, 0.5);
        if (score > bestScore) {
          bestScore = score;
          best = s;
        }
      }
    }
    // face the middle of the map
    a.spawnAt(best.clone(), Math.atan2(-best.x, -best.z));
    this.spawnedAgents.add(a);
  }

  private endMatch() {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    audio.pauseMusic();
    const b = Math.round(this.scoreBlue);
    const r = Math.round(this.scoreRed);
    this.winner = b === r ? 'draw' : b > r ? 'blue' : 'red';
    this.scoreBlue = b;
    this.scoreRed = r;
    audio.matchEnd(this.winner === this.player.team);
    if (document.pointerLockElement) document.exitPointerLock();
    this.pushState();
  }

  setPhase(p: Phase, capturePointer = true) {
    this.phase = p;
    if (p === 'paused') {
      audio.pauseMusic();
      this.keys.clear();
      this.mouseDown[0] = false;
      this.mouseDown[2] = false;
      this.justPressed[0] = false;
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      if (document.pointerLockElement) document.exitPointerLock();
    }
    if (p === 'playing') audio.startMusic();
    if (p === 'playing' && capturePointer) this.requestLock();
    this.pushState();
  }

  setScoreboard(open: boolean) {
    this.scoreboardOpen = open;
  }

  get showScoreboard() {
    return this.scoreboardOpen;
  }

  restart(capturePointer = true) {
    this.clearGrenadeEffects();
    this.grenadesRemaining = 0;
    this.medkitsRemaining = 1;
    this.grenadeSelected = false;
    this.inventoryOpen = false;
    this.relockAfterInventory = false;
    this.skipInventoryUnlockPause = false;
    this.purchaseNotice = '';
    this.purchaseNoticeUntil = 0;
    this.cameraShakeTime = 0;
    this.cameraShakeStrength = 0;
    this.time = 0;
    this.timeLeft = this.opts.matchTime;
    this.scoreBlue = 0;
    this.scoreRed = 0;
    this.winner = null;
    this.killfeed = [];
    this.killReward = null;
    for (const o of this.objectives) {
      o.owner = 'none';
      o.progress = 0;
    }
    this.spawnedAgents.clear();
    for (const a of this.agents) {
      a.kills = 0;
      a.deaths = 0;
      a.score = 0;
      a.damageDone = 0;
      this.respawn(a, true);
    }
    this.phase = 'playing';
    audio.startMusic();
    if (capturePointer) this.requestLock();
    this.pushState();
  }

  /* ------------------------------------------------------------- camera */
  private updateCamera(dt: number) {
    const p = this.player;
    const aiming = p.input.aim && p.alive;
    const eyeY = p.pos.y + p.eyeHeight + (aiming ? 0.02 : 0.06);
    const pivot = this.tmpV.set(p.pos.x, eyeY, p.pos.z);
    const cp = Math.cos(p.pitch);
    const dir = this.tmpV2.set(Math.sin(p.yaw) * cp, Math.sin(p.pitch), Math.cos(p.yaw) * cp).normalize();
    this.camera.position.copy(pivot);
    this.cameraTarget.copy(pivot).addScaledVector(dir, 12);
    this.camera.lookAt(this.cameraTarget);
    const shake = this.cameraShakeStrength * clamp(this.cameraShakeTime / 0.42, 0, 1);
    if (shake > 0) {
      this.camera.position.x += randRange(-1, 1) * shake * 0.06;
      this.camera.position.y += randRange(-1, 1) * shake * 0.045;
    }
    if (this.camKick > 0 || shake > 0) {
      this.camera.rotateX(this.camKick * 0.12 + randRange(-1, 1) * shake * 0.055);
      this.camera.rotateZ(this.camRoll + randRange(-1, 1) * (this.camKick * 0.01 + shake * 0.065));
    }
    const fov = aiming ? 52 : 72;
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = lerp(this.camera.fov, fov, 1 - Math.exp(-12 * dt));
      this.camera.updateProjectionMatrix();
    }
  }

  private updateNameplates() {
    for (const a of this.agents) {
      if (a.isPlayer) {
        a.rig.nameplate.visible = false;
        a.rig.enemyPointer.visible = false;
        continue;
      }
      a.rig.nameplate.visible = a.alive && a.team === this.player.team;
      a.rig.enemyPointer.visible = a.alive && a.team !== this.player.team;
    }
  }

  /* ------------------------------------------------------------ effects */
  private spawnTracer(from: THREE.Vector3, to: THREE.Vector3, color: number) {
    const t = this.tracers.find((x) => x.life <= 0);
    if (!t) return;
    const len = from.distanceTo(to);
    if (len < 0.2) return;
    t.mesh.visible = true;
    t.mesh.position.copy(from).add(to).multiplyScalar(0.5);
    t.mesh.lookAt(to);
    t.mesh.scale.set(1, 1, len);
    (t.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
    (t.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85;
    t.life = 0.055;
  }

  private spawnPuff(at: THREE.Vector3, color: number, scale: number) {
    const p = this.puffs.find((x) => x.life <= 0);
    if (!p) return;
    p.sprite.visible = true;
    p.sprite.position.copy(at);
    p.sprite.scale.setScalar(0.3 * scale);
    (p.sprite.material as THREE.SpriteMaterial).color.setHex(color);
    (p.sprite.material as THREE.SpriteMaterial).opacity = 0.9;
    p.life = 0.22;
    p.max = 0.22;
    p.grow = 2.6 * scale;
  }

  private spawnImpact(at: THREE.Vector3) {
    const p = this.puffs.find((x) => x.life <= 0);
    if (p) {
      p.sprite.visible = true;
      p.sprite.position.copy(at);
      p.sprite.scale.setScalar(0.22);
      (p.sprite.material as THREE.SpriteMaterial).color.setHex(0xffd9a0);
      (p.sprite.material as THREE.SpriteMaterial).opacity = 0.8;
      p.life = 0.18;
      p.max = 0.18;
      p.grow = 2.0;
    }
    const d = this.decals[this.decalIndex++ % this.decals.length];
    d.visible = true;
    d.position.copy(at);
    d.lookAt(at.clone().add(this.lastNormal));
    (d.material as THREE.MeshBasicMaterial).opacity = 0.85;
  }

  private lastNormal = new THREE.Vector3(0, 1, 0);

  private computeRayNormal(o: THREE.Vector3, d: THREE.Vector3, t: number): THREE.Vector3 {
    const px = o.x + d.x * t;
    const py = o.y + d.y * t;
    const pz = o.z + d.z * t;
    for (const b of this.colliders) {
      if (px < b.minX - 0.02 || px > b.maxX + 0.02) continue;
      if (py < b.minY - 0.02 || py > b.maxY + 0.02) continue;
      if (pz < b.minZ - 0.02 || pz > b.maxZ + 0.02) continue;
      const dx = Math.min(Math.abs(px - b.minX), Math.abs(px - b.maxX));
      const dy = Math.min(Math.abs(py - b.minY), Math.abs(py - b.maxY));
      const dz = Math.min(Math.abs(pz - b.minZ), Math.abs(pz - b.maxZ));
      const n = new THREE.Vector3();
      if (dx <= dy && dx <= dz) n.set(px - (b.minX + b.maxX) / 2 >= 0 ? 1 : -1, 0, 0);
      else if (dy <= dz) n.set(0, py - (b.minY + b.maxY) / 2 >= 0 ? 1 : -1, 0);
      else n.set(0, 0, pz - (b.minZ + b.maxZ) / 2 >= 0 ? 1 : -1);
      return n;
    }
    return new THREE.Vector3(0, 1, 0);
  }

  private updateEffects(dt: number) {
    for (const t of this.tracers) {
      if (t.life > 0) {
        t.life -= dt;
        const m = t.mesh.material as THREE.MeshBasicMaterial;
        m.opacity = Math.max(0, (t.life / 0.055) * 0.85);
        if (t.life <= 0) t.mesh.visible = false;
      }
    }
    for (const p of this.puffs) {
      if (p.life > 0) {
        p.life -= dt;
        const k = 1 - p.life / p.max;
        p.sprite.scale.setScalar(0.3 + k * p.grow);
        (p.sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, (1 - k) * 0.9);
        if (p.life <= 0) p.sprite.visible = false;
      }
    }
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const effect = this.explosions[i];
      effect.life -= dt;
      const progress = 1 - effect.life / effect.duration;
      effect.mesh.scale.setScalar(0.4 + progress * 9.6);
      (effect.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.62;
      if (effect.life <= 0) {
        this.scene.remove(effect.mesh);
        effect.mesh.geometry.dispose();
        (effect.mesh.material as THREE.Material).dispose();
        this.explosions.splice(i, 1);
      }
    }
  }

  /* -------------------------------------------------------------- state */
  private pushState() {
    const p = this.player;
    const slot = p.slotState;
    const spreadBase = p.input.aim ? slot.spec.aimSpread : slot.spec.spread;
    const moving = Math.hypot(p.vel.x, p.vel.z) > 1.2;
    const objectiveState = this.objectives.map((o) => {
      let blue = 0;
      let red = 0;
      for (const a of this.agents) {
        if (!a.alive) continue;
        if (Math.hypot(a.pos.x - o.position.x, a.pos.z - o.position.z) > o.radius) continue;
        if (a.team === 'blue') blue++;
        else red++;
      }
      return {
        id: o.id,
        name: o.name,
        owner: o.owner,
        progress: o.progress,
        contested: blue > 0 && red > 0,
        distance: Math.round(Math.hypot(p.pos.x - o.position.x, p.pos.z - o.position.z)),
      };
    });
    const near = objectiveState.reduce<{ id: string; progress: number } | null>((acc, o) => {
      if (o.distance < 6 && (o.contested || o.progress > 0.02) && (!acc || o.progress > acc.progress)) return { id: o.id, progress: o.progress };
      return acc;
    }, null);

    this.onStateCb({
      phase: this.phase,
      hp: Math.max(0, Math.round(p.health)),
      maxHp: p.maxHealth,
      alive: p.alive,
      respawnIn: Math.max(0, p.respawnTimer),
      ammo: slot.ammo,
      mag: slot.spec.mag,
      reserve: slot.reserve,
      weaponName: slot.spec.name,
      grenadesRemaining: this.grenadesRemaining,
      grenadePackPrice: GRENADE_PACK_PRICE,
      medkitsRemaining: this.medkitsRemaining,
      grenadeSelected: this.grenadeSelected,
      credits: this.progress.credits,
      inventoryOpen: this.inventoryOpen,
      purchaseNotice: this.purchaseNotice && this.time < this.purchaseNoticeUntil ? this.purchaseNotice : null,
      shopWeapons: WEAPONS.map((weapon) => ({
        id: weapon.id,
        name: weapon.name,
        unlockLevel: weapon.unlockLevel,
        price: weapon.purchasePrice ?? 0,
        owned: p.slots.some((ownedSlot) => ownedSlot.spec.id === weapon.id),
      })),
      weaponIndex: p.slot,
      weaponCount: p.slots.length,
      reloading: p.reloading,
      reloadProgress: p.reloading ? clamp(p.reloadTimer / slot.spec.reloadTime, 0, 1) : 0,
      crouching: p.crouch > 0.5,
      sprinting: p.input.sprint && Math.hypot(p.vel.x, p.vel.z) > 4,
      aiming: p.input.aim,
      spread: (moving ? spreadBase * 1.7 : spreadBase) + (p.airborne ? 0.02 : 0),
      scoreBlue: Math.round(this.scoreBlue),
      scoreRed: Math.round(this.scoreRed),
      timeLeft: Math.max(0, this.timeLeft),
      objectives: objectiveState,
      killfeed: this.killfeed.filter((k) => this.time - k.t < 7),
      killReward:
        this.killReward && this.time - this.killReward.t < KILL_REWARD_DURATION
          ? {
              id: this.killReward.id,
              points: this.killReward.points,
              headshot: this.killReward.headshot,
              remaining: KILL_REWARD_DURATION - (this.time - this.killReward.t),
            }
          : null,
      scoreboard: this.agents
        .map((a) => ({ name: a.name, team: a.team, kills: a.kills, deaths: a.deaths, score: Math.round(a.score), isPlayer: a.isPlayer, alive: a.alive }))
        .sort((x, y) => y.score - x.score),
      hitMarker: this.hitMarker,
      headshotMarker: this.headshotMarker,
      damage: this.damageFlash,
      damageDir: this.damageDir,
      winner: this.winner,
      playerTeam: p.team,
      kills: p.kills,
      deaths: p.deaths,
      streak: p.streak,
      playerLevel: this.progress.level,
      playerXp: this.progress.xp,
      nextLevelXp: xpToNextLevel(this.progress.level),
      fps: this.fps,
      canInteract: this.interactReady,
      interactHint: this.interactHint,
      agents: this.agents.map((a) => ({ x: a.pos.x, z: a.pos.z, team: a.team, alive: a.alive, isPlayer: a.isPlayer, yaw: a.yaw })),
      nearObjective: near?.id ?? null,
      captureProgress: near?.progress ?? 0,
      yaw: p.yaw,
      mapName: this.map.name,
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.unbindEvents();
    this.clearGrenadeEffects();
    this.diagnosticsOverlay?.remove();
    for (const a of this.agents) a.rig.dispose();
    this.viewModel.dispose();
    this.renderer.dispose();
  }
}


