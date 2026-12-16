import { useState } from 'react';
import type { Difficulty, HudState, MatchOptions } from '../game/Game';
import { TEAM_COLOR } from './Hud';

const MAPS = [
  {
    id: 'construction',
    name: 'RIG 7 — CONSTRUCTION SITE',
    tag: 'OPEN / MULTILEVEL',
    desc: 'Unfinished concrete frames, scaffold towers and a container yard. Long sightlines, vertical flanks.',
    accent: '#7fb2ff',
    gradient: 'linear-gradient(135deg,#33506e 0%,#6c7f92 45%,#c8bfa8 100%)',
  },
  {
    id: 'warehouse',
    name: 'DEPOT 12 — WAREHOUSE',
    tag: 'CLOSE QUARTERS',
    desc: 'Enclosed storage depot with aisles, catwalks and tight choke points. Fast, brutal fights.',
    accent: '#ffb26b',
    gradient: 'linear-gradient(135deg,#2a2f36 0%,#5b544a 50%,#8c7f63 100%)',
  },
  {
    id: 'apartments',
    name: 'THE SUNKEN BLOCK',
    tag: 'ABANDONED APARTMENTS',
    desc: 'A bombed-out residential block with broken floors, exposed brick and a rubble-filled courtyard.',
    accent: '#f0a16c',
    gradient: 'linear-gradient(135deg,#342b29 0%,#795746 48%,#b58d68 100%)',
  },
  {
    id: 'hospital',
    name: 'SAINT MERCY',
    tag: 'ABANDONED HOSPITAL',
    desc: 'A derelict hospital wing of patient rooms, a damaged atrium and collapsed corridors.',
    accent: '#9ac6c1',
    gradient: 'linear-gradient(135deg,#293638 0%,#536b68 48%,#b5a894 100%)',
  },
];

const DIFFS: { id: Difficulty; name: string; desc: string }[] = [
  { id: 'recruit', name: 'RECRUIT', desc: 'AI slower to react, reduced accuracy' },
  { id: 'operator', name: 'OPERATOR', desc: 'Balanced enemy discipline' },
  { id: 'veteran', name: 'VETERAN', desc: 'Fast, precise, flanks aggressively' },
];

function Pill({ active, onClick, children, accent = '#7fb2ff' }: { active: boolean; onClick: () => void; children: React.ReactNode; accent?: string }) {
  return (
    <button
      onClick={onClick}
      className="border px-3 py-2 text-left text-[11px] font-semibold tracking-[0.15em] transition-all"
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

export function MainMenu({ onStart }: { onStart: (o: MatchOptions) => void }) {
  const [mapId, setMapId] = useState('construction');
  const [team, setTeam] = useState<'blue' | 'red'>('blue');
  const [difficulty, setDifficulty] = useState<Difficulty>('operator');
  const [teamSize, setTeamSize] = useState(5);
  const [minutes, setMinutes] = useState(6);
  const [sens, setSens] = useState(1);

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
            'radial-gradient(1200px 600px at 20% 10%, rgba(50,90,150,0.35), transparent 60%), radial-gradient(900px 500px at 90% 80%, rgba(180,90,40,0.28), transparent 60%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.6) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          maskImage: 'linear-gradient(115deg, rgba(0,0,0,0.9), transparent 70%)',
        }}
      />
      <div className="relative mx-auto flex min-h-full max-w-[1180px] flex-col gap-6 px-6 py-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="text-[11px] font-semibold tracking-[0.45em] text-amber-300/80">TACTICAL OPERATIONS · SEASON 01</div>
            <h1 className="mt-1 text-5xl font-black tracking-[0.14em] text-white drop-shadow-[0_2px_10px_rgba(80,140,255,0.35)]">
              JAY'S <span className="text-amber-300">FPS</span>
            </h1>
            <p className="mt-1 max-w-xl text-sm text-white/60">
              An original first-person tactical shooter. Two squads, two capture points and four dangerous arenas.
            </p>
          </div>
          <div className="flex gap-2 text-[10px] tracking-[0.25em] text-white/45">
            <span className="border border-white/15 px-2 py-1">NOVA VECTOR</span>
            <span className="border border-white/15 px-2 py-1">IRON MERIDIAN</span>
            <span className="border border-white/15 px-2 py-1">{MAPS.length} MAPS</span>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-5">
            <section>
              <h2 className="mb-2 text-[11px] font-bold tracking-[0.35em] text-white/50">DEPLOYMENT ZONE</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {MAPS.map((m) => {
                  const active = m.id === mapId;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setMapId(m.id)}
                      className="group overflow-hidden border text-left transition-all"
                      style={{ borderColor: active ? m.accent : 'rgba(255,255,255,0.14)' }}
                    >
                      <div className="relative h-28" style={{ background: m.gradient }}>
                        <div
                          className="absolute inset-0 opacity-60"
                          style={{
                            backgroundImage:
                              'repeating-linear-gradient(90deg, rgba(0,0,0,0.25) 0 6px, transparent 6px 18px), repeating-linear-gradient(0deg, rgba(0,0,0,0.2) 0 3px, transparent 3px 26px)',
                          }}
                        />
                        <div className="absolute bottom-2 left-3 text-[10px] font-bold tracking-[0.3em] text-white/85">{m.tag}</div>
                        {active && <div className="absolute right-2 top-2 bg-black/60 px-2 py-0.5 text-[9px] tracking-widest text-amber-300">SELECTED</div>}
                      </div>
                      <div className="bg-black/60 p-3">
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
                <div className="flex gap-2">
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
                      className="flex items-center justify-between border px-3 py-2 text-left transition-all"
                      style={{
                        borderColor: difficulty === d.id ? 'rgba(255,205,90,0.85)' : 'rgba(255,255,255,0.14)',
                        background: difficulty === d.id ? 'rgba(255,205,90,0.12)' : 'rgba(10,14,20,0.55)',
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
                <h2 className="mb-2 mt-4 text-[11px] font-bold tracking-[0.35em] text-white/50">MOUSE SENSITIVITY</h2>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0.3}
                    max={2.5}
                    step={0.05}
                    value={sens}
                    onChange={(e) => setSens(parseFloat(e.target.value))}
                    className="h-1 w-full accent-amber-300"
                  />
                  <span className="w-10 font-mono text-[11px] text-white/60">{sens.toFixed(2)}</span>
                </div>
              </div>
            </section>

            <button
              onClick={start}
              className="w-full border border-amber-300 bg-amber-300 py-4 text-lg font-black tracking-[0.4em] text-[#0b0f14] transition-all hover:bg-amber-200 hover:shadow-[0_0_30px_rgba(255,205,90,0.4)]"
            >
              DEPLOY
            </button>
            <p className="text-center text-[10px] tracking-[0.2em] text-white/35">
              CLICK TO LOCK THE MOUSE · PRESS ESC TO PAUSE · TAB FOR SCOREBOARD
            </p>
          </div>

          <aside className="space-y-4">
            <div className="border border-white/12 bg-black/50 p-4">
              <h3 className="text-[11px] font-bold tracking-[0.35em] text-white/60">CONTROLS</h3>
              <div className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[12px]">
                {[
                  ['W A S D', 'Move'],
                  ['MOUSE', 'Aim / look'],
                  ['LMB', 'Fire'],
                  ['RMB', 'Aim down sight'],
                  ['R', 'Reload'],
                  ['SPACE', 'Jump'],
                  ['C', 'Crouch'],
                  ['SHIFT', 'Sprint'],
                  ['E', 'Interact (rearm cache)'],
                  ['1 2 3 / Q', 'Switch weapon'],
                  ['TAB', 'Scoreboard'],
                  ['ESC', 'Pause'],
                ].map(([k, v]) => (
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
            <div className="border border-white/12 bg-black/40 p-4 text-[10px] leading-relaxed text-white/40">
              Jay's FPS is an original fictional game. All characters, environments, equipment names and interfaces are
              original creations built procedurally for this project — no third-party assets, maps or branding are used.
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
      <div className="w-[420px] border border-white/15 bg-[#0a0e14]/95 p-6 text-white">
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
      <div className="w-[680px] border border-white/15 bg-[#080c12]/95 p-8 text-white">
        <div className="text-[11px] font-bold tracking-[0.4em] text-white/40">OPERATION COMPLETE</div>
        <h2 className="mt-1 text-5xl font-black tracking-[0.12em]" style={{ color }}>
          {title}
        </h2>
        <div className="mt-5 flex items-stretch">
          <div className="flex-1 border border-white/10 bg-black/50 p-4 text-center">
            <div className="text-[10px] tracking-[0.3em]" style={{ color: TEAM_COLOR.blue }}>
              NOVA VECTOR
            </div>
            <div className="font-mono text-5xl font-black" style={{ color: TEAM_COLOR.blue }}>
              {state.scoreBlue}
            </div>
          </div>
          <div className="flex w-24 items-center justify-center text-[10px] tracking-[0.2em] text-white/40">FINAL</div>
          <div className="flex-1 border border-white/10 bg-black/50 p-4 text-center">
            <div className="text-[10px] tracking-[0.3em]" style={{ color: TEAM_COLOR.red }}>
              IRON MERIDIAN
            </div>
            <div className="font-mono text-5xl font-black" style={{ color: TEAM_COLOR.red }}>
              {state.scoreRed}
            </div>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-4 gap-2 text-center">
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
        <div className="mt-6 flex gap-3">
          <button
            onClick={onRematch}
            className="flex-1 border border-amber-300 bg-amber-300 py-3 text-sm font-black tracking-[0.3em] text-[#0b0f14] hover:bg-amber-200"
          >
            REMATCH
          </button>
          <button
            onClick={onQuit}
            className="flex-1 border border-white/20 py-3 text-sm font-bold tracking-[0.3em] text-white/70 hover:border-white/50"
          >
            BRIEFING ROOM
          </button>
        </div>
      </div>
    </div>
  );
}
