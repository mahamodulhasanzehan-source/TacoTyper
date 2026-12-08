import React, { useCallback, useEffect, useRef, useState } from 'react';
import { incrementGamePlays, saveLeaderboardScore } from '../../../services/firebase';
import type { User } from '../../../services/firebase';
import { isMobileDevice } from '../../../utils/device';
import { GameLeaderboardSidebar, MobileLeaderboardButton } from '../../shared/GameLeaderboardSidebar';
import { flappyAudio } from './audio';
import {
  createFlappyWorld,
  resizeFlappyWorld,
  stepFlappyWorld,
  triggerFlap,
} from './engine';
import { renderFlappyWorld } from './renderer';
import {
  BirdColor,
  FlappyPhase,
  FlappyWorld,
  getMedalForScore,
  MedalKind,
  SkyTheme,
  WORLD_H,
} from './types';

interface FlappyBirdGameProps {
  onBackToHub: () => void;
  user?: User | null;
  username?: string | null;
}

const BEST_SCORE_KEY = 'flappy_bird_best_score';

const MEDAL_STYLES: Record<
  Exclude<MedalKind, 'none'>,
  { label: string; bg: string; border: string; text: string }
> = {
  bronze: {
    label: 'BRONZE',
    bg: 'from-amber-600 via-amber-500 to-amber-800',
    border: 'border-amber-900',
    text: 'text-amber-950',
  },
  silver: {
    label: 'SILVER',
    bg: 'from-slate-100 via-slate-300 to-slate-500',
    border: 'border-slate-700',
    text: 'text-slate-900',
  },
  gold: {
    label: 'GOLD',
    bg: 'from-yellow-200 via-yellow-400 to-amber-500',
    border: 'border-amber-700',
    text: 'text-amber-950',
  },
  platinum: {
    label: 'PLATINUM',
    bg: 'from-cyan-100 via-sky-200 to-indigo-300',
    border: 'border-indigo-700',
    text: 'text-indigo-950',
  },
};

export default function FlappyBirdGame({ onBackToHub, user, username }: FlappyBirdGameProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<FlappyWorld>(createFlappyWorld(420, 'TITLE_MENU'));
  const scaleRef = useRef<{ dpr: number; scale: number }>({ dpr: 1, scale: 1 });
  const scoreSubmittedRef = useRef(false);
  const gameOverAtRef = useRef(0);

  const [phase, setPhase] = useState<FlappyPhase>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [isNewBest, setIsNewBest] = useState(false);
  const [bestScore, setBestScore] = useState(() =>
    parseInt(localStorage.getItem(BEST_SCORE_KEY) || '0', 10)
  );
  const [selectedBird, setSelectedBird] = useState<'auto' | BirdColor>('auto');
  const [selectedSky, setSelectedSky] = useState<'auto' | SkyTheme>('auto');
  const [muted, setMuted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [showMobileLeaderboard, setShowMobileLeaderboard] = useState(false);

  useEffect(() => {
    incrementGamePlays('flappy_bird');
  }, []);

  useEffect(() => {
    const updateDevice = () => setIsMobile(isMobileDevice());
    updateDevice();
    window.addEventListener('resize', updateDevice);
    return () => window.removeEventListener('resize', updateDevice);
  }, []);

  // Responsive canvas sizing across phone portrait & wide desktop aspect ratios
  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    const syncCanvasSize = () => {
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const scale = rect.height / WORLD_H;
      const worldW = Math.max(240, rect.width / scale);

      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      scaleRef.current = { dpr, scale };
      resizeFlappyWorld(worldRef.current, worldW);
    };

    syncCanvasSize();
    const ro = new ResizeObserver(syncCanvasSize);
    ro.observe(stage);
    window.addEventListener('resize', syncCanvasSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', syncCanvasSize);
    };
  }, []);

  const handleGameOver = useCallback(
    (finalScore: number) => {
      gameOverAtRef.current = performance.now();
      if (scoreSubmittedRef.current) return;
      scoreSubmittedRef.current = true;

      setBestScore((prev) => {
        if (finalScore > prev) {
          localStorage.setItem(BEST_SCORE_KEY, String(finalScore));
          setIsNewBest(true);
          return finalScore;
        }
        setIsNewBest(false);
        return prev;
      });

      if (finalScore > 0 && user) {
        const medal = getMedalForScore(finalScore);
        const title =
          medal === 'platinum'
            ? 'Platinum Flyer'
            : medal === 'gold'
              ? 'Gold Wing'
              : medal === 'silver'
                ? 'Silver Wing'
                : medal === 'bronze'
                  ? 'Bronze Wing'
                  : 'Pipe Dodger';

        saveLeaderboardScore(
          user,
          username || user.displayName || 'Flappy Ace',
          finalScore,
          title,
          {
            mistakes: 0,
            timeTaken: 0,
            ingredientsMissed: 0,
            rottenWordsTyped: 0,
            totalScore: finalScore,
            levelReached: Math.max(1, Math.floor(finalScore / 10) + 1),
          },
          'flappy_bird'
        );
      }
    },
    [user, username]
  );

  const startGetReady = useCallback(() => {
    scoreSubmittedRef.current = false;
    setIsNewBest(false);
    setScore(0);
    const birdChoice = selectedBird === 'auto' ? undefined : selectedBird;
    const skyChoice = selectedSky === 'auto' ? undefined : selectedSky;
    worldRef.current = createFlappyWorld(
      worldRef.current.worldW,
      'GET_READY',
      birdChoice,
      skyChoice
    );
    setPhase('GET_READY');
    flappyAudio.playSwoosh();
  }, [selectedBird, selectedSky]);

  const togglePause = useCallback(() => {
    const w = worldRef.current;
    if (w.phase === 'PLAYING') {
      w.phase = 'PAUSED';
      setPhase('PAUSED');
    } else if (w.phase === 'PAUSED') {
      w.phase = 'PLAYING';
      setPhase('PLAYING');
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      flappyAudio.setMuted(next);
      return next;
    });
  }, []);

  const performFlap = useCallback(() => {
    const w = worldRef.current;
    if (w.phase === 'GET_READY' || w.phase === 'PLAYING') {
      triggerFlap(w, {
        onScoreChange: (s) => setScore(s),
        onPhaseChange: (p) => setPhase(p),
        onGameOver: handleGameOver,
      });
    }
  }, [handleGameOver]);

  // Main animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.04);
      lastTime = now;

      stepFlappyWorld(worldRef.current, dt, {
        onScoreChange: (s) => setScore(s),
        onPhaseChange: (p) => setPhase(p),
        onGameOver: handleGameOver,
      });

      const { dpr, scale } = scaleRef.current;
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      renderFlappyWorld(ctx, worldRef.current);

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [handleGameOver]);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const code = e.code;

      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        e.preventDefault();
        const curr = worldRef.current.phase;
        if (curr === 'TITLE_MENU') {
          startGetReady();
        } else if (curr === 'GET_READY' || curr === 'PLAYING') {
          performFlap();
        } else if (curr === 'GAME_OVER') {
          if (performance.now() - gameOverAtRef.current > 420) {
            startGetReady();
          }
        }
      } else if (code === 'Enter') {
        const curr = worldRef.current.phase;
        if (curr === 'TITLE_MENU' || curr === 'GAME_OVER') {
          e.preventDefault();
          startGetReady();
        }
      } else if (code === 'Escape' || code === 'KeyP') {
        const curr = worldRef.current.phase;
        if (curr === 'PLAYING' || curr === 'PAUSED') {
          e.preventDefault();
          togglePause();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [performFlap, startGetReady, togglePause]);

  // Live preview of selected bird/sky while on title screen
  useEffect(() => {
    if (worldRef.current.phase !== 'TITLE_MENU') return;
    if (selectedBird !== 'auto') worldRef.current.birdColor = selectedBird;
    if (selectedSky !== 'auto') worldRef.current.skyTheme = selectedSky;
  }, [selectedBird, selectedSky]);

  const medal = getMedalForScore(score);

  return (
    <div className="w-full h-screen flex flex-col bg-[#0c1218] text-white select-none overflow-hidden font-sans">
      <header className="flex items-center justify-between px-2 sm:px-4 py-1.5 sm:py-2 bg-neutral-900/95 border-b border-neutral-800 z-20 shrink-0 w-full gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink">
          <button
            onClick={onBackToHub}
            className="px-2 sm:px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-xs font-bold rounded-lg border border-neutral-700 text-neutral-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ← <span className="hidden sm:inline">Hub</span>
          </button>
          <h1
            className="text-xs sm:text-sm font-black tracking-wide text-amber-300 truncate"
            style={{ fontFamily: '"Press Start 2P", monospace' }}
          >
            FLAPPY BIRD
          </h1>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="text-right">
            <span className="text-[8px] sm:text-[10px] text-neutral-400 uppercase font-semibold block leading-none">
              SCORE
            </span>
            <span className="text-sm sm:text-lg font-black text-emerald-400 font-mono tabular-nums leading-tight">
              {score}
            </span>
          </div>
          <div className="text-right border-l border-neutral-800 pl-2 sm:pl-3">
            <span className="text-[8px] sm:text-[10px] text-neutral-400 uppercase font-semibold block leading-none">
              BEST
            </span>
            <span className="text-sm sm:text-lg font-black text-amber-400 font-mono tabular-nums leading-tight">
              {Math.max(bestScore, score)}
            </span>
          </div>

          <button
            onClick={toggleMute}
            className="w-7 h-7 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 text-xs flex items-center justify-center cursor-pointer"
            title={muted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {muted ? '🔇' : '🔊'}
          </button>

          {(phase === 'PLAYING' || phase === 'PAUSED') && (
            <button
              onClick={togglePause}
              className="w-7 h-7 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 text-xs font-bold flex items-center justify-center cursor-pointer"
              title={phase === 'PAUSED' ? 'Resume' : 'Pause'}
            >
              {phase === 'PAUSED' ? '▶' : '⏸'}
            </button>
          )}

          {isMobile && (
            <MobileLeaderboardButton
              hidden={phase !== 'TITLE_MENU' && phase !== 'GAME_OVER'}
              onClick={() => setShowMobileLeaderboard(true)}
            />
          )}
        </div>
      </header>

      <div className="flex-1 w-full relative overflow-hidden flex flex-row min-h-0">
        {/* Responsive Full-Stage Canvas (Adapts to Phone Portrait & Desktop Wide Aspect Ratios) */}
        <div ref={stageRef} className="flex-1 h-full min-w-0 min-h-0 relative overflow-hidden">
          <canvas
            ref={canvasRef}
            onPointerDown={() => {
              if (phase === 'GET_READY' || phase === 'PLAYING') {
                performFlap();
              }
            }}
            className="w-full h-full block touch-none cursor-pointer"
          />

          {/* Title Menu Overlay */}
          {phase === 'TITLE_MENU' && (
            <div className="absolute inset-0 flex flex-col items-center justify-between py-8 px-4 z-20 pointer-events-none">
              <div className="text-center mt-2">
                <h2
                  className="text-2xl sm:text-4xl font-black text-white drop-shadow-[0_4px_0_#2c1e16]"
                  style={{
                    fontFamily: '"Press Start 2P", monospace',
                    WebkitTextStroke: '2px #2c1e16',
                  }}
                >
                  FLAPPY BIRD
                </h2>
              </div>

              <div className="pointer-events-auto w-full max-w-[300px] bg-[#ded895]/95 border-[3px] border-[#2c1e16] rounded-xl p-4 shadow-[0_6px_0_#2c1e16] text-[#2c1e16] space-y-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>Bird</span>
                  <div className="flex gap-1">
                    {(['auto', 'yellow', 'blue', 'red'] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setSelectedBird(c)}
                        className={`px-2 py-1 rounded border text-[10px] font-black uppercase cursor-pointer ${
                          selectedBird === c
                            ? 'bg-[#2c1e16] text-amber-300 border-[#2c1e16]'
                            : 'bg-[#f4f0c2] text-[#2c1e16] border-[#a89f5d] hover:bg-white'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs font-bold">
                  <span>Sky</span>
                  <div className="flex gap-1">
                    {(['auto', 'day', 'night'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSelectedSky(s)}
                        className={`px-2 py-1 rounded border text-[10px] font-black uppercase cursor-pointer ${
                          selectedSky === s
                            ? 'bg-[#2c1e16] text-amber-300 border-[#2c1e16]'
                            : 'bg-[#f4f0c2] text-[#2c1e16] border-[#a89f5d] hover:bg-white'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  onClick={startGetReady}
                  className="w-full py-2.5 rounded-lg bg-[#f97316] hover:bg-[#fb923c] active:translate-y-0.5 text-white font-black text-sm border-2 border-[#2c1e16] shadow-[0_3px_0_#2c1e16] cursor-pointer transition-all"
                  style={{ fontFamily: '"Press Start 2P", monospace' }}
                >
                  START
                </button>
              </div>

              <div className="text-xs font-black text-white drop-shadow-[0_2px_0_#2c1e16]">
                Tap / Click / Space to Flap
              </div>
            </div>
          )}

          {/* Classic Get Ready Prompt */}
          {phase === 'GET_READY' && (
            <div className="absolute inset-0 flex flex-col items-center justify-between py-10 px-4 z-10 pointer-events-none">
              <div
                className="text-xl sm:text-3xl font-black text-[#73bf2e] drop-shadow-[0_3px_0_#2c1e16]"
                style={{
                  fontFamily: '"Press Start 2P", monospace',
                  WebkitTextStroke: '1.5px #2c1e16',
                }}
              >
                GET READY!
              </div>

              <div className="mb-12 bg-[#ded895]/90 border-2 border-[#2c1e16] rounded-xl px-4 py-2.5 text-center shadow-[0_4px_0_#2c1e16]">
                <div
                  className="text-[11px] sm:text-xs font-black text-[#2c1e16]"
                  style={{ fontFamily: '"Press Start 2P", monospace' }}
                >
                  TAP OR PRESS SPACE
                </div>
              </div>
            </div>
          )}

          {/* Pause Overlay */}
          {phase === 'PAUSED' && (
            <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 z-20">
              <div className="w-full max-w-[270px] bg-[#ded895] border-[3px] border-[#2c1e16] rounded-xl p-5 shadow-[0_6px_0_#2c1e16] text-center text-[#2c1e16] space-y-3">
                <h2
                  className="text-lg font-black"
                  style={{ fontFamily: '"Press Start 2P", monospace' }}
                >
                  PAUSED
                </h2>
                <button
                  onClick={togglePause}
                  className="w-full py-2.5 rounded-lg bg-[#73bf2e] hover:bg-[#84d638] text-white font-black text-xs border-2 border-[#2c1e16] shadow-[0_3px_0_#2c1e16] cursor-pointer"
                  style={{ fontFamily: '"Press Start 2P", monospace' }}
                >
                  RESUME
                </button>
                <button
                  onClick={startGetReady}
                  className="w-full py-2 rounded-lg bg-[#f97316] hover:bg-[#fb923c] text-white font-black text-xs border-2 border-[#2c1e16] cursor-pointer"
                  style={{ fontFamily: '"Press Start 2P", monospace' }}
                >
                  RESTART
                </button>
              </div>
            </div>
          )}

          {/* Classic Game Over Medal Scorecard */}
          {phase === 'GAME_OVER' && (
            <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center p-4 z-20">
              <h2
                className="text-2xl sm:text-3xl font-black text-[#f97316] mb-4 drop-shadow-[0_4px_0_#2c1e16]"
                style={{
                  fontFamily: '"Press Start 2P", monospace',
                  WebkitTextStroke: '1.5px #2c1e16',
                }}
              >
                GAME OVER
              </h2>

              <div className="w-full max-w-[300px] bg-[#ded895] border-[3px] border-[#2c1e16] rounded-xl p-4 shadow-[0_6px_0_#2c1e16] text-[#2c1e16] mb-4">
                <div className="flex items-center justify-between gap-4">
                  {/* Medal Slot */}
                  <div className="flex flex-col items-center shrink-0">
                    <span className="text-[10px] font-black tracking-wider text-[#b45309] mb-1.5">
                      MEDAL
                    </span>
                    {medal === 'none' ? (
                      <div className="w-14 h-14 rounded-full bg-[#c9c27d] border-2 border-dashed border-[#8a8248] flex items-center justify-center text-[9px] font-bold text-[#756e3b] text-center px-1">
                        10+
                      </div>
                    ) : (
                      <div className="flex flex-col items-center">
                        <div
                          className={`w-14 h-14 rounded-full bg-gradient-to-br ${MEDAL_STYLES[medal].bg} border-2 ${MEDAL_STYLES[medal].border} shadow-inner flex items-center justify-center`}
                        >
                          <span className={`text-lg font-black ${MEDAL_STYLES[medal].text}`}>★</span>
                        </div>
                        <span className="text-[9px] font-black mt-1 tracking-wide">
                          {MEDAL_STYLES[medal].label}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Score & Best */}
                  <div className="flex-1 text-right space-y-2">
                    <div>
                      <span className="text-[10px] font-black tracking-wider text-[#b45309] block">
                        SCORE
                      </span>
                      <span
                        className="text-xl font-black font-mono tabular-nums text-[#2c1e16]"
                        style={{ fontFamily: '"Press Start 2P", monospace' }}
                      >
                        {score}
                      </span>
                    </div>

                    <div>
                      <div className="flex items-center justify-end gap-1.5">
                        {isNewBest && (
                          <span className="px-1.5 py-0.5 bg-[#ef4444] text-white text-[8px] font-black rounded">
                            NEW
                          </span>
                        )}
                        <span className="text-[10px] font-black tracking-wider text-[#b45309]">
                          BEST
                        </span>
                      </div>
                      <span
                        className="text-xl font-black font-mono tabular-nums text-[#2c1e16]"
                        style={{ fontFamily: '"Press Start 2P", monospace' }}
                      >
                        {Math.max(bestScore, score)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <button
                onClick={startGetReady}
                className="w-full max-w-[220px] py-3 rounded-xl bg-[#f97316] hover:bg-[#fb923c] active:translate-y-0.5 text-white font-black text-xs sm:text-sm border-[3px] border-[#2c1e16] shadow-[0_4px_0_#2c1e16] cursor-pointer transition-all"
                style={{ fontFamily: '"Press Start 2P", monospace' }}
              >
                PLAY AGAIN
              </button>
            </div>
          )}
        </div>

        <GameLeaderboardSidebar
          mode="flappy_bird"
          title="Flappy Bird"
          scoreLabel="SCORE"
          storageKey="flappy_bird_leaderboard_collapsed"
          isMobile={isMobile}
          showMobileLeaderboard={showMobileLeaderboard}
          onCloseMobileLeaderboard={() => setShowMobileLeaderboard(false)}
          isPlaying={phase !== 'TITLE_MENU' && phase !== 'GAME_OVER'}
        />
      </div>

      <footer className="hidden sm:block py-1.5 px-3 text-center text-[11px] text-neutral-400 border-t border-neutral-900 bg-neutral-950/70 shrink-0">
        Controls: Space / ↑ / W or Click / Tap anywhere to flap • Medals at 10 (Bronze), 20 (Silver), 30 (Gold), 40 (Platinum)
      </footer>
    </div>
  );
}
