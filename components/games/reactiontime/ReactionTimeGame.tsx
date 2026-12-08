import React, { useState, useEffect, useRef, useCallback } from 'react';
import { incrementGamePlays, saveLeaderboardScore } from '../../../services/firebase';
import { audioService } from '../../../services/audioService';
import { isMobileDevice } from '../../../utils/device';
import { GameLeaderboardSidebar, MobileLeaderboardButton } from '../../shared/GameLeaderboardSidebar';
import {
  TOTAL_REACTION_TESTS,
  BEST_AVG_STORAGE_KEY,
  getReactionRating,
  calculateAverageMs,
} from './reactionUtils';

interface ReactionTimeProps {
  onBackToHub: () => void;
  user?: any;
  username?: string | null;
}

type TestState = 'idle' | 'waiting' | 'ready' | 'result' | 'early' | 'summary';

export default function ReactionTimeGame({ onBackToHub, user, username }: ReactionTimeProps) {
  const [state, setState] = useState<TestState>('idle');
  const [reactionTime, setReactionTime] = useState<number | null>(null);
  const [attempts, setAttempts] = useState<number[]>([]);
  const [bestAvg, setBestAvg] = useState<number | null>(() => {
    const saved = localStorage.getItem(BEST_AVG_STORAGE_KEY);
    return saved ? parseInt(saved, 10) : null;
  });
  const [isMobile, setIsMobile] = useState(false);
  const [showMobileLeaderboard, setShowMobileLeaderboard] = useState(false);

  const [liveMs, setLiveMs] = useState(0);
  const liveAnimRef = useRef<number | null>(null);
  const greenTimestampRef = useRef<number | null>(null);
  const timerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setIsMobile(isMobileDevice());
    const handleResize = () => setIsMobile(isMobileDevice());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (state === 'ready') {
      const updateLive = () => {
        if (greenTimestampRef.current) {
          setLiveMs(Math.round(performance.now() - greenTimestampRef.current));
        }
        liveAnimRef.current = requestAnimationFrame(updateLive);
      };
      liveAnimRef.current = requestAnimationFrame(updateLive);
    } else {
      if (liveAnimRef.current) {
        cancelAnimationFrame(liveAnimRef.current);
        liveAnimRef.current = null;
      }
      if (state === 'waiting' || state === 'idle') {
        setLiveMs(0);
      }
    }
    return () => {
      if (liveAnimRef.current) {
        cancelAnimationFrame(liveAnimRef.current);
        liveAnimRef.current = null;
      }
    };
  }, [state]);

  useEffect(() => {
    incrementGamePlays('reaction_time');
    return () => {
      if (timerTimeoutRef.current) clearTimeout(timerTimeoutRef.current);
      if (liveAnimRef.current) cancelAnimationFrame(liveAnimRef.current);
    };
  }, []);

  const clearTimer = () => {
    if (timerTimeoutRef.current) {
      clearTimeout(timerTimeoutRef.current);
      timerTimeoutRef.current = null;
    }
    if (liveAnimRef.current) {
      cancelAnimationFrame(liveAnimRef.current);
      liveAnimRef.current = null;
    }
  };

  const startTest = useCallback(() => {
    clearTimer();
    setLiveMs(0);
    setState('waiting');
    setReactionTime(null);
    audioService.playSound('tile_click');

    const randomDelay = 1800 + Math.random() * 2700;

    timerTimeoutRef.current = setTimeout(() => {
      greenTimestampRef.current = performance.now();
      setState('ready');
      audioService.playSound('word_valid');
    }, randomDelay);
  }, []);

  const resetSession = useCallback(() => {
    clearTimer();
    setAttempts([]);
    setReactionTime(null);
    setLiveMs(0);
    setState('idle');
  }, []);

  const handleClick = useCallback(() => {
    if (state === 'idle') {
      setAttempts([]);
      startTest();
      return;
    }

    if (state === 'waiting') {
      clearTimer();
      setState('early');
      audioService.playSound('wrong_answer');
      return;
    }

    if (state === 'ready') {
      const now = performance.now();
      const elapsed = Math.round(now - (greenTimestampRef.current || now));
      const updatedAttempts = [...attempts, elapsed];
      setReactionTime(elapsed);
      setAttempts(updatedAttempts);
      audioService.playSound('correct_answer');

      if (updatedAttempts.length >= TOTAL_REACTION_TESTS) {
        const finalAvg = calculateAverageMs(updatedAttempts) ?? elapsed;
        setState('summary');

        setBestAvg((prev) => {
          if (prev === null || finalAvg < prev) {
            localStorage.setItem(BEST_AVG_STORAGE_KEY, String(finalAvg));
            return finalAvg;
          }
          return prev;
        });

        saveLeaderboardScore(
          user,
          username || user?.displayName || 'Speedster',
          finalAvg,
          `${finalAvg}ms Avg (5 Tests)`,
          {
            mistakes: 0,
            timeTaken: Math.round(updatedAttempts.reduce((a, b) => a + b, 0) / 1000),
            ingredientsMissed: 0,
            rottenWordsTyped: 0,
            totalScore: finalAvg,
            levelReached: TOTAL_REACTION_TESTS,
          },
          'reaction_time'
        );
      } else {
        setState('result');
      }
      return;
    }

    if (state === 'early' || state === 'result') {
      startTest();
      return;
    }

    if (state === 'summary') {
      setAttempts([]);
      startTest();
    }
  }, [state, attempts, startTest, user, username]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleClick();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [handleClick]);

  const currentTestNumber = Math.min(attempts.length + 1, TOTAL_REACTION_TESTS);
  const runningAverage = calculateAverageMs(attempts);
  const finalAverage = attempts.length === TOTAL_REACTION_TESTS ? runningAverage : null;

  return (
    <div
      onClick={handleClick}
      className={`w-full h-full flex flex-row text-white select-none overflow-hidden font-sans cursor-pointer transition-colors duration-150 ${
        state === 'ready'
          ? 'bg-[#15803d]'
          : state === 'waiting'
          ? 'bg-[#991b1b]'
          : state === 'early'
          ? 'bg-[#7f1d1d]'
          : 'bg-[#090d16]'
      }`}
    >
      <div className="flex-1 h-full flex flex-col justify-between relative overflow-hidden min-w-0">
        <header
          className="flex items-center justify-between px-2 sm:px-4 py-1.5 sm:py-2 bg-neutral-900/90 border-b border-neutral-800 z-20 shrink-0 backdrop-blur-md w-full overflow-hidden gap-1.5 sm:gap-3"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5 sm:gap-2 shrink min-w-0">
            <button
              onClick={onBackToHub}
              className="px-2 sm:px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-xs font-bold rounded-lg border border-neutral-700 text-neutral-300 transition-transform active:scale-95 whitespace-nowrap shrink-0"
            >
              ← <span className="hidden sm:inline">Hub</span>
            </button>
            <div className="min-w-0">
              <h1 className="text-xs sm:text-base font-black tracking-wide text-emerald-400 truncate">
                REACTION TIME
              </h1>
              <span className="text-[9px] text-neutral-400 font-mono hidden md:inline">
                5-TEST AVERAGE REFLEX CHALLENGE
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <div className="flex items-center gap-1 sm:gap-1.5 text-xs font-mono font-bold bg-neutral-950 px-2 sm:px-2.5 py-1 rounded-lg border border-neutral-800 whitespace-nowrap shrink-0">
              <span className="text-neutral-400 text-[9px] sm:text-[10px]">TEST:</span>
              <span className="text-amber-400">
                {state === 'summary' ? `${TOTAL_REACTION_TESTS}/${TOTAL_REACTION_TESTS}` : `${currentTestNumber}/${TOTAL_REACTION_TESTS}`}
              </span>
            </div>

            <div className="flex items-center gap-1 sm:gap-2 text-xs font-mono font-bold bg-neutral-950 px-2 sm:px-2.5 py-1 rounded-lg border border-neutral-800 whitespace-nowrap shrink-0">
              <span className="text-neutral-400 text-[9px] sm:text-[10px]">BEST AVG:</span>
              <span className="text-emerald-400">{bestAvg !== null ? `${bestAvg}ms` : '--'}</span>
            </div>

            <button
              onClick={resetSession}
              className="p-1 sm:px-2.5 sm:py-1 bg-neutral-800 hover:bg-neutral-700 text-xs font-bold rounded-lg border border-neutral-700 text-neutral-300 active:scale-95 transition-transform whitespace-nowrap"
            >
              <span className="hidden sm:inline">Reset</span>
              <span className="sm:hidden">↺</span>
            </button>

            {isMobile && (
              <MobileLeaderboardButton
                hidden={state !== 'idle' && state !== 'summary'}
                onClick={() => setShowMobileLeaderboard(true)}
              />
            )}
          </div>
        </header>

        <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8 text-center relative z-10">
          {state === 'idle' && (
            <div className="flex flex-col items-center gap-3 animate-fade-in max-w-md">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-emerald-500/10 border-2 border-emerald-500/30 flex items-center justify-center shadow-[0_0_30px_rgba(34,197,94,0.3)] mb-2">
                <span className="text-4xl sm:text-5xl">⚡</span>
              </div>
              <h2 className="text-3xl sm:text-5xl font-black text-white tracking-wider">
                Reaction Time Test
              </h2>
              <p className="text-sm sm:text-base text-neutral-300 leading-relaxed">
                Complete <strong className="text-white">{TOTAL_REACTION_TESTS} tests</strong> when the screen turns{' '}
                <strong className="text-emerald-400 font-black">GREEN</strong>. Your average time is your final score.
              </p>
              <div className="mt-4 px-6 py-3 bg-emerald-500 hover:bg-emerald-400 text-black font-black text-sm uppercase tracking-widest rounded-2xl shadow-[0_0_20px_rgba(34,197,94,0.5)] transition-transform hover:scale-105 active:scale-95">
                Click Anywhere To Start
              </div>
            </div>
          )}

          {state === 'waiting' && (
            <div className="flex flex-col items-center gap-2 animate-pulse">
              <div className="text-xs sm:text-sm font-mono uppercase tracking-widest text-red-200/90 mb-1">
                Test {currentTestNumber} of {TOTAL_REACTION_TESTS}
              </div>
              <div className="text-4xl sm:text-6xl mb-2">🔴</div>
              <h2 className="text-3xl sm:text-6xl font-black text-white tracking-widest uppercase">
                Wait For Green...
              </h2>
              <p className="text-xs sm:text-sm text-red-200/80 font-mono">Do not click yet</p>
            </div>
          )}

          {state === 'ready' && (
            <div className="flex flex-col items-center gap-2">
              <div className="text-xs sm:text-sm font-mono uppercase tracking-widest text-emerald-100/90 mb-1">
                Test {currentTestNumber} of {TOTAL_REACTION_TESTS}
              </div>
              <div className="text-5xl sm:text-7xl mb-1 animate-pulse">🟢</div>
              <h2 className="text-5xl sm:text-7xl font-black text-white tracking-widest drop-shadow-[0_4px_24px_rgba(0,0,0,0.6)]">
                CLICK!
              </h2>
              <div className="my-2 text-6xl sm:text-8xl font-black font-mono text-yellow-300 drop-shadow-[0_4px_20px_rgba(0,0,0,0.6)] tracking-tight">
                {liveMs} <span className="text-3xl sm:text-4xl text-emerald-100">ms</span>
              </div>
              <p className="text-sm sm:text-base text-green-100 font-bold tracking-wide">
                Tap anywhere as fast as you can!
              </p>
            </div>
          )}

          {state === 'early' && (
            <div className="flex flex-col items-center gap-3 animate-shake max-w-sm">
              <div className="text-xs sm:text-sm font-mono uppercase tracking-widest text-amber-200/80">
                Test {currentTestNumber} of {TOTAL_REACTION_TESTS}
              </div>
              <div className="text-5xl sm:text-6xl mb-1">⚠️</div>
              <h2 className="text-3xl sm:text-5xl font-black text-amber-300 tracking-wide uppercase">
                Too Early!
              </h2>
              <p className="text-sm sm:text-base text-neutral-200">
                You clicked before the screen turned green.
              </p>
              <div className="mt-2 px-5 py-2.5 bg-neutral-900/90 border border-neutral-700 text-white font-bold text-xs uppercase tracking-wider rounded-xl">
                Click anywhere to retry test {currentTestNumber}
              </div>
            </div>
          )}

          {state === 'result' && reactionTime !== null && (
            <div className="flex flex-col items-center gap-4 animate-fade-in max-w-md w-full">
              <div className="text-xs sm:text-sm font-mono uppercase tracking-widest text-neutral-400">
                Test {attempts.length} of {TOTAL_REACTION_TESTS} Complete
              </div>

              <div className="flex flex-col items-center">
                <div className="text-6xl sm:text-8xl font-black text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-green-300 to-yellow-300 font-mono tracking-tight drop-shadow-[0_4px_20px_rgba(34,197,94,0.4)]">
                  {reactionTime} <span className="text-3xl sm:text-4xl text-emerald-400">ms</span>
                </div>
                <div className={`text-base sm:text-xl font-black tracking-wide mt-1 ${getReactionRating(reactionTime).color}`}>
                  {getReactionRating(reactionTime).title}
                </div>
              </div>

              <div className="w-full bg-neutral-950/80 border border-neutral-800 rounded-2xl p-4 flex flex-col gap-3 shadow-xl">
                <div className="flex justify-around items-center">
                  <div className="flex flex-col items-center">
                    <span className="text-[10px] text-neutral-400 uppercase font-bold">Running Avg</span>
                    <span className="text-xl font-black text-cyan-400 font-mono">
                      {runningAverage !== null ? `${runningAverage}ms` : '--'}
                    </span>
                  </div>
                  <div className="h-8 w-px bg-neutral-800"></div>
                  <div className="flex flex-col items-center">
                    <span className="text-[10px] text-neutral-400 uppercase font-bold">Progress</span>
                    <span className="text-xl font-black text-amber-400 font-mono">
                      {attempts.length} / {TOTAL_REACTION_TESTS}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-neutral-800/80">
                  {Array.from({ length: TOTAL_REACTION_TESTS }).map((_, idx) => {
                    const val = attempts[idx];
                    return (
                      <div
                        key={idx}
                        className={`py-1.5 px-1 rounded-lg border text-center font-mono text-[11px] ${
                          val !== undefined
                            ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300 font-bold'
                            : 'bg-neutral-900/60 border-neutral-800 text-neutral-600'
                        }`}
                      >
                        {val !== undefined ? `${val}ms` : `#${idx + 1}`}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="text-xs text-emerald-400 font-bold tracking-wider uppercase animate-pulse">
                Click anywhere for Test {attempts.length + 1} of {TOTAL_REACTION_TESTS}
              </div>
            </div>
          )}

          {state === 'summary' && finalAverage !== null && (
            <div className="flex flex-col items-center gap-4 animate-fade-in max-w-md w-full">
              <div className="text-xs sm:text-sm font-mono uppercase tracking-widest text-amber-400 font-bold">
                Final Score • 5-Test Average
              </div>

              <div className="flex flex-col items-center">
                <div className="text-6xl sm:text-8xl font-black text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-green-300 to-yellow-300 font-mono tracking-tight drop-shadow-[0_4px_20px_rgba(34,197,94,0.4)]">
                  {finalAverage} <span className="text-3xl sm:text-4xl text-emerald-400">ms</span>
                </div>
                <div className={`text-base sm:text-xl font-black tracking-wide mt-1 ${getReactionRating(finalAverage).color}`}>
                  {getReactionRating(finalAverage).title}
                </div>
              </div>

              <div className="w-full bg-neutral-950/85 border border-emerald-500/30 rounded-2xl p-4 flex flex-col gap-3 shadow-xl">
                <div className="flex justify-around items-center">
                  <div className="flex flex-col items-center">
                    <span className="text-[10px] text-neutral-400 uppercase font-bold">Best Avg</span>
                    <span className="text-xl font-black text-emerald-400 font-mono">
                      {bestAvg !== null ? `${bestAvg}ms` : '--'}
                    </span>
                  </div>
                  <div className="h-8 w-px bg-neutral-800"></div>
                  <div className="flex flex-col items-center">
                    <span className="text-[10px] text-neutral-400 uppercase font-bold">Fastest Try</span>
                    <span className="text-xl font-black text-cyan-400 font-mono">
                      {Math.min(...attempts)}ms
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-neutral-800/80">
                  {attempts.map((val, idx) => (
                    <div
                      key={idx}
                      className="py-1.5 px-1 rounded-lg border bg-neutral-900 border-neutral-700 text-center font-mono text-[11px] text-neutral-200 font-bold"
                    >
                      <div className="text-[9px] text-neutral-500">#{idx + 1}</div>
                      {val}ms
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-1 px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs uppercase tracking-widest rounded-xl shadow-[0_0_20px_rgba(34,197,94,0.4)] transition-transform hover:scale-105 active:scale-95">
                Click Anywhere To Play Again
              </div>
            </div>
          )}
        </div>

        <footer className="py-1 px-2 text-center text-[10px] text-neutral-500 border-t border-neutral-900 bg-neutral-950/60 shrink-0">
          Left Click, Screen Tap, or Spacebar to react • Ranked on global leaderboard by lowest 5-test average (ms)
        </footer>
      </div>

      <GameLeaderboardSidebar
        mode="reaction_time"
        title="Fastest Reflexes"
        scoreLabel="MS"
        storageKey="reaction_time_leaderboard_collapsed"
        isMobile={isMobile}
        showMobileLeaderboard={showMobileLeaderboard}
        onCloseMobileLeaderboard={() => setShowMobileLeaderboard(false)}
        isPlaying={state !== 'idle' && state !== 'summary'}
      />
    </div>
  );
}
