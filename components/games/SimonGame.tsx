import React, { useState, useEffect, useRef, useCallback } from 'react';
import { incrementGamePlays, saveLeaderboardScore } from '../../services/firebase';
import { isMobileDevice } from '../../utils/device';
import { GameLeaderboardSidebar, MobileLeaderboardButton } from '../shared/GameLeaderboardSidebar';

interface SimonGameProps {
  onBackToHub: () => void;
  user?: any;
  username?: string | null;
}

export type SimonColor = 'green' | 'red' | 'yellow' | 'blue';

interface ColorDef {
  id: SimonColor;
  name: string;
  keyHint: string;
  freq: number;
  baseGrad: string;
  activeGrad: string;
  activeShadow: string;
  idleShadow: string;
  roundClass: string;
  hintPosClass: string;
}

const COLOR_DEFS: Record<SimonColor, ColorDef> = {
  green: {
    id: 'green',
    name: 'Green',
    keyHint: 'Q',
    freq: 329.63,
    baseGrad: 'radial-gradient(circle at 38% 38%, #15803d 0%, #14532d 70%, #052e16 100%)',
    activeGrad: 'radial-gradient(circle at 38% 38%, #bbf7d0 0%, #22c55e 48%, #15803d 100%)',
    activeShadow: 'inset 0 0 28px rgba(255,255,255,0.85), 0 0 42px rgba(34,197,94,0.85)',
    idleShadow: 'inset 0 4px 12px rgba(255,255,255,0.14), inset 0 -8px 18px rgba(0,0,0,0.72)',
    roundClass: 'rounded-tl-full',
    hintPosClass: 'top-[24%] left-[26%]'
  },
  red: {
    id: 'red',
    name: 'Red',
    keyHint: 'W',
    freq: 440.0,
    baseGrad: 'radial-gradient(circle at 62% 38%, #b91c1c 0%, #7f1d1d 70%, #450a0a 100%)',
    activeGrad: 'radial-gradient(circle at 62% 38%, #fecaca 0%, #ef4444 48%, #b91c1c 100%)',
    activeShadow: 'inset 0 0 28px rgba(255,255,255,0.85), 0 0 42px rgba(239,68,68,0.85)',
    idleShadow: 'inset 0 4px 12px rgba(255,255,255,0.14), inset 0 -8px 18px rgba(0,0,0,0.72)',
    roundClass: 'rounded-tr-full',
    hintPosClass: 'top-[24%] right-[26%]'
  },
  yellow: {
    id: 'yellow',
    name: 'Yellow',
    keyHint: 'A',
    freq: 277.18,
    baseGrad: 'radial-gradient(circle at 38% 62%, #a16207 0%, #713f12 70%, #422006 100%)',
    activeGrad: 'radial-gradient(circle at 38% 62%, #fef9c3 0%, #eab308 48%, #a16207 100%)',
    activeShadow: 'inset 0 0 28px rgba(255,255,255,0.85), 0 0 42px rgba(234,179,8,0.8)',
    idleShadow: 'inset 0 4px 12px rgba(255,255,255,0.12), inset 0 -8px 18px rgba(0,0,0,0.72)',
    roundClass: 'rounded-bl-full',
    hintPosClass: 'bottom-[24%] left-[26%]'
  },
  blue: {
    id: 'blue',
    name: 'Blue',
    keyHint: 'S',
    freq: 164.81,
    baseGrad: 'radial-gradient(circle at 62% 62%, #1d4ed8 0%, #1e3a8a 70%, #172554 100%)',
    activeGrad: 'radial-gradient(circle at 62% 62%, #bfdbfe 0%, #3b82f6 48%, #1d4ed8 100%)',
    activeShadow: 'inset 0 0 28px rgba(255,255,255,0.85), 0 0 42px rgba(59,130,246,0.85)',
    idleShadow: 'inset 0 4px 12px rgba(255,255,255,0.14), inset 0 -8px 18px rgba(0,0,0,0.72)',
    roundClass: 'rounded-br-full',
    hintPosClass: 'bottom-[24%] right-[26%]'
  }
};

const COLOR_KEYS: SimonColor[] = ['green', 'red', 'yellow', 'blue'];

const KEY_MAP: Record<string, SimonColor> = {
  q: 'green', '1': 'green', arrowup: 'green',
  w: 'red', '2': 'red', arrowright: 'red',
  a: 'yellow', '3': 'yellow', arrowleft: 'yellow',
  s: 'blue', '4': 'blue', arrowdown: 'blue'
};

type GameState = 'idle' | 'showing' | 'player' | 'success' | 'gameover';

function getStepTiming(length: number): { speed: number; pause: number } {
  if (length >= 13) return { speed: 240, pause: 95 };
  if (length >= 9) return { speed: 310, pause: 115 };
  if (length >= 5) return { speed: 390, pause: 135 };
  return { speed: 480, pause: 155 };
}

export default function SimonGame({ onBackToHub, user, username }: SimonGameProps) {
  const [sequence, setSequence] = useState<SimonColor[]>([]);
  const [playerStep, setPlayerStep] = useState(0);
  const [activeButton, setActiveButton] = useState<SimonColor | null>(null);
  const [missedColor, setMissedColor] = useState<SimonColor | null>(null);
  const [gameState, setGameState] = useState<GameState>('idle');
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => parseInt(localStorage.getItem('simon_high_score') || '0', 10));
  const [statusText, setStatusText] = useState('READY');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [showMobileLeaderboard, setShowMobileLeaderboard] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pressTokenRef = useRef(0);
  const gameStateRef = useRef<GameState>(gameState);
  const sequenceRef = useRef<SimonColor[]>(sequence);
  const playerStepRef = useRef(playerStep);
  const soundEnabledRef = useRef(soundEnabled);

  gameStateRef.current = gameState;
  sequenceRef.current = sequence;
  playerStepRef.current = playerStep;
  soundEnabledRef.current = soundEnabled;

  useEffect(() => {
    setIsMobile(isMobileDevice());
    const handleResize = () => setIsMobile(isMobileDevice());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (gameState === 'gameover' && score > 0) {
      saveLeaderboardScore(
        user,
        username || user?.displayName || 'Sequence Prodigy',
        score,
        'Sequence Master',
        { mistakes: 0, timeTaken: 0, ingredientsMissed: 0, rottenWordsTyped: 0, totalScore: score, levelReached: score },
        'simon'
      );
    }
  }, [gameState, score, user, username]);

  const clearAllTimeouts = useCallback(() => {
    timeoutsRef.current.forEach(t => clearTimeout(t));
    timeoutsRef.current = [];
  }, []);

  useEffect(() => {
    incrementGamePlays('simon');
    return () => {
      clearAllTimeouts();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [clearAllTimeouts]);

  const initAudio = useCallback(() => {
    if (!audioCtxRef.current) {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtxClass) audioCtxRef.current = new AudioCtxClass();
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
  }, []);

  const playTone = useCallback((freq: number, duration: number, gainLevel = 0.2) => {
    if (!soundEnabledRef.current) return;
    try {
      initAudio();
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      const now = ctx.currentTime;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(3200, freq * 4.5), now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(gainLevel, now + 0.015);
      env.gain.exponentialRampToValueAtTime(gainLevel * 0.65, now + Math.max(0.04, duration * 0.45));
      env.gain.exponentialRampToValueAtTime(0.001, now + duration);

      const oscMain = ctx.createOscillator();
      oscMain.type = 'triangle';
      oscMain.frequency.setValueAtTime(freq, now);

      const oscHarm = ctx.createOscillator();
      oscHarm.type = 'sine';
      oscHarm.frequency.setValueAtTime(freq * 2, now);

      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.22, now);

      oscMain.connect(filter);
      oscHarm.connect(harmGain);
      harmGain.connect(filter);
      filter.connect(env);
      env.connect(ctx.destination);

      oscMain.start(now);
      oscHarm.start(now);
      oscMain.stop(now + duration + 0.04);
      oscHarm.stop(now + duration + 0.04);
    } catch {}
  }, [initAudio]);

  const playBuzzer = useCallback(() => {
    if (!soundEnabledRef.current) return;
    try {
      initAudio();
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      const now = ctx.currentTime;
      [110, 116.54].forEach(freq => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.linearRampToValueAtTime(freq * 0.68, now + 0.55);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(480, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.58);
      });
    } catch {}
  }, [initAudio]);

  const playVictory = useCallback(() => {
    if (!soundEnabledRef.current) return;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const t = setTimeout(() => playTone(freq, 0.14, 0.14), idx * 75);
      timeoutsRef.current.push(t);
    });
  }, [playTone]);

  const flashColor = useCallback((color: SimonColor, duration = 320) => {
    const token = ++pressTokenRef.current;
    setActiveButton(color);
    playTone(COLOR_DEFS[color].freq, duration / 1000);

    const t = setTimeout(() => {
      if (pressTokenRef.current === token) {
        setActiveButton(null);
      }
    }, duration);
    timeoutsRef.current.push(t);
  }, [playTone]);

  const playSequence = useCallback((seq: SimonColor[]) => {
    clearAllTimeouts();
    setGameState('showing');
    setMissedColor(null);
    setStatusText('WATCH');

    const { speed, pause } = getStepTiming(seq.length);
    seq.forEach((color, index) => {
      const t = setTimeout(() => {
        flashColor(color, speed);
        if (index === seq.length - 1) {
          const endT = setTimeout(() => {
            setGameState('player');
            setPlayerStep(0);
            setStatusText('REPEAT');
          }, speed + 110);
          timeoutsRef.current.push(endT);
        }
      }, index * (speed + pause) + 420);
      timeoutsRef.current.push(t);
    });
  }, [clearAllTimeouts, flashColor]);

  const startNewGame = useCallback(() => {
    clearAllTimeouts();
    initAudio();
    pressTokenRef.current++;
    setActiveButton(null);
    setMissedColor(null);
    const firstColor = COLOR_KEYS[Math.floor(Math.random() * COLOR_KEYS.length)];
    const newSeq = [firstColor];
    setSequence(newSeq);
    setScore(0);
    setPlayerStep(0);
    playSequence(newSeq);
  }, [clearAllTimeouts, initAudio, playSequence]);

  const handleColorClick = useCallback((color: SimonColor) => {
    if (gameStateRef.current !== 'player') return;
    const seq = sequenceRef.current;
    const step = playerStepRef.current;
    const expected = seq[step];

    if (expected === color) {
      flashColor(color, 210);
      const nextStep = step + 1;
      if (nextStep === seq.length) {
        const nextScore = seq.length;
        setPlayerStep(nextStep);
        setScore(nextScore);
        if (nextScore > highScore) {
          setHighScore(nextScore);
          localStorage.setItem('simon_high_score', String(nextScore));
        }

        setGameState('success');
        setStatusText('CLEAR');
        const successT = setTimeout(() => playVictory(), 120);
        timeoutsRef.current.push(successT);

        const nextColor = COLOR_KEYS[Math.floor(Math.random() * COLOR_KEYS.length)];
        const nextSeq = [...seq, nextColor];
        setSequence(nextSeq);

        const nextRoundTimeout = setTimeout(() => {
          playSequence(nextSeq);
        }, 900);
        timeoutsRef.current.push(nextRoundTimeout);
      } else {
        setPlayerStep(nextStep);
      }
    } else {
      clearAllTimeouts();
      playBuzzer();
      setActiveButton(null);
      setMissedColor(expected);
      setGameState('gameover');
      setStatusText(`MISSED ${COLOR_DEFS[expected].name.toUpperCase()}`);
    }
  }, [clearAllTimeouts, flashColor, highScore, playBuzzer, playSequence, playVictory]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();
      if (key === 'm') {
        setSoundEnabled(s => !s);
        return;
      }
      if ((key === ' ' || key === 'enter') && (gameStateRef.current === 'idle' || gameStateRef.current === 'gameover')) {
        e.preventDefault();
        startNewGame();
        return;
      }
      const mapped = KEY_MAP[key];
      if (mapped && gameStateRef.current === 'player') {
        e.preventDefault();
        handleColorClick(mapped);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleColorClick, startNewGame]);

  const progressText = sequence.length > 0
    ? `${String(Math.min(playerStep, sequence.length)).padStart(2, '0')} / ${String(sequence.length).padStart(2, '0')}`
    : '-- / --';

  const statusTone =
    gameState === 'gameover' ? 'text-red-400' :
    gameState === 'success' ? 'text-emerald-400' :
    gameState === 'player' ? 'text-sky-400' :
    gameState === 'showing' ? 'text-neutral-200' :
    'text-neutral-400';

  return (
    <div className="flex flex-col h-full w-full bg-[#09090b] text-white select-none overflow-hidden font-sans">
      <header className="flex items-center justify-between px-3 sm:px-4 py-2 bg-[#111113] border-b border-neutral-800 shrink-0 w-full overflow-hidden gap-2">
        <div className="flex items-center gap-2 min-w-0 shrink">
          <button
            onClick={onBackToHub}
            className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-xs font-bold transition-colors text-neutral-300 hover:text-white flex items-center gap-1 border border-neutral-700 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>←</span>
            <span className="hidden sm:inline">Hub</span>
          </button>
          <h1 className="text-xs sm:text-sm font-black text-neutral-100 tracking-[0.18em] uppercase truncate">Simon</h1>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            onClick={() => setSoundEnabled(s => !s)}
            className="px-2.5 py-1 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[11px] font-bold rounded-lg text-neutral-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Toggle Sound (M)"
          >
            {soundEnabled ? 'SFX ON' : 'SFX OFF'}
          </button>
          <div className="text-right whitespace-nowrap pl-1">
            <div className="text-[9px] text-neutral-500 uppercase font-semibold leading-none tracking-wider">Score</div>
            <div className="text-xs sm:text-sm font-black text-emerald-400 font-mono leading-tight">{score}</div>
          </div>
          <div className="text-right border-l border-neutral-800 pl-2 sm:pl-3 whitespace-nowrap">
            <div className="text-[9px] text-neutral-500 uppercase font-semibold leading-none tracking-wider">Best</div>
            <div className="text-xs sm:text-sm font-black text-sky-400 font-mono leading-tight">{highScore}</div>
          </div>
          {isMobile && (
            <MobileLeaderboardButton
              hidden={gameState !== 'idle' && gameState !== 'gameover'}
              onClick={() => setShowMobileLeaderboard(true)}
            />
          )}
        </div>
      </header>

      <div className="flex-1 w-full relative overflow-hidden flex flex-row min-h-0">
        <div className="flex-1 flex flex-col items-center justify-center p-3 sm:p-6 min-h-0 min-w-0 relative bg-[radial-gradient(circle_at_center,#141418_0%,#09090b_70%)]">
          <div className="mb-4 sm:mb-5 text-center">
            <div className={`text-xs sm:text-sm font-black tracking-[0.28em] uppercase font-mono transition-colors ${statusTone}`}>
              {statusText}
            </div>
          </div>

          <div className="relative aspect-square w-full max-w-[min(86vw,430px,calc(100vh-220px))] rounded-full bg-gradient-to-b from-[#2c2c32] via-[#17171b] to-[#0d0d10] p-4 sm:p-5 shadow-[0_28px_64px_rgba(0,0,0,0.92),inset_0_1px_1px_rgba(255,255,255,0.18)] border border-neutral-700/70 flex items-center justify-center">
            <div className="relative w-full h-full rounded-full bg-[#09090c] p-2.5 sm:p-3 shadow-[inset_0_10px_24px_rgba(0,0,0,0.95)] border-2 border-[#1f1f24] flex items-center justify-center">
              <div className="grid grid-cols-2 grid-rows-2 gap-3 sm:gap-3.5 w-full h-full rounded-full overflow-hidden p-0.5 touch-manipulation">
                {COLOR_KEYS.map(color => {
                  const def = COLOR_DEFS[color];
                  const isActive = activeButton === color;
                  const isMissed = gameState === 'gameover' && missedColor === color;

                  return (
                    <button
                      key={color}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        handleColorClick(color);
                      }}
                      disabled={gameState !== 'player'}
                      className={`w-full h-full ${def.roundClass} relative overflow-hidden outline-none select-none touch-none transition-all duration-75 ${
                        gameState === 'player' ? 'cursor-pointer hover:brightness-110 active:scale-[0.985]' : 'cursor-default'
                      } ${isActive ? 'scale-[0.985]' : ''} ${
                        isMissed ? 'ring-4 ring-inset ring-white brightness-125' : ''
                      }`}
                      style={{
                        background: isActive || isMissed ? def.activeGrad : def.baseGrad,
                        boxShadow: isActive ? def.activeShadow : def.idleShadow,
                        border: '1px solid rgba(255,255,255,0.12)'
                      }}
                      aria-label={`${def.name} pad (${def.keyHint})`}
                    >
                      <span
                        className={`hidden sm:block absolute ${def.hintPosClass} font-mono text-[11px] font-black tracking-wider pointer-events-none transition-opacity ${
                          isActive || isMissed ? 'text-black/75 opacity-90' : 'text-white/35 opacity-70'
                        }`}
                      >
                        {def.keyHint}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="absolute w-[42%] h-[42%] rounded-full bg-gradient-to-b from-[#232328] via-[#121216] to-[#09090b] border-[5px] sm:border-[6px] border-[#1c1c21] shadow-[0_14px_30px_rgba(0,0,0,0.92),inset_0_1px_2px_rgba(255,255,255,0.14)] flex flex-col items-center justify-center p-2 text-center z-20">
                <div className="text-[10px] sm:text-xs font-black tracking-[0.26em] text-neutral-300 uppercase mb-1.5">
                  Simon
                </div>

                <div className="w-[78%] py-1 bg-[#050507] rounded border border-neutral-800 shadow-inner mb-2">
                  <div className={`text-xs sm:text-base font-black font-mono tracking-wider leading-none ${
                    gameState === 'gameover' ? 'text-red-400' : 'text-emerald-400'
                  }`}>
                    {progressText}
                  </div>
                </div>

                {gameState === 'idle' || gameState === 'gameover' ? (
                  <button
                    onClick={startNewGame}
                    className="px-4 py-1.5 bg-red-600 hover:bg-red-500 active:scale-95 text-white font-black text-[10px] sm:text-xs rounded-md uppercase tracking-[0.16em] transition-all border border-red-400/50 shadow-[0_4px_12px_rgba(220,38,38,0.35)] cursor-pointer"
                  >
                    {gameState === 'gameover' ? 'Retry' : 'Start'}
                  </button>
                ) : (
                  <div className={`text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-[0.2em] ${
                    gameState === 'showing' ? 'text-neutral-400' :
                    gameState === 'success' ? 'text-emerald-400' :
                    'text-sky-400'
                  }`}>
                    {gameState === 'showing' ? 'Listen' : gameState === 'success' ? 'Next' : `Step ${playerStep + 1}`}
                  </div>
                )}
              </div>
            </div>
          </div>

          <p className="mt-5 text-[11px] text-neutral-500 text-center font-mono tracking-wide">
            Keys: Q Green · W Red · A Yellow · S Blue · Space Start
          </p>
        </div>

        <GameLeaderboardSidebar
          mode="simon"
          title="Sequence Masters"
          scoreLabel="STEPS"
          storageKey="simon_leaderboard_collapsed"
          isMobile={isMobile}
          showMobileLeaderboard={showMobileLeaderboard}
          onCloseMobileLeaderboard={() => setShowMobileLeaderboard(false)}
          isPlaying={gameState !== 'idle' && gameState !== 'gameover'}
        />
      </div>
    </div>
  );
}
