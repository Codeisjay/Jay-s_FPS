import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Game, TouchAction } from '../game/Game';

function ActionButton({
  game,
  action,
  label,
  detail,
  hint,
  className,
  prominent = false,
  selected = false,
  disabled = false,
}: {
  game: Game;
  action: TouchAction;
  label: string;
  detail?: string;
  hint?: string;
  className: string;
  prominent?: boolean;
  selected?: boolean;
  disabled?: boolean;
}) {
  const release = () => game.setTouchAction(action, false);
  const press = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    game.setTouchAction(action, true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={action === 'grenade' ? selected : undefined}
      disabled={disabled}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(event) => event.preventDefault()}
      className={`pointer-events-auto absolute flex touch-none select-none items-center justify-center rounded-full border font-bold tracking-widest shadow-lg backdrop-blur-sm active:scale-95 ${className} ${
        prominent
          ? 'border-red-300/80 bg-red-500/30 text-white'
          : selected
            ? 'border-amber-300/80 bg-amber-300/25 text-amber-100'
            : 'border-white/30 bg-black/55 text-white/85'
      } ${disabled ? 'opacity-40' : ''}`}
    >
      {detail || hint ? (
        <span className="flex flex-col items-center gap-1 leading-none">
          {hint && <span className="max-w-14 truncate text-[7px]">{hint}</span>}
          {detail && <span className="text-[10px] tabular-nums">{detail}</span>}
          <span>{label}</span>
        </span>
      ) : (
        label
      )}
    </button>
  );
}

export function TouchControls({
  game,
  canInteract,
  ammo,
  reserve,
  weaponName,
  grenadesRemaining,
  grenadePackPrice,
  credits,
  medkitsRemaining,
  grenadeSelected,
  scoreboardOpen,
  fullscreen,
  landscape,
  onPause,
  onScoreboard,
  onFullscreen,
}: {
  game: Game;
  canInteract: boolean;
  ammo: number;
  reserve: number;
  weaponName: string;
  grenadesRemaining: number;
  grenadePackPrice: number;
  credits: number;
  medkitsRemaining: number;
  grenadeSelected: boolean;
  scoreboardOpen: boolean;
  fullscreen: boolean;
  landscape: boolean;
  onPause: () => void;
  onScoreboard: () => void;
  onFullscreen: () => void;
}) {
  const stickRef = useRef<HTMLDivElement>(null);
  const stickPointer = useRef<number | null>(null);
  const lookPointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const [autoTarget, setAutoTarget] = useState(game.touchAutoTarget);
  const [autoFire, setAutoFire] = useState(game.touchAutoFire);

  const moveStick = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (stickPointer.current !== event.pointerId || !stickRef.current) return;
    const rect = stickRef.current.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const radius = rect.width * 0.34;
    const scale = Math.min(1, radius / Math.max(1, Math.hypot(dx, dy)));
    const next = { x: dx * scale, y: dy * scale };
    setStick(next);
    game.setTouchMove(next.x / radius, -next.y / radius);
  };

  const stopStick = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (stickPointer.current !== event.pointerId) return;
    stickPointer.current = null;
    setStick({ x: 0, y: 0 });
    game.setTouchMove(0, 0);
  };

  const startLook = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    lookPointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };

  const moveLook = (event: ReactPointerEvent<HTMLDivElement>) => {
    const previous = lookPointer.current;
    if (!previous || previous.id !== event.pointerId) return;
    event.preventDefault();
    game.touchLook(event.clientX - previous.x, event.clientY - previous.y);
    lookPointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };

  const stopLook = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (lookPointer.current?.id === event.pointerId) lookPointer.current = null;
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-30 select-none">
      <div
        aria-label="Swipe anywhere outside the controls to look around"
        onPointerDown={startLook}
        onPointerMove={moveLook}
        onPointerUp={stopLook}
        onPointerCancel={stopLook}
        onLostPointerCapture={stopLook}
        className="pointer-events-auto absolute inset-0 touch-none"
      />

      {!landscape && (
        <div className="pointer-events-none absolute left-1/2 top-[38%] -translate-x-1/2 border border-amber-300/35 bg-black/65 px-4 py-2 text-center backdrop-blur-sm">
          <div className="text-[11px] font-bold tracking-[0.25em] text-amber-200">ROTATE DEVICE</div>
          <div className="mt-1 text-[9px] tracking-widest text-white/60">LANDSCAPE FOR BEST PLAY</div>
        </div>
      )}

      <div className="pointer-events-auto absolute left-1/2 top-[calc(env(safe-area-inset-top,0px)_+_132px)] flex -translate-x-1/2 gap-1">
        <button
          type="button"
          aria-label="Toggle automatic target assist"
          aria-pressed={autoTarget}
          onClick={() => {
            const enabled = !autoTarget;
            setAutoTarget(enabled);
            game.setTouchAssist(enabled, autoFire);
          }}
          className={`h-9 touch-manipulation border px-2 text-[8px] font-bold tracking-widest ${
            autoTarget ? 'border-emerald-300/70 bg-emerald-300/20 text-emerald-100' : 'border-white/25 bg-black/60 text-white/75'
          }`}
        >
          TARGET {autoTarget ? 'ON' : 'OFF'}
        </button>
        <button
          type="button"
          aria-label="Toggle automatic fire"
          aria-pressed={autoFire}
          onClick={() => {
            const enabled = !autoFire;
            setAutoFire(enabled);
            game.setTouchAssist(autoTarget, enabled);
          }}
          className={`h-9 touch-manipulation border px-2 text-[8px] font-bold tracking-widest ${
            autoFire ? 'border-red-300/70 bg-red-300/20 text-red-100' : 'border-white/25 bg-black/60 text-white/75'
          }`}
        >
          AUTO FIRE {autoFire ? 'ON' : 'OFF'}
        </button>
      </div>

      <div className="pointer-events-auto absolute right-3 top-[calc(env(safe-area-inset-top,0px)_+_12px)] flex gap-1.5">
        <button
          type="button"
          aria-label="Toggle scoreboard"
          onClick={onScoreboard}
          className="flex h-10 min-w-10 touch-manipulation items-center justify-center border border-white/25 bg-black/60 px-2 text-[9px] font-bold tracking-widest text-white"
        >
          {scoreboardOpen ? 'CLOSE' : 'SCORE'}
        </button>
        <button
          type="button"
          aria-label="Open weapon inventory"
          onClick={() => game.toggleInventory()}
          className="flex h-10 min-w-14 touch-manipulation flex-col items-center justify-center border border-white/25 bg-black/60 px-1 text-[8px] font-bold tracking-widest text-white"
        >
          <span>ARMORY</span>
          <span className="font-mono text-[7px] text-amber-200">{credits.toLocaleString()} CR</span>
        </button>
        <button
          type="button"
          aria-label={fullscreen ? 'Fullscreen active' : 'Enter landscape fullscreen'}
          onClick={onFullscreen}
          className={`h-10 w-10 touch-manipulation border text-lg font-bold ${
            fullscreen ? 'border-amber-300/70 bg-amber-300/20 text-amber-200' : 'border-white/25 bg-black/60 text-white'
          }`}
        >
          ⛶
        </button>
        <button
          type="button"
          aria-label="Pause match"
          onClick={onPause}
          className="h-10 w-10 touch-manipulation border border-amber-300/50 bg-black/65 text-lg font-bold text-amber-200"
        >
          Ⅱ
        </button>
      </div>

      <div
        ref={stickRef}
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          stickPointer.current = event.pointerId;
          moveStick(event);
        }}
        onPointerMove={moveStick}
        onPointerUp={stopStick}
        onPointerCancel={stopStick}
        className="pointer-events-auto absolute bottom-[calc(env(safe-area-inset-bottom,0px)_+_16px)] left-4 flex h-[128px] w-[128px] touch-none items-center justify-center rounded-full border border-white/25 bg-black/35 shadow-lg backdrop-blur-sm"
        aria-label="Movement joystick"
      >
        <div className="absolute h-[72px] w-[72px] rounded-full border border-white/15" />
        <div
          className="absolute h-12 w-12 rounded-full border border-white/60 bg-white/25 shadow-md"
          style={{ transform: `translate(${stick.x}px, ${stick.y}px)` }}
        />
        <span className="absolute bottom-1 text-[8px] font-bold tracking-widest text-white/45">MOVE</span>
      </div>

      <ActionButton
        game={game}
        action="fire"
        label={grenadeSelected ? 'THROW' : 'FIRE'}
        detail={grenadeSelected ? `${grenadesRemaining} LEFT` : `${ammo}/${reserve}`}
        hint={grenadeSelected ? 'FRAG GRENADE' : weaponName}
        className="bottom-[calc(env(safe-area-inset-bottom,0px)_+_18px)] right-3 h-[84px] w-[84px] text-xs"
        prominent
      />
      <ActionButton
        game={game}
        action="aim"
        label="AIM"
        className="bottom-[calc(env(safe-area-inset-bottom,0px)_+_104px)] right-6 h-14 w-14 text-[9px]"
      />
      <ActionButton
        game={game}
        action="jump"
        label="JUMP"
        className="bottom-[calc(env(safe-area-inset-bottom,0px)_+_20px)] right-[100px] h-12 w-12 text-[8px]"
      />
      <ActionButton
        game={game}
        action="grenade"
        label={grenadesRemaining > 0 ? 'GREN' : 'BUY'}
        detail={grenadesRemaining > 0 ? `${grenadesRemaining}` : `${grenadePackPrice} CR`}
        hint={grenadesRemaining > 0 ? 'FRAG' : '3 FRAGS'}
        className="bottom-[calc(env(safe-area-inset-bottom,0px)_+_78px)] right-[100px] h-12 w-12 text-[7px]"
        selected={grenadeSelected}
      />
      <ActionButton
        game={game}
        action="medkit"
        label="MEDKIT"
        detail={`${medkitsRemaining}`}
        className="bottom-[calc(env(safe-area-inset-bottom,0px)_+_136px)] right-[100px] h-12 w-12 text-[7px]"
        disabled={medkitsRemaining <= 0}
      />
      {canInteract && (
        <ActionButton
          game={game}
          action="interact"
          label="USE"
          className="bottom-[calc(env(safe-area-inset-bottom,0px)_+_194px)] right-[100px] h-12 w-12 text-[8px]"
        />
      )}
      <ActionButton
        game={game}
        action="weapon-previous"
        label="‹"
        className="bottom-[calc(env(safe-area-inset-bottom,0px)_+_20px)] left-[calc(50%_-_48px)] h-11 w-11 text-2xl"
      />
      <ActionButton
        game={game}
        action="weapon-next"
        label="›"
        className="bottom-[calc(env(safe-area-inset-bottom,0px)_+_20px)] left-[calc(50%_+_4px)] h-11 w-11 text-2xl"
      />
    </div>
  );
}
