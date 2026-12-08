import React, { useCallback, useEffect, useRef, useState } from 'react';
import { incrementGamePlays, saveLeaderboardScore } from '../../../services/firebase';
import type { User } from '../../../services/firebase';
import { isMobileDevice } from '../../../utils/device';
import { GameLeaderboardSidebar, MobileLeaderboardButton } from '../../shared/GameLeaderboardSidebar';
import { doodleAudio } from './audio';
import { createInitialWorld, fireShot, stepWorld } from './engine';
import { renderWorld } from './renderer';
import { CANVAS_H, CANVAS_W, GamePhase, InputState, WorldState } from './types';

interface DoodleJumpGameProps {
  onBackToHub: () => void;
  user?: User | null;
  username?: string | null;
}

const BEST_SCORE_KEY = 'doodle_jump_best_score';

export default function DoodleJumpGame({ onBackToHub, user, username }: DoodleJumpGameProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<WorldState>(createInitialWorld('TITLE_MENU'));
  const inputRef = useRef<InputState>({ left: false, right: false, shootCooldown: 0 });
  const scoreSubmittedRef = useRef(false);

  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [heightScore, setHeightScore] = useState(0);
  const [killScore, setKillScore] = useState(0);
  const [kills, setKills] = useState(0);
  const [deathReason, setDeathReason] = useState<'fall' | 'monster' | 'black_hole' | null>(null);
  const [bestScore, setBestScore] = useState(() =>
    parseInt(localStorage.getItem(BEST_SCORE_KEY) || '0', 10)
  );
  const [muted, setMuted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [showMobileLeaderboard, setShowMobileLeaderboard] = useState(false);
  const [frameSize, setFrameSize] = useState<{ w: number; h: number }>({ w: 400, h: 680 });

  useEffect(() => {
    incrementGamePlays('doodle_jump');
  }, []);

  useEffect(() => {
    const updateDevice = () => setIsMobile(isMobileDevice());
    updateDevice();
    window.addEventListener('resize', updateDevice);
    return () => window.removeEventListener('resize', updateDevice);
  }, []);

  // Lock portrait aspect ratio (400:680) across all screen sizes
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const computeSize = () => {
      const rect = el.getBoundingClientRect();
      const pad = rect.width < 520 ? 8 : 20;
      const availW = Math.max(220, rect.width - pad);
      const availH = Math.max(360, rect.height - pad);
      const maxPortraitW = Math.min(440, availW);
      const ratio = CANVAS_W / CANVAS_H;

      let w = Math.min(maxPortraitW, availH * ratio);
      let h = w / ratio;
      if (h > availH) {
        h = availH;
        w = h * ratio;
      }
      setFrameSize({ w: Math.floor(w), h: Math.floor(h) });
    };

    computeSize();
    const ro = new ResizeObserver(computeSize);
    ro.observe(el);
    window.addEventListener('resize', computeSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', computeSize);
    };
  }, []);

  const submitFinalScore = useCallback(
    (finalWorld: WorldState) => {
      if (scoreSubmittedRef.current) return;
      scoreSubmittedRef.current = true;

      const finalTotal = finalWorld.totalScore;
      setBestScore((prev) => {
        const next = Math.max(prev, finalTotal);
        if (next > prev) {
          localStorage.setItem(BEST_SCORE_KEY, String(next));
        }
        return next;
      });

      if (finalTotal > 0 && user) {
        const rankTitle =
          finalWorld.kills >= 10
            ? 'Alien Hunter'
            : finalTotal >= 5000
              ? 'Sky Jumper'
              : 'Doodle Hopper';

        saveLeaderboardScore(
          user,
          username || user.displayName || 'Doodler',
          finalTotal,
          rankTitle,
          {
            mistakes: 0,
            timeTaken: 0,
            ingredientsMissed: finalWorld.kills,
            rottenWordsTyped: finalWorld.killScore,
            totalScore: finalTotal,
            levelReached: Math.max(1, Math.floor(finalWorld.heightScore / 500) + 1),
          },
          'doodle_jump'
        );
      }
    },
    [user, username]
  );

  const startNewRun = useCallback(() => {
    scoreSubmittedRef.current = false;
    inputRef.current = { left: false, right: false, shootCooldown: 0 };
    worldRef.current = createInitialWorld('PLAYING');
    setScore(0);
    setHeightScore(0);
    setKillScore(0);
    setKills(0);
    setDeathReason(null);
    setPhase('PLAYING');
  }, []);

  const togglePause = useCallback(() => {
    const w = worldRef.current;
    if (w.phase === 'PLAYING') {
      w.phase = 'PAUSED';
      inputRef.current.left = false;
      inputRef.current.right = false;
      setPhase('PAUSED');
    } else if (w.phase === 'PAUSED') {
      w.phase = 'PLAYING';
      setPhase('PLAYING');
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      doodleAudio.setMuted(next);
      return next;
    });
  }, []);

  // Main animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = CANVAS_W * dpr;
    canvas.height = CANVAS_H * dpr;

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.04);
      lastTime = now;

      stepWorld(worldRef.current, dt, inputRef.current, {
        onScoreChange: (total, heightPts, killPts, totalKills) => {
          setScore(total);
          setHeightScore(heightPts);
          setKillScore(killPts);
          setKills(totalKills);
        },
        onGameOver: (finalWorld) => {
          setScore(finalWorld.totalScore);
          setHeightScore(finalWorld.heightScore);
          setKillScore(finalWorld.killScore);
          setKills(finalWorld.kills);
          setDeathReason(finalWorld.deathReason);
          setPhase('GAME_OVER');
          submitFinalScore(finalWorld);
        },
      });

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderWorld(ctx, worldRef.current);

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [submitFinalScore]);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') {
        e.preventDefault();
        inputRef.current.left = true;
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        inputRef.current.right = true;
      } else if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        e.preventDefault();
        const w = worldRef.current;
        if (w.phase === 'TITLE_MENU' || w.phase === 'GAME_OVER') {
          startNewRun();
          return;
        }
        if (w.phase === 'PLAYING' && inputRef.current.shootCooldown <= 0) {
          fireShot(w);
          inputRef.current.shootCooldown = 0.17;
        }
      } else if (code === 'Escape' || code === 'KeyP') {
        if (worldRef.current.phase === 'PLAYING' || worldRef.current.phase === 'PAUSED') {
          e.preventDefault();
          togglePause();
        }
      } else if (code === 'Enter') {
        if (worldRef.current.phase === 'TITLE_MENU' || worldRef.current.phase === 'GAME_OVER') {
          e.preventDefault();
          startNewRun();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') inputRef.current.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') inputRef.current.right = false;
    };

    const onBlur = () => {
      inputRef.current.left = false;
      inputRef.current.right = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [startNewRun, togglePause]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const w = worldRef.current;
    if (w.phase !== 'PLAYING') return;
    if (inputRef.current.shootCooldown > 0) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
    const cy = ((e.clientY - rect.top) / rect.height) * CANVAS_H;
    fireShot(w, cx, cy);
    inputRef.current.shootCooldown = 0.17;
  };

  const deathSummary =
    deathReason === 'monster'
      ? 'Knocked out by an alien!'
      : deathReason === 'black_hole'
        ? 'Pulled into a black hole!'
        : 'Fell off the notebook!';

  return (
    <div className="w-full h-screen flex flex-col bg-[#0f1318] text-white select-none overflow-hidden font-sans">
      <header className="flex items-center justify-between px-2 sm:px-4 py-1.5 sm:py-2 bg-neutral-900/95 border-b border-neutral-800 z-20 shrink-0 w-full gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink">
          <button
            onClick={onBackToHub}
            className="px-2 sm:px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-xs font-bold rounded-lg border border-neutral-700 text-neutral-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ← <span className="hidden sm:inline">Hub</span>
          </button>
          <div className="min-w-0">
            <h1
              className="text-xs sm:text-base font-black tracking-wide text-[#a3e635] truncate"
              style={{ fontFamily: '"Comic Neue", "Comic Sans MS", sans-serif' }}
            >
              DOODLE JUMP
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="text-right">
            <span className="text-[8px] sm:text-[10px] text-neutral-400 uppercase font-semibold block leading-none">
              SCORE
            </span>
            <span className="text-sm sm:text-lg font-black text-[#a3e635] font-mono tabular-nums leading-tight">
              {score}
            </span>
          </div>
          <div className="text-right border-l border-neutral-800 pl-2 sm:pl-3">
            <span className="text-[8px] sm:text-[10px] text-neutral-400 uppercase font-semibold block leading-none">
              ALIENS
            </span>
            <span className="text-sm sm:text-lg font-black text-sky-400 font-mono tabular-nums leading-tight">
              {kills}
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
        {/* Strictly Portrait Game Stage */}
        <div
          ref={stageRef}
          className="flex-1 h-full min-w-0 min-h-0 flex items-center justify-center p-1 sm:p-3 bg-[radial-gradient(circle_at_center,#1e242d_0%,#0c0f14_100%)]"
        >
          <div
            className="relative rounded-2xl overflow-hidden border-[3px] border-[#2e3540] shadow-[0_18px_55px_rgba(0,0,0,0.85)] bg-[#fbf7ec] shrink-0"
            style={{ width: `${frameSize.w}px`, height: `${frameSize.h}px` }}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              className="w-full h-full block touch-none cursor-crosshair"
            />

            {/* Touch movement pads for mobile play inside portrait frame */}
            {phase === 'PLAYING' && isMobile && (
              <div className="absolute bottom-2 inset-x-2 flex justify-between pointer-events-none z-10">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    inputRef.current.left = true;
                  }}
                  onPointerUp={() => (inputRef.current.left = false)}
                  onPointerLeave={() => (inputRef.current.left = false)}
                  onPointerCancel={() => (inputRef.current.left = false)}
                  className="pointer-events-auto w-20 h-14 rounded-xl bg-slate-900/20 active:bg-slate-900/40 border border-slate-700/30 text-slate-900 font-black text-xl flex items-center justify-center touch-none"
                  aria-label="Move Left"
                >
                  ◀
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    inputRef.current.right = true;
                  }}
                  onPointerUp={() => (inputRef.current.right = false)}
                  onPointerLeave={() => (inputRef.current.right = false)}
                  onPointerCancel={() => (inputRef.current.right = false)}
                  className="pointer-events-auto w-20 h-14 rounded-xl bg-slate-900/20 active:bg-slate-900/40 border border-slate-700/30 text-slate-900 font-black text-xl flex items-center justify-center touch-none"
                  aria-label="Move Right"
                >
                  ▶
                </button>
              </div>
            )}

            {/* Title Menu Overlay */}
            {phase === 'TITLE_MENU' && (
              <div className="absolute inset-0 flex flex-col items-center justify-between py-8 px-5 bg-[#fbf7ec]/55 backdrop-blur-[1px] z-20">
                <div className="text-center mt-2">
                  <div
                    className="text-4xl sm:text-5xl font-black text-[#c83226] tracking-tight drop-shadow-[2px_2px_0px_#222]"
                    style={{ fontFamily: '"Comic Neue", "Comic Sans MS", cursive, sans-serif' }}
                  >
                    doodle jump
                  </div>
                  <p
                    className="text-xs sm:text-sm font-bold text-slate-700 mt-1"
                    style={{ fontFamily: '"Comic Neue", "Comic Sans MS", sans-serif' }}
                  >
                    Stomp or shoot aliens for bonus points!
                  </p>
                </div>

                <div className="w-full max-w-[260px] bg-[#fffdf5]/95 border-2 border-slate-800 rounded-2xl p-4 shadow-[4px_4px_0px_#1e293b] text-slate-800 text-center space-y-3">
                  <div
                    className="text-xs font-bold space-y-1 text-slate-700"
                    style={{ fontFamily: '"Comic Neue", "Comic Sans MS", sans-serif' }}
                  >
                    <div>Move: ← → or A / D</div>
                    <div>Shoot: Space / Up / Click or Tap</div>
                    <div>Aliens: +150 to +350 pts</div>
                  </div>
                  <button
                    onClick={startNewRun}
                    className="w-full py-2.5 rounded-xl bg-[#76c927] hover:bg-[#84dc2f] active:translate-y-0.5 text-slate-950 font-black text-base border-2 border-slate-900 shadow-[0_3px_0_#1e293b] cursor-pointer transition-all"
                    style={{ fontFamily: '"Comic Neue", "Comic Sans MS", sans-serif' }}
                  >
                    PLAY
                  </button>
                </div>

                <div className="text-[11px] font-bold text-slate-600">
                  Best Score: <span className="font-mono text-slate-900">{bestScore}</span>
                </div>
              </div>
            )}

            {/* Pause Overlay */}
            {phase === 'PAUSED' && (
              <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-5 z-20">
                <div className="w-full max-w-[260px] bg-[#fbf7ec] border-2 border-slate-900 rounded-2xl p-5 shadow-[5px_5px_0px_#1e293b] text-center text-slate-900 space-y-3">
                  <h2
                    className="text-2xl font-black text-slate-900"
                    style={{ fontFamily: '"Comic Neue", "Comic Sans MS", sans-serif' }}
                  >
                    PAUSED
                  </h2>
                  <button
                    onClick={togglePause}
                    className="w-full py-2.5 rounded-xl bg-[#76c927] hover:bg-[#84dc2f] text-slate-950 font-black text-sm border-2 border-slate-900 shadow-[0_3px_0_#1e293b] cursor-pointer"
                  >
                    RESUME
                  </button>
                  <button
                    onClick={startNewRun}
                    className="w-full py-2 rounded-xl bg-amber-300 hover:bg-amber-200 text-slate-950 font-black text-sm border-2 border-slate-900 cursor-pointer"
                  >
                    RESTART
                  </button>
                </div>
              </div>
            )}

            {/* Game Over Scorecard Overlay */}
            {phase === 'GAME_OVER' && (
              <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4 z-20">
                <div className="w-full max-w-[285px] bg-[#fbf7ec] border-2 border-slate-900 rounded-2xl p-5 shadow-[6px_6px_0px_#1e293b] text-center text-slate-900">
                  <h2
                    className="text-3xl font-black text-[#c83226] leading-none"
                    style={{ fontFamily: '"Comic Neue", "Comic Sans MS", sans-serif' }}
                  >
                    game over!
                  </h2>
                  <p className="text-xs font-bold text-slate-600 mt-1 mb-4">{deathSummary}</p>

                  <div className="bg-white/80 border-2 border-slate-300 rounded-xl p-3 space-y-1.5 mb-4 text-sm font-bold">
                    <div className="flex justify-between text-slate-700">
                      <span>Height Score</span>
                      <span className="font-mono tabular-nums">{heightScore}</span>
                    </div>
                    <div className="flex justify-between text-emerald-700">
                      <span>Alien Kills ({kills})</span>
                      <span className="font-mono tabular-nums">+{killScore}</span>
                    </div>
                    <div className="border-t border-slate-300 pt-1.5 flex justify-between text-base font-black text-slate-950">
                      <span>Total Score</span>
                      <span className="font-mono tabular-nums">{score}</span>
                    </div>
                    <div className="flex justify-between text-xs text-amber-700 pt-0.5">
                      <span>Personal Best</span>
                      <span className="font-mono tabular-nums">{Math.max(bestScore, score)}</span>
                    </div>
                  </div>

                  <button
                    onClick={startNewRun}
                    className="w-full py-2.5 rounded-xl bg-[#76c927] hover:bg-[#84dc2f] active:translate-y-0.5 text-slate-950 font-black text-base border-2 border-slate-900 shadow-[0_3px_0_#1e293b] cursor-pointer transition-all"
                    style={{ fontFamily: '"Comic Neue", "Comic Sans MS", sans-serif' }}
                  >
                    PLAY AGAIN
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <GameLeaderboardSidebar
          mode="doodle_jump"
          title="Doodle Jump"
          scoreLabel="PTS"
          storageKey="doodle_jump_leaderboard_collapsed"
          isMobile={isMobile}
          showMobileLeaderboard={showMobileLeaderboard}
          onCloseMobileLeaderboard={() => setShowMobileLeaderboard(false)}
          isPlaying={phase !== 'TITLE_MENU' && phase !== 'GAME_OVER'}
        />
      </div>

      <footer className="hidden sm:block py-1.5 px-3 text-center text-[11px] text-neutral-400 border-t border-neutral-900 bg-neutral-950/70 shrink-0">
        Move: A/D or Arrow Keys • Shoot: Space / W / Up / Click • Stomp or blast aliens for +150 to +350 pts
      </footer>
    </div>
  );
}
