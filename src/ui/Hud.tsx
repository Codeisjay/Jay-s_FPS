import { useEffect, useRef } from 'react';
import type { HudState } from '../game/Game';
import { KILL_CREDIT_REWARD, OBJECTIVE_CREDIT_REWARD } from '../game/progression';

export interface MinimapData {
  walls: { x: number; z: number; w: number; d: number }[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  objectives: { id: string; name: string; x: number; z: number; radius: number }[];
  mapName: string;
  team: 'blue' | 'red';
}

export const TEAM_COLOR: Record<'blue' | 'red', string> = {
  blue: '#4a9bff',
  red: '#ff6a3c',
};

export function teamColor(t: 'blue' | 'red' | 'none'): string {
  return t === 'blue' ? TEAM_COLOR.blue : t === 'red' ? TEAM_COLOR.red : '#9aa6b2';
}

function Minimap({ data, state }: { data: MinimapData; state: HudState }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const size = 190;
    const dpr = Math.min(window.devicePixelRatio, 2);
    if (cv.width !== size * dpr) {
      cv.width = size * dpr;
      cv.height = size * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const b = data.bounds;
    const spanX = b.maxX - b.minX;
    const spanZ = b.maxZ - b.minZ;
    const scale = Math.min(size / spanX, size / spanZ) * 0.94;
    const ox = size / 2 - ((b.minX + b.maxX) / 2) * scale;
    const oz = size / 2 - ((b.minZ + b.maxZ) / 2) * scale;
    const px = (x: number) => ox + x * scale;
    const pz = (z: number) => oz + z * scale;

    ctx.fillStyle = 'rgba(10,14,20,0.82)';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(120,160,200,0.25)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 6; g++) {
      const t = (g / 5) * size;
      ctx.beginPath();
      ctx.moveTo(t, 0);
      ctx.lineTo(t, size);
      ctx.moveTo(0, t);
      ctx.lineTo(size, t);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(150,175,200,0.4)';
    for (const w of data.walls) {
      ctx.fillRect(px(w.x - w.w / 2), pz(w.z - w.d / 2), Math.max(2, w.w * scale), Math.max(2, w.d * scale));
    }
    for (const o of data.objectives) {
      const st = state.objectives.find((s) => s.id === o.id);
      const col = st ? teamColor(st.owner) : '#9aa6b2';
      ctx.beginPath();
      ctx.arc(px(o.x), pz(o.z), o.radius * scale, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(120,150,180,0.14)';
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(o.id, px(o.x), pz(o.z) + 4);
    }
    for (const a of state.agents) {
      if (!a.alive) continue;
      const isTeam = a.team === state.playerTeam;
      if (!isTeam && !a.isPlayer) {
        // enemies are only drawn when the team can see them on radar (approx: teammates nearby)
        let seen = false;
        for (const t of state.agents) {
          if (t.team === state.playerTeam && t.alive && Math.hypot(t.x - a.x, t.z - a.z) < 26) seen = true;
        }
        if (!seen) continue;
      }
      const col = a.isPlayer ? '#ffffff' : isTeam ? TEAM_COLOR[a.team] : '#ff4d4d';
      ctx.beginPath();
      ctx.arc(px(a.x), pz(a.z), a.isPlayer ? 4 : 3, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      if (a.isPlayer) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px(a.x), pz(a.z));
        const fx = Math.sin(a.yaw);
        const fz = Math.cos(a.yaw);
        ctx.lineTo(px(a.x) + fx * 14, pz(a.z) + fz * 14);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = 'rgba(150,190,230,0.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
  }, [data, state]);
  return <canvas ref={ref} className="rounded-sm" />;
}

function Crosshair({ state }: { state: HudState }) {
  const h = typeof window !== 'undefined' ? window.innerHeight : 900;
  const fovHalf = ((state.aiming ? 52 : 72) * Math.PI) / 180 / 2;
  const gap = Math.min(70, (state.spread / fovHalf) * (h / 2) * 0.5 + 6);
  const len = state.aiming ? 5 : 8;
  const hit = state.hitMarker > 0;
  const color = state.aiming ? 'rgba(190,255,230,0.95)' : 'rgba(230,245,255,0.85)';
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div className="relative h-24 w-24">
        <div className="absolute left-1/2 top-1/2 h-[3px] w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/90" />
        {[0, 90, 180, 270].map((deg) => (
          <div
            key={deg}
            className="absolute left-1/2 top-1/2 origin-left"
            style={{
              width: len,
              height: 2,
              background: color,
              transform: `rotate(${deg}deg) translateX(${gap}px) translateY(-1px)`,
              opacity: state.alive ? 1 : 0,
            }}
          />
        ))}
        {hit && (
          <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" style={{ opacity: Math.min(1, state.hitMarker * 4) }}>
            <g stroke={state.headshotMarker ? '#ff5c5c' : '#ffffff'} strokeWidth="2.6" strokeLinecap="round">
              <line x1="10" y1="10" x2="17" y2="17" />
              <line x1="30" y1="10" x2="23" y2="17" />
              <line x1="10" y1="30" x2="17" y2="23" />
              <line x1="30" y1="30" x2="23" y2="23" />
            </g>
          </svg>
        )}
      </div>
    </div>
  );
}

function InventoryPanel({
  state,
  onPurchase,
  onClose,
}: {
  state: HudState;
  onPurchase: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <div
      className="pointer-events-auto absolute inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm"
      onClick={onClose}
      onMouseDown={(event) => event.stopPropagation()}
    >
      <div
        className="w-full max-w-2xl border border-amber-300/30 bg-[#0a1018]/95 p-4 shadow-2xl sm:p-6"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h2 className="text-sm font-black tracking-[0.3em] text-amber-200">FIELD ARMORY</h2>
            <p className="mt-1 text-[10px] tracking-widest text-white/50">WEAPONS UNLOCK BY LEVEL · PURCHASES ARE SAVED TO YOUR ACCOUNT</p>
          </div>
          <div className="text-right">
            <div className="font-mono text-lg font-bold text-emerald-300">{state.credits.toLocaleString()} CR</div>
            <button type="button" onClick={onClose} className="mt-1 text-[10px] font-bold tracking-widest text-white/60 hover:text-white">
              CLOSE
            </button>
          </div>
        </div>
        <div className="mt-4 grid max-h-[60vh] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
          {state.shopWeapons.map((weapon) => {
            const unlocked = weapon.unlockLevel <= state.playerLevel;
            const label = weapon.owned ? 'EQUIP' : !unlocked ? `LEVEL ${weapon.unlockLevel}` : weapon.price ? `BUY · ${weapon.price} CR` : 'EQUIP';
            return (
              <div key={weapon.id} className="flex items-center justify-between gap-2 border border-white/10 bg-white/[0.03] p-3">
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-bold tracking-widest text-white/90">{weapon.name}</div>
                  <div className="mt-1 text-[9px] tracking-widest text-white/45">
                    {weapon.owned ? 'IN INVENTORY' : unlocked ? `UNLOCKED · ${weapon.price} CR` : `LEVEL ${weapon.unlockLevel} REQUIRED`}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!unlocked}
                  aria-label={`${label} ${weapon.name}`}
                  onClick={() => onPurchase(weapon.id)}
                  className="shrink-0 border border-amber-300/40 bg-amber-300/10 px-2 py-2 text-[9px] font-bold tracking-widest text-amber-100 enabled:hover:bg-amber-300/20 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {label}
                </button>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[9px] leading-relaxed text-white/45">
          Earn {KILL_CREDIT_REWARD} Credits per elimination and {OBJECTIVE_CREDIT_REWARD} per objective capture. Use G or the mobile grenade button to buy a 3-grenade pack for {state.grenadePackPrice} Credits.
        </p>
      </div>
    </div>
  );
}

function Compass({ yaw }: { yaw: number }) {
  const deg = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
  const marks: string[] = [];
  const labels = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let i = -4; i <= 4; i++) {
    const d = Math.round((deg + i * 45 + 720) / 45) % 8;
    marks.push(labels[d]);
  }
  return (
    <div className="hud-font pointer-events-none absolute left-1/2 top-2 h-8 w-[min(420px,78vw)] -translate-x-1/2 overflow-hidden rounded-b-sm">
      <div className="flex h-full items-center justify-between border-b border-sky-300/25 bg-gradient-to-b from-black/35 to-transparent px-2 font-mono text-[10px] tracking-[0.28em] text-white/70 sm:text-[11px]">
        {marks.map((m, i) => (
          <span key={i} className={i === 4 ? 'scale-110 text-sky-100' : 'text-white/35'}>
            {m}
          </span>
        ))}
      </div>
      <div className="mx-auto h-2 w-[2px] bg-sky-300 shadow-[0_0_8px_rgba(74,155,255,0.9)]" />
    </div>
  );
}

export function Hud({
  state,
  mapData,
  mobile = false,
  onInventoryToggle,
  onPurchaseWeapon,
}: {
  state: HudState;
  mapData: MinimapData;
  mobile?: boolean;
  onInventoryToggle: () => void;
  onPurchaseWeapon: (id: string) => void;
}) {
  const hpPct = (state.hp / state.maxHp) * 100;
  const mins = Math.floor(state.timeLeft / 60);
  const secs = Math.floor(state.timeLeft % 60);
  const blueObj = state.objectives.filter((o) => o.owner === 'blue').length;
  const redObj = state.objectives.filter((o) => o.owner === 'red').length;

  return (
    <div className={`hud-font ${mobile ? 'hud-mobile' : ''} pointer-events-none absolute inset-0 select-none font-sans text-white`}>
      <Compass yaw={state.yaw} />

      {/* score bar */}
      <div className="absolute left-1/2 top-11 flex -translate-x-1/2 items-stretch gap-0">
        <div className="hud-score-blue hud-cut-blue flex min-w-[52px] items-center justify-end gap-1 px-1.5 py-1.5 sm:min-w-[112px] sm:gap-2 sm:px-3">
          <span className="font-mono text-lg font-bold leading-none sm:text-2xl" style={{ color: TEAM_COLOR.blue }}>
            {state.scoreBlue}
          </span>
          <span className="text-[10px] font-semibold tracking-widest text-blue-300/80">{blueObj}/2</span>
        </div>
        <div className="hud-score-center hud-cut flex flex-col items-center justify-center px-2 py-1 sm:min-w-[112px] sm:px-4">
          <span className="font-mono text-base font-bold leading-none tabular-nums sm:text-lg">
            {mins}:{secs.toString().padStart(2, '0')}
          </span>
          <span className="text-[9px] tracking-[0.2em] text-white/50">ELIMINATION</span>
        </div>
        <div className="hud-score-red hud-cut-red flex min-w-[52px] items-center gap-1 px-1.5 py-1.5 sm:min-w-[112px] sm:gap-2 sm:px-3">
          <span className="text-[10px] font-semibold tracking-widest text-orange-300/80">{redObj}/2</span>
          <span className="font-mono text-lg font-bold leading-none sm:text-2xl" style={{ color: TEAM_COLOR.red }}>
            {state.scoreRed}
          </span>
        </div>
      </div>

      {/* objective chips */}
      <div className="absolute left-1/2 top-[92px] flex -translate-x-1/2 gap-1.5 sm:gap-2">
        {state.objectives.map((o) => (
          <div
            key={o.id}
            className="hud-objective relative w-[min(150px,43vw)] overflow-hidden border px-1.5 py-1 sm:px-2"
            style={{ borderColor: teamColor(o.owner) + '88' }}
          >
            <div className="flex items-center justify-between text-[10px] font-semibold tracking-widest">
              <span style={{ color: teamColor(o.owner) }}>
                {o.id} · {o.name}
              </span>
              <span className="text-white/50">{o.distance}m</span>
            </div>
            <div className="mt-1 h-[3px] w-full bg-white/10">
              <div className="h-full transition-all" style={{ width: `${o.progress * 100}%`, background: teamColor(o.owner) }} />
            </div>
            {o.contested && <div className="mt-0.5 text-[9px] tracking-widest text-amber-300">CONTESTED</div>}
          </div>
        ))}
      </div>

      {!mobile && (
        <button
          type="button"
          onClick={onInventoryToggle}
          className="hud-objective pointer-events-auto absolute right-3 top-40 px-3 py-2 text-[9px] font-bold tracking-widest text-amber-100"
        >
          ARMORY · B · {state.credits.toLocaleString()} CR
        </button>
      )}

      {/* kill feed */}
      <div className={`hud-kill-feed absolute right-2 top-3 flex w-[min(300px,50vw)] flex-col items-end gap-1 sm:right-3 ${mobile ? 'hud-kill-feed-mobile' : ''}`}>
        {state.killfeed.map((k) => (
          <div key={k.id} className="hud-kill flex max-w-full items-center gap-1.5 overflow-hidden px-2 py-1 text-[9px] sm:gap-2 sm:text-[11px]">
            <span className="truncate font-bold" style={{ color: TEAM_COLOR[k.killerTeam] }}>
              {k.killer}
            </span>
            <span className="text-white/50">{k.head ? '☠' : '⨯'}</span>
            <span className="truncate font-bold" style={{ color: TEAM_COLOR[k.victimTeam] }}>
              {k.victim}
            </span>
          </div>
        ))}
      </div>

      {/* minimap */}
      <div className={`hud-map-stack absolute left-3 top-3 ${mobile ? 'hud-map-stack-mobile' : ''}`}>
        <div className="hud-minimap">
          <Minimap data={mapData} state={state} />
        </div>
        <div className="hud-map-meta hud-cut mt-1 flex items-center justify-between gap-1 px-1.5 py-1 text-[8px] tracking-widest text-white/70 sm:px-2 sm:text-[10px]">
          <span className="min-w-0 truncate">{mapData.mapName}</span>
          <span className="shrink-0 text-sky-200">{state.fps} FPS</span>
        </div>
        <div className={`hud-cut mt-1 px-1.5 py-1 ${mobile ? 'hidden' : ''}`}>
          <div className="flex justify-between gap-2 text-[8px] font-bold tracking-widest text-emerald-200">
            <span>LV {state.playerLevel}</span>
            <span>{state.playerXp}/{state.nextLevelXp} XP</span>
          </div>
          <div className="mt-1 h-1 bg-white/10">
            <div className="h-full bg-emerald-300" style={{ width: `${(state.playerXp / state.nextLevelXp) * 100}%` }} />
          </div>
        </div>
        {mobile && (
          <div className="hud-mobile-health hud-cut mt-1 px-2 py-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[8px] font-bold tracking-[0.16em] text-white/85">
                {state.playerTeam === 'blue' ? 'NOVA VECTOR' : 'IRON MERIDIAN'}
              </span>
              <span className="shrink-0 text-[8px] font-bold tracking-widest text-emerald-200">LV {state.playerLevel}</span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="font-mono text-lg font-bold leading-none tabular-nums" style={{ color: hpPct > 40 ? '#e8f1ff' : '#ff5c5c' }}>
                {state.hp}
              </span>
              <span className="text-sm leading-none text-white/90">♥</span>
              <div className="h-2 flex-1 skew-x-[-20deg] border border-white/20 bg-black/50">
                <div
                  className="h-full transition-all duration-150"
                  style={{ width: `${hpPct}%`, background: hpPct > 40 ? 'linear-gradient(90deg,#3ddc97,#7fe9c0)' : 'linear-gradient(90deg,#ff4d4d,#ff9a76)' }}
                />
              </div>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-[7px] font-bold tracking-widest text-emerald-200">
              <span>{state.playerXp}/{state.nextLevelXp} XP</span>
              <span className="truncate text-right text-white/45">
                {state.crouching && 'CROUCH '}
                {state.sprinting && 'SPRINT '}
                {state.aiming && 'ADS'}
              </span>
            </div>
            <div className="mt-0.5 h-[3px] bg-white/10">
              <div className="h-full bg-emerald-300" style={{ width: `${(state.playerXp / state.nextLevelXp) * 100}%` }} />
            </div>
          </div>
        )}
      </div>

      <Crosshair state={state} />

      {state.killReward && (
        <div
          key={state.killReward.id}
          className="absolute left-1/2 top-[calc(50%+52px)] flex -translate-x-1/2 items-center gap-2 border border-amber-300/30 bg-black/65 px-3 py-1.5 shadow-[0_0_24px_rgba(255,200,90,0.2)] backdrop-blur-sm"
          style={{ opacity: Math.min(1, state.killReward.remaining / 0.45) }}
        >
          <span className="font-mono text-lg font-black text-amber-300">+{state.killReward.points} CR</span>
          <span className={state.killReward.headshot ? 'text-[10px] font-bold tracking-[0.2em] text-red-300' : 'text-[10px] font-bold tracking-[0.2em] text-white/70'}>
            {state.killReward.headshot ? 'HEADSHOT' : 'ELIMINATION'}
          </span>
        </div>
      )}

      {state.purchaseNotice && (
        <div className="absolute left-1/2 top-[min(25vh,180px)] -translate-x-1/2 border border-amber-300/30 bg-black/80 px-3 py-2 text-center text-[10px] font-bold tracking-widest text-amber-100 shadow-lg">
          {state.purchaseNotice}
        </div>
      )}

      {state.inventoryOpen && <InventoryPanel state={state} onPurchase={onPurchaseWeapon} onClose={onInventoryToggle} />}

      {/* capture prompt */}
      {state.nearObjective && (
        <div className="absolute left-1/2 top-[58%] -translate-x-1/2 text-center">
          <div className="border border-white/20 bg-black/55 px-4 py-2 backdrop-blur-sm">
            <div className="text-[11px] font-semibold tracking-[0.25em] text-amber-300">
              CAPTURING {state.nearObjective}
            </div>
            <div className="mx-auto mt-1.5 h-1.5 w-56 bg-white/15">
              <div className="h-full bg-amber-300" style={{ width: `${state.captureProgress * 100}%` }} />
            </div>
          </div>
        </div>
      )}

      {/* interaction hint */}
      {state.interactHint && !mobile && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 border border-white/20 bg-black/60 px-3 py-1.5 text-[11px] tracking-[0.2em] text-emerald-300 backdrop-blur-sm">
          {state.interactHint}
        </div>
      )}

      {/* health */}
      <div
        className={`hud-cut absolute left-3 px-3 py-2 ${
          mobile
            ? 'hidden'
            : 'bottom-4 w-[290px]'
        }`}
      >
        <div className="flex items-end justify-between">
          <span className="text-[8px] font-semibold tracking-[0.2em] text-white/60 sm:text-[10px] sm:tracking-[0.3em]">
            {state.playerTeam === 'blue' ? 'NOVA VECTOR' : 'IRON MERIDIAN'}
          </span>
          <span className="flex gap-1 text-[10px] tracking-widest text-white/50">
            {state.crouching && <span className="text-sky-300">CROUCH</span>}
            {state.sprinting && <span className="text-amber-300">SPRINT</span>}
            {state.aiming && <span className="text-emerald-300">ADS</span>}
          </span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <span className="font-mono text-2xl font-bold leading-none tabular-nums sm:text-3xl" style={{ color: hpPct > 40 ? '#e8f1ff' : '#ff5c5c' }}>
            {state.hp}
          </span>
          <div className="h-2.5 flex-1 skew-x-[-20deg] border border-white/20 bg-black/50">
            <div
              className="h-full transition-all duration-150"
              style={{ width: `${hpPct}%`, background: hpPct > 40 ? 'linear-gradient(90deg,#3ddc97,#7fe9c0)' : 'linear-gradient(90deg,#ff4d4d,#ff9a76)' }}
            />
          </div>
        </div>
      </div>

      {/* weapon */}
      {!mobile && (
        <div className="hud-cut absolute bottom-4 right-4 min-w-[220px] px-3 py-2 text-right">
          <div className="text-[10px] font-semibold tracking-[0.3em] text-white/55">
            {state.grenadeSelected ? 'FRAG GRENADE' : state.weaponName}
          </div>
          <div className="mt-0.5 flex items-end justify-end gap-2">
          <span className="font-mono text-4xl font-bold leading-none tabular-nums">
            {state.grenadeSelected ? state.grenadesRemaining : state.ammo}
          </span>
          <span className="pb-1 font-mono text-lg leading-none text-white/45">
            / {state.grenadeSelected ? 3 : state.reserve}
          </span>
          </div>
          {state.reloading && (
          <div className="mt-1 ml-auto h-1 w-40 bg-white/15">
            <div className="h-full bg-amber-300" style={{ width: `${state.reloadProgress * 100}%` }} />
          </div>
          )}
          <div className="mt-2 flex justify-end gap-1">
          {Array.from({ length: state.weaponCount }).map((_, i) => (
            <div
              key={i}
              className="border px-2 py-0.5 text-[9px] tracking-widest"
              style={{
                borderColor: i === state.weaponIndex ? 'rgba(255,220,120,0.9)' : 'rgba(255,255,255,0.2)',
                color: i === state.weaponIndex ? '#ffd76a' : 'rgba(255,255,255,0.45)',
                background: i === state.weaponIndex ? 'rgba(255,215,106,0.12)' : 'rgba(0,0,0,0.4)',
              }}
            >
              {i + 1}
            </div>
          ))}
          </div>
          <div className="mt-2 flex justify-end gap-3 text-[9px] font-semibold tracking-widest">
            <span className={state.grenadeSelected || state.grenadesRemaining === 0 ? 'text-amber-200' : 'text-white/45'}>
              {state.grenadesRemaining > 0
                ? `G · FRAG ${state.grenadesRemaining}`
                : `G · BUY 3 (${state.grenadePackPrice} CR)`}
            </span>
            <span className="text-white/45">H · MEDKIT {state.medkitsRemaining}</span>
          </div>
        </div>
      )}

      {/* damage vignette */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-150"
        style={{
          opacity: Math.min(0.85, state.damage),
          background: 'radial-gradient(circle at 50% 50%, rgba(120,0,0,0) 35%, rgba(150,10,10,0.85) 100%)',
        }}
      />
      {state.damageDir !== 0 && state.damage > 0.05 && (
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2"
          style={{ transform: `translate(-50%,-50%) rotate(${(state.damageDir * 180) / Math.PI}deg)` }}
        >
          <div className="mx-auto h-6 w-24 rounded-full bg-red-500/40 blur-md" />
        </div>
      )}

      {/* low health pulse */}
      {state.alive && hpPct < 30 && (
        <div
          className="pointer-events-none absolute inset-0 animate-pulse"
          style={{ background: 'radial-gradient(circle at 50% 50%, rgba(255,0,0,0) 45%, rgba(190,20,20,0.4) 100%)' }}
        />
      )}

      {/* dead overlay */}
      {!state.alive && state.phase === 'playing' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/55 backdrop-blur-[2px]">
          <div className="text-center">
            <div className="text-[11px] tracking-[0.4em] text-red-300/80">OPERATIVE DOWN</div>
            <div className="mt-2 font-mono text-6xl font-bold tabular-nums">{Math.ceil(state.respawnIn)}</div>
            <div className="mt-2 text-[11px] tracking-[0.3em] text-white/50">REDEPLOYING…</div>
            <div className="mt-4 text-[10px] tracking-widest text-white/40">
              KILLS {state.kills} · DEATHS {state.deaths}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function Scoreboard({ state }: { state: HudState }) {
  const rows = (team: 'blue' | 'red') => state.scoreboard.filter((s) => s.team === team);
  const block = (team: 'blue' | 'red') => (
    <div className="w-full min-w-0 border border-white/15 bg-black/70 backdrop-blur-sm sm:min-w-[330px]">
      <div className="flex items-center justify-between px-3 py-2" style={{ background: TEAM_COLOR[team] + '22' }}>
        <span className="text-xs font-bold tracking-[0.3em]" style={{ color: TEAM_COLOR[team] }}>
          {team === 'blue' ? 'NOVA VECTOR' : 'IRON MERIDIAN'}
        </span>
        <span className="font-mono text-lg font-bold" style={{ color: TEAM_COLOR[team] }}>
          {team === 'blue' ? state.scoreBlue : state.scoreRed}
        </span>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_32px_32px_48px] gap-y-0.5 px-2 py-2 font-mono text-[10px] text-white/60 sm:grid-cols-[1fr_40px_40px_54px] sm:px-3 sm:text-[11px]">
        <span>OPERATIVE</span>
        <span className="text-right">K</span>
        <span className="text-right">D</span>
        <span className="text-right">SCORE</span>
      </div>
      <div className="px-3 pb-2">
        {rows(team).map((s) => (
          <div
            key={s.name + s.team}
            className="grid grid-cols-[minmax(0,1fr)_32px_32px_48px] items-center gap-y-0.5 font-mono text-[11px] sm:grid-cols-[1fr_40px_40px_54px] sm:text-[12px]"
            style={{ color: s.isPlayer ? '#ffe9a8' : s.alive ? '#dbe6f2' : 'rgba(220,230,240,0.4)' }}
          >
            <span className="truncate">
              {s.isPlayer ? '▶ ' : ''}
              {s.name}
            </span>
            <span className="text-right">{s.kills}</span>
            <span className="text-right">{s.deaths}</span>
            <span className="text-right">{s.score}</span>
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-black/40 p-3 sm:flex-row sm:gap-4 sm:p-6">
      {block('blue')}
      {block('red')}
    </div>
  );
}
