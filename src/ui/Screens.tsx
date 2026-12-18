import { useState } from 'react';
import type { Difficulty, HudState, MatchOptions } from '../game/Game';
import { GRENADE_PACK_PRICE, loadPlayerProgress, xpToNextLevel } from '../game/progression';
import { WEAPONS } from '../game/weapons';
import { TEAM_COLOR } from './Hud';

const MAPS = [
  {
    id: 'construction',
    name: 'RIG 7 — CONSTRUCTION SITE',
    tag: 'OPEN / MULTILEVEL',
    desc: 'Unfinished concrete frames, scaffold towers and a container yard. Long sightlines, vertical flanks.',
    accent: '#7fb2ff',
    image: '/assets/maps/construction.svg',
  },
  {
    id: 'warehouse',
    name: 'DEPOT 12 — WAREHOUSE',
    tag: 'CLOSE QUARTERS',
    desc: 'Enclosed storage depot with aisles, catwalks and tight choke points. Fast, brutal fights.',
    accent: '#ffb26b',
    image: '/assets/maps/warehouse.svg',
  },
  {
    id: 'apartments',
    name: 'THE SUNKEN BLOCK',
    tag: 'ABANDONED APARTMENTS',
    desc: 'A bombed-out residential block with broken floors, exposed brick and a rubble-filled courtyard.',
    accent: '#f0a16c',
    image: '/assets/maps/apartments.svg',
  },
  {
    id: 'hospital',
    name: 'SAINT MERCY',
    tag: 'ABANDONED HOSPITAL',
    desc: 'A derelict hospital wing of patient rooms, a damaged atrium and collapsed corridors.',
    accent: '#9ac6c1',
    image: '/assets/maps/hospital.svg',
  },
  {
    id: 'platform1',
    name: 'NEW DELHI — PLATFORM ONE',
    tag: 'RAILWAY PLATFORM',
    desc: 'An open-air historic station with an antique locomotive, red coaches, overhead wires, benches and signal towers.',
    accent: '#e9c56b',
    image: '/assets/maps/platform1.svg',
  },
  {
    id: 'graveyard',
    name: 'GRAVEYARD — TACTICAL COMBAT ARENA',
    tag: 'HILLSIDE / FLANKING ROUTES',
    desc: 'A complete scanned burial ground with stone enclosures, winding paths, and separated squad entry points.',
    accent: '#a8c58a',
    image: '/assets/maps/graveyard.svg',
  },
];

const DIFFS: { id: Difficulty; name: string; desc: string }[] = [
  { id: 'recruit', name: 'RECRUIT', desc: 'AI slower to react, reduced accuracy' },
  { id: 'operator', name: 'OPERATOR', desc: 'Balanced enemy discipline' },
  { id: 'veteran', name: 'VETERAN', desc: 'Fast, precise, flanks aggressively' },
];

function Pill({ active, onClick, children, accent = '#46ffc0' }: { active: boolean; onClick: () => void; children: React.ReactNode; accent?: string }) {
  return (
    <button
      onClick={onClick}
      className="hacker-option min-h-11 border px-3 py-2 text-left text-[11px] font-semibold tracking-[0.15em]"
      style={{
        borderColor: active ? accent : 'rgba(255,255,255,0.16)',
        color: active ? '#0b0f14' : 'rgba(230,240,255,0.8)',
        background: active ? accent : 'rgba(10,14,20,0.55)',
      }}
    >
      {children}
    </button>
  );
}

export function MainMenu({
  onStart,
  touchMode,
  weaponReady,
  weaponLoading,
  weaponProgress,
  weaponError,
  onRetryWeapon,
}: {
  onStart: (o: MatchOptions) => void;
  touchMode: boolean;
  weaponReady: boolean;
  weaponLoading: boolean;
  weaponProgress: number;
  weaponError: string | null;
  onRetryWeapon: () => void;
}) {
  const [mapId, setMapId] = useState('construction');
  const [team, setTeam] = useState<'blue' | 'red'>('blue');
  const [difficulty, setDifficulty] = useState<Difficulty>('operator');
  const [teamSize, setTeamSize] = useState(5);
  const [minutes, setMinutes] = useState(6);
  const [sens, setSens] = useState(1.95);
  const [profile] = useState(loadPlayerProgress);

  const start = () =>
    onStart({
      mapId,
      team,
      difficulty,
      teamSize,
      matchTime: minutes * 60,
      scoreLimit: 150,
      sensitivity: sens,
    });

  return (
    <div className="absolute inset-0 overflow-y-auto bg-[#070a0f] text-white">
      <div
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          background:
            'radial-gradient(1000px 600px at 15% 5%, rgba(20,150,105,0.24), transparent 65%), radial-gradient(900px 500px at 90% 80%, rgba(20,110,150,0.2), transparent 60%)',
        }}
      />
      <div
        className="hacker-grid pointer-events-none absolute inset-0 opacity-35"
        style={{
          maskImage: 'linear-gradient(115deg, rgba(0,0,0,0.9), transparent 70%)',
        }}
      />
      <div className="hacker-scanline pointer-events-none absolute left-0 right-0 top-0 opacity-70" />
      <div className="relative mx-auto flex min-h-full max-w-[1180px] flex-col gap-4 px-4 py-5 sm:gap-6 sm:px-6 sm:py-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[0.35em] text-emerald-300/80 sm:text-[11px] sm:tracking-[0.45em]">
              <span className="hacker-status h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_10px_rgba(70,255,190,0.9)]" />
              SECURE LINK · SEASON 01
            </div>
            <h1 className="hacker-title mt-1 text-4xl font-black tracking-[0.08em] text-white sm:text-5xl sm:tracking-[0.14em]">
              JAY'S <span className="text-emerald-300">FPS</span>
            </h1>
            <p className="mt-1 max-w-xl text-sm text-white/60">
              {touchMode
                ? `Touch controls · landscape fullscreen recommended · ${MAPS.length} combat zones.`
                : `An original first-person tactical shooter. Two squads, two capture points and ${MAPS.length} combat zones.`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[10px] tracking-[0.25em] text-white/45">
            <span className="border border-white/15 px-2 py-1">NOVA VECTOR</span>
            <span className="border border-white/15 px-2 py-1">IRON MERIDIAN</span>
            <span className="border border-white/15 px-2 py-1">{MAPS.length} MAPS</span>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-5">
            <section>
              <h2 className="mb-2 text-[11px] font-bold tracking-[0.35em] text-white/50">DEPLOYMENT ZONE</h2>
              <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
                {MAPS.map((m) => {
                  const active = m.id === mapId;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setMapId(m.id)}
                      className="hacker-option hacker-card group overflow-hidden border text-left"
                      style={{
                        borderColor: active ? '#46ffc0' : 'rgba(255,255,255,0.14)',
                        boxShadow: active ? '0 0 16px rgba(70,255,190,0.16)' : undefined,
                      }}
                    >
                      <div className="relative h-24 overflow-hidden bg-[#101820] sm:h-28">
                        <img
                          src={m.image}
                          alt=""
                          aria-hidden="true"
                          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/5" />
                        <div className="absolute bottom-2 left-3 text-[10px] font-bold tracking-[0.3em] text-white/90">{m.tag}</div>
                        {active && <div className="absolute right-2 top-2 bg-black/65 px-2 py-0.5 text-[9px] tracking-widest text-emerald-300">SELECTED</div>}
                      </div>
                      <div className="bg-black/60 p-2.5 sm:p-3">
                        <div className="text-[12px] font-bold tracking-widest" style={{ color: m.accent }}>
                          {m.name}
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-white/55">{m.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="grid gap-5 sm:grid-cols-2">
              <div>
                <h2 className="mb-2 text-[11px] font-bold tracking-[0.35em] text-white/50">SQUAD</h2>
                <div className="flex flex-wrap gap-2">
                  <Pill active={team === 'blue'} accent={TEAM_COLOR.blue} onClick={() => setTeam('blue')}>
                    NOVA VECTOR
                  </Pill>
                  <Pill active={team === 'red'} accent={TEAM_COLOR.red} onClick={() => setTeam('red')}>
                    IRON MERIDIAN
                  </Pill>
                </div>
                <h2 className="mb-2 mt-4 text-[11px] font-bold tracking-[0.35em] text-white/50">THREAT LEVEL</h2>
                <div className="grid gap-2">
                  {DIFFS.map((d) => (
                    <button
                      key={d.id}
                      onClick={() => setDifficulty(d.id)}
                      className="hacker-option flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 border px-3 py-2 text-left"
                      style={{
                        borderColor: difficulty === d.id ? 'rgba(70,255,190,0.85)' : 'rgba(255,255,255,0.14)',
                        background: difficulty === d.id ? 'rgba(70,255,190,0.1)' : 'rgba(10,14,20,0.55)',
                      }}
                    >
                      <span className="text-[11px] font-bold tracking-[0.2em] text-white/85">{d.name}</span>
                      <span className="text-[10px] text-white/45">{d.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="mb-2 text-[11px] font-bold tracking-[0.35em] text-white/50">SQUAD SIZE</h2>
                <div className="flex gap-2">
                  {[4, 5, 6].map((n) => (
                    <Pill key={n} active={teamSize === n} onClick={() => setTeamSize(n)}>
                      {n}v{n}
                    </Pill>
                  ))}
                </div>
                <h2 className="mb-2 mt-4 text-[11px] font-bold tracking-[0.35em] text-white/50">MATCH LENGTH</h2>
                <div className="flex gap-2">
                  {[4, 6, 10].map((n) => (
                    <Pill key={n} active={minutes === n} onClick={() => setMinutes(n)}>
                      {n} MIN
                    </Pill>
                  ))}
                </div>
                <h2 className="mb-2 mt-4 text-[11px] font-bold tracking-[0.35em] text-white/50">{touchMode ? 'LOOK SENSITIVITY' : 'MOUSE SENSITIVITY'}</h2>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0.3}
                    max={2.5}
                    step={0.05}
                    value={sens}
                    onChange={(e) => setSens(parseFloat(e.target.value))}
                    className="h-1 w-full accent-emerald-300"
                  />
                  <span className="w-10 font-mono text-[11px] text-white/60">{sens.toFixed(2)}</span>
                </div>
              </div>
            </section>

            <button
              onClick={start}
              disabled={!weaponReady}
              className="hacker-deploy min-h-14 w-full border border-emerald-300 bg-emerald-300 py-4 text-lg font-black tracking-[0.4em] text-[#06120e] transition-all hover:bg-emerald-200 hover:shadow-[0_0_30px_rgba(70,255,190,0.4)] disabled:cursor-not-allowed disabled:border-white/20 disabled:bg-white/10 disabled:text-white/40"
            >
              {!weaponReady ? (weaponLoading ? `LOADING WEAPON · ${weaponProgress}%` : 'WEAPON UNAVAILABLE') : 'DEPLOY'}
            </button>
            {(weaponLoading || weaponError) && (
              <div className="border border-white/15 bg-black/35 px-3 py-2 text-center">
                {weaponError ? (
                  <>
                    <div className="text-[10px] font-bold tracking-[0.18em] text-red-300">M16A2 LOAD FAILED</div>
                    <p className="mt-1 text-[10px] text-white/60">{weaponError}</p>
                    <button onClick={onRetryWeapon} className="mt-2 border border-white/25 px-3 py-1.5 text-[10px] tracking-widest">RETRY WEAPON</button>
                  </>
                ) : (
                  <>
                    <div className="text-[10px] font-bold tracking-[0.24em] text-amber-300/90">LOADING WEAPON…</div>
                    <div className="mt-2 h-1 overflow-hidden bg-white/10"><div className="h-full bg-amber-300 transition-[width] duration-150" style={{ width: `${weaponProgress}%` }} /></div>
                    <div className="mt-1 text-[9px] tracking-widest text-white/45">{weaponProgress}%</div>
                  </>
                )}
              </div>
            )}
            <p className="text-center text-[10px] tracking-[0.2em] text-white/35">
              {touchMode ? 'ROTATE TO LANDSCAPE · DEPLOY FOR FULLSCREEN · LEFT STICK MOVE' : 'CLICK TO LOCK THE MOUSE · PRESS ESC TO PAUSE · TAB FOR SCOREBOARD'}
            </p>
          </div>

          <aside className="space-y-4">
            <div className="border border-white/12 bg-black/50 p-4">
              <h3 className="text-[11px] font-bold tracking-[0.35em] text-white/60">CONTROLS</h3>
              <div className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[12px]">
                {(touchMode
                  ? [
                      ['LEFT STICK', 'Move / sprint'],
                      ['DRAG RIGHT', 'Aim / look'],
                      ['FIRE', 'Shoot or throw selected grenade'],
                      ['AIM', 'Aim down sights'],
                      ['JUMP', 'Jump'],
                      ['GREN', `Buy 3 for ${GRENADE_PACK_PRICE} Credits when empty`],
                      ['ARMORY', 'Buy / equip weapons'],
                      ['MEDKIT', 'Restore health once per match'],
                      ['AUTO', 'Reloads when magazine is empty'],
                      ['‹ / ›', 'Switch weapon'],
                      ['⛶ FULLSCREEN', 'Landscape mode'],
                    ]
                  : [
                  ['W A S D', 'Move'],
                  ['MOUSE', 'Aim / look'],
                  ['LMB', 'Fire / throw selected grenade'],
                  ['RMB', 'Aim down sight'],
                  ['SPACE', 'Jump'],
                  ['C', 'Crouch'],
                  ['SHIFT', 'Sprint'],
                  ['E', 'Interact (rearm cache)'],
                  ['1-9 / Q', 'Switch weapon'],
                  ['G', `Buy 3 for ${GRENADE_PACK_PRICE} Credits when empty · select / throw`],
                  ['B', 'Open weapon inventory'],
                  ['H', 'Use one medkit'],
                  ['AUTO', 'Reloads when magazine is empty'],
                  ['TAB', 'Scoreboard'],
                  ['ESC', 'Pause'],
                ]).map(([k, v]) => (
                  <div key={k} className="contents">
                    <span className="font-mono text-[11px] font-bold text-amber-300/90">{k}</span>
                    <span className="text-white/65">{v}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="border border-white/12 bg-black/50 p-4">
              <h3 className="text-[11px] font-bold tracking-[0.35em] text-white/60">MISSION BRIEF</h3>
              <ul className="mt-3 space-y-2 text-[12px] leading-snug text-white/65">
                <li>
                  <span className="text-amber-300">◆</span> Hold both capture points <b>ALPHA</b> and <b>BRAVO</b> to drain score into your team total.
                </li>
                <li>
                  <span className="text-amber-300">◆</span> First squad to <b>150</b> points — or the leader when the clock hits zero — wins.
                </li>
                <li>
                  <span className="text-amber-300">◆</span> Headshots deal bonus damage. Crouch and aim to tighten your spread.
                </li>
                <li>
                  <span className="text-amber-300">◆</span> Rearm at your squad&apos;s supply cache with <b>E</b> to restore ammo and armour.
                </li>
              </ul>
            </div>
            <div className="border border-emerald-300/20 bg-black/50 p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-bold tracking-[0.35em] text-white/60">OPERATOR PROGRESSION</h3>
                <span className="font-mono text-lg font-bold text-emerald-300">LEVEL {profile.level}</span>
              </div>
              <div className="mt-2 flex justify-between text-[10px] tracking-widest text-white/50">
                <span>EXPERIENCE</span>
                <span>{profile.xp} / {xpToNextLevel(profile.level)} XP</span>
              </div>
              <div className="mt-2 flex justify-between text-[10px] tracking-widest text-white/50">
                <span>ACCOUNT CREDITS</span>
                <span className="font-mono text-amber-200">{profile.credits.toLocaleString()} CR</span>
              </div>
              <div className="mt-1 h-1.5 bg-white/10">
                <div className="h-full bg-emerald-300" style={{ width: `${(profile.xp / xpToNextLevel(profile.level)) * 100}%` }} />
              </div>
              <p className="mt-2 text-[10px] text-white/45">
                Earn XP and Credits from eliminations and captures. Spend Credits on weapons and grenade packs; account progress saves in this browser.
              </p>
              <div className="mt-3 space-y-1.5">
                {[...WEAPONS].sort((a, b) => a.unlockLevel - b.unlockLevel).map((weapon) => {
                  const unlocked = weapon.unlockLevel <= profile.level;
                  const owned = weapon.purchasePrice === undefined || profile.ownedWeapons.includes(weapon.id);
                  return (
                    <div key={weapon.id} className="flex justify-between gap-2 text-[10px] tracking-widest">
                      <span className={unlocked ? 'text-white/75' : 'text-white/35'}>{weapon.name}</span>
                      <span className={unlocked && owned ? 'text-emerald-300' : 'text-amber-300/70'}>
                        {!unlocked ? `LEVEL ${weapon.unlockLevel}` : owned ? 'OWNED' : `${weapon.purchasePrice} CR`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="border border-white/12 bg-black/40 p-4 text-[10px] leading-relaxed text-white/40">
              <p>Jay's FPS is an original fictional game with procedural environments and curated third-party assets.</p>
              <p className="mt-2">
                Railway model:{' '}
                <a
                  className="text-white/65 underline underline-offset-2"
                  href="https://sketchfab.com/3d-models/station-antiques-locomotive-cars-blocking-xyz-c1196cb3f1074266b0dd739ea9b5b916"
                  target="_blank"
                  rel="noreferrer"
                >
                  Station Antiques locomotive Cars | Blocking XYZ
                </a>{' '}
                by{' '}
                <a className="text-white/65 underline underline-offset-2" href="https://sketchfab.com/milapixia" target="_blank" rel="noreferrer">
                  milapixia
                </a>
                , licensed under{' '}
                <a className="text-white/65 underline underline-offset-2" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
                  CC BY 4.0
                </a>
                .
                {' '}Modified for the game: scaled, recolored, and the road base omitted.
              </p>
              <p className="mt-2">
                Graveyard environment:{' '}
                <a
                  className="text-white/65 underline underline-offset-2"
                  href="https://sketchfab.com/3d-models/cragg-graveyard-ballyard-tn031-010003-a606871372c149269be896012d9c5a00"
                  target="_blank"
                  rel="noreferrer"
                >
                  Cragg Graveyard Ballyard TN031-010003-
                </a>{' '}
                by{' '}
                <a className="text-white/65 underline underline-offset-2" href="https://sketchfab.com/caimin" target="_blank" rel="noreferrer">
                  Archaeological Survey of Ireland
                </a>
                , licensed under{' '}
                <a className="text-white/65 underline underline-offset-2" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
                  CC BY 4.0
                </a>
                . Geometry compressed; source textures retained.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

export function PauseMenu({ onResume, onRestart, onQuit }: { onResume: () => void; onRestart: () => void; onQuit: () => void }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="w-[calc(100vw_-_2rem)] max-w-[420px] border border-white/15 bg-[#0a0e14]/95 p-4 text-white sm:p-6">
        <div className="text-[11px] font-bold tracking-[0.4em] text-amber-300/80">OPERATION SUSPENDED</div>
        <h2 className="mt-1 text-3xl font-black tracking-[0.15em]">PAUSED</h2>
        <div className="mt-6 space-y-2">
          <button
            onClick={onResume}
            className="w-full border border-amber-300 bg-amber-300 py-3 text-sm font-black tracking-[0.3em] text-[#0b0f14] hover:bg-amber-200"
          >
            RESUME
          </button>
          <button
            onClick={onRestart}
            className="w-full border border-white/20 py-3 text-sm font-bold tracking-[0.3em] text-white/80 hover:border-white/50"
          >
            RESTART MATCH
          </button>
          <button
            onClick={onQuit}
            className="w-full border border-white/20 py-3 text-sm font-bold tracking-[0.3em] text-white/60 hover:border-red-400/60 hover:text-red-300"
          >
            ABANDON MISSION
          </button>
        </div>
        <p className="mt-4 text-[10px] leading-relaxed tracking-widest text-white/35">
          TIP · CROUCHING AND AIMING TIGHTEN WEAPON SPREAD. HOLD BOTH POINTS TO WIN.
        </p>
      </div>
    </div>
  );
}

export function EndScreen({ state, onRematch, onQuit }: { state: HudState; onRematch: () => void; onQuit: () => void }) {
  const won = state.winner === state.playerTeam;
  const draw = state.winner === 'draw';
  const title = draw ? 'STALEMATE' : won ? 'MISSION SUCCESS' : 'MISSION FAILED';
  const color = draw ? '#cbd5e1' : won ? '#4ade80' : '#ff5c5c';
  const mine = state.scoreboard.filter((s) => s.team === state.playerTeam);
  const best = mine.reduce((a, b) => (b.score > a.score ? b : a), mine[0]);
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/80 backdrop-blur-md">
      <div className="max-h-[calc(100dvh_-_2rem)] w-[calc(100vw_-_2rem)] max-w-[680px] overflow-y-auto border border-white/15 bg-[#080c12]/95 p-4 text-white sm:p-8">
        <div className="text-[11px] font-bold tracking-[0.4em] text-white/40">OPERATION COMPLETE</div>
        <h2 className="mt-1 text-3xl font-black tracking-[0.08em] sm:text-5xl sm:tracking-[0.12em]" style={{ color }}>
          {title}
        </h2>
        <div className="mt-5 flex items-stretch">
          <div className="min-w-0 flex-1 border border-white/10 bg-black/50 p-2 text-center sm:p-4">
            <div className="text-[10px] tracking-[0.3em]" style={{ color: TEAM_COLOR.blue }}>
              NOVA VECTOR
            </div>
            <div className="font-mono text-4xl font-black sm:text-5xl" style={{ color: TEAM_COLOR.blue }}>
              {state.scoreBlue}
            </div>
          </div>
          <div className="flex w-12 items-center justify-center text-[9px] tracking-[0.1em] text-white/40 sm:w-24 sm:text-[10px] sm:tracking-[0.2em]">FINAL</div>
          <div className="min-w-0 flex-1 border border-white/10 bg-black/50 p-2 text-center sm:p-4">
            <div className="text-[10px] tracking-[0.3em]" style={{ color: TEAM_COLOR.red }}>
              IRON MERIDIAN
            </div>
            <div className="font-mono text-4xl font-black sm:text-5xl" style={{ color: TEAM_COLOR.red }}>
              {state.scoreRed}
            </div>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
          {[
            ['KILLS', state.kills],
            ['DEATHS', state.deaths],
            ['SCORE', best?.score ?? 0],
            ['ACC. SQUAD', mine.reduce((s, x) => s + x.kills, 0)],
          ].map(([k, v]) => (
            <div key={k as string} className="border border-white/10 bg-black/40 py-3">
              <div className="font-mono text-2xl font-bold">{v as number}</div>
              <div className="text-[9px] tracking-[0.25em] text-white/45">{k as string}</div>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            onClick={onRematch}
            className="min-h-12 flex-1 border border-amber-300 bg-amber-300 py-3 text-sm font-black tracking-[0.3em] text-[#0b0f14] hover:bg-amber-200"
          >
            REMATCH
          </button>
          <button
            onClick={onQuit}
            className="min-h-12 flex-1 border border-white/20 py-3 text-sm font-bold tracking-[0.3em] text-white/70 hover:border-white/50"
          >
            BRIEFING ROOM
          </button>
        </div>
      </div>
    </div>
  );
}
