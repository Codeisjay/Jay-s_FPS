import { useEffect, useRef, useState } from 'react';
import { Game, type HudState, type MatchOptions } from './game/Game';
import { Hud, Scoreboard, type MinimapData } from './ui/Hud';
import { EndScreen, MainMenu, PauseMenu } from './ui/Screens';
import { audio } from './game/audio';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const optsRef = useRef<MatchOptions | null>(null);
  const [screen, setScreen] = useState<'menu' | 'game'>('menu');
  const [instance, setInstance] = useState(0);
  const [hud, setHud] = useState<HudState | null>(null);
  const [mapData, setMapData] = useState<MinimapData | null>(null);
  const [board, setBoard] = useState(false);
  const [locked, setLocked] = useState(false);

  const startGame = (opts: MatchOptions) => {
    audio.resume();
    optsRef.current = opts;
    setHud(null);
    setMapData(null);
    setInstance((i) => i + 1);
    setScreen('game');
  };

  const quit = () => {
    gameRef.current?.dispose();
    gameRef.current = null;
    setScreen('menu');
    setHud(null);
    if (document.pointerLockElement) document.exitPointerLock();
  };

  // create / destroy the engine
  useEffect(() => {
    if (screen !== 'game') return;
    const canvas = canvasRef.current;
    const opts = optsRef.current;
    if (!canvas || !opts) return;
    document.body.style.overflow = 'hidden';
    let game: Game;
    try {
      game = new Game(canvas, opts, setHud, (data) => setMapData(data as MinimapData));
    } catch (err) {
      console.error(err);
      setFatal(err instanceof Error ? err.message : 'WebGL could not be initialised in this browser.');
      document.body.style.overflow = '';
      return;
    }
    gameRef.current = game;
    const lockTimer = window.setTimeout(() => game.requestLock(), 60);
    return () => {
      window.clearTimeout(lockTimer);
      game.dispose();
      gameRef.current = null;
      document.body.style.overflow = '';
    };
  }, [screen, instance]);

  // pointer lock tracking + scoreboard key
  useEffect(() => {
    const onLock = () => setLocked(!!document.pointerLockElement);
    document.addEventListener('pointerlockchange', onLock);
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setBoard(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Tab') setBoard(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      document.removeEventListener('pointerlockchange', onLock);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const resume = () => gameRef.current?.setPhase('playing');
  const restart = () => gameRef.current?.restart();

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#070a0f] text-white">
      {screen === 'game' && (
        <>
          <canvas
            ref={canvasRef}
            className="absolute inset-0 block h-full w-full"
            style={{ cursor: locked ? 'none' : 'default' }}
            onClick={() => {
              if (gameRef.current?.phase === 'playing') gameRef.current.requestLock();
            }}
          />
          {hud && mapData && hud.phase === 'playing' && <Hud state={hud} mapData={mapData} />}
          {hud && mapData && hud.phase === 'playing' && board && <Scoreboard state={hud} />}
          {hud && mapData && hud.phase === 'paused' && (
            <>
              <Hud state={hud} mapData={mapData} />
              <PauseMenu onResume={resume} onRestart={restart} onQuit={quit} />
            </>
          )}
          {hud && mapData && hud.phase === 'ended' && <EndScreen state={hud} onRematch={restart} onQuit={quit} />}
          {screen === 'game' && (!hud || !mapData) && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#070a0f]">
              <div className="text-center">
                <div className="text-[11px] font-bold tracking-[0.4em] text-amber-300/80">BUILDING THEATRE</div>
                <div className="mt-3 text-3xl font-black tracking-[0.2em] text-white/80">LOADING…</div>
                <div className="mx-auto mt-4 h-1 w-56 overflow-hidden bg-white/10">
                  <div className="h-full w-1/3 animate-[loading_1.1s_ease-in-out_infinite] bg-amber-300" />
                </div>
              </div>
            </div>
          )}
          {hud && hud.phase === 'playing' && !locked && (
            <div
              className="absolute inset-0 flex cursor-pointer items-center justify-center bg-black/45"
              onClick={() => gameRef.current?.requestLock()}
            >
              <div className="border border-white/20 bg-black/70 px-8 py-5 text-center">
                <div className="text-lg font-black tracking-[0.3em]">CLICK TO ENGAGE</div>
                <div className="mt-1 text-[11px] tracking-[0.25em] text-white/50">MOUSE LOOK WILL BE CAPTURED</div>
              </div>
            </div>
          )}
        </>
      )}
      {screen === 'menu' && <MainMenu onStart={startGame} />}
    </div>
  );
}
