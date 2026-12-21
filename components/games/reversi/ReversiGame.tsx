import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { incrementGamePlays, saveLeaderboardScore } from '../../../services/firebase';
import { audioService } from '../../../services/audioService';
import { isMobileDevice } from '../../../utils/device';
import { GameLeaderboardSidebar, MobileLeaderboardButton } from '../../shared/GameLeaderboardSidebar';
import {
  Board,
  getInitialBoard,
  getLegalMoves,
  applyMove,
  getBotMove
} from './reversiLogic';

interface ReversiGameProps {
  onBackToHub: () => void;
  user?: any;
  username?: string | null;
}

type Difficulty = 'easy' | 'medium' | 'hard';
type DiscColor = 'B' | 'W';

interface FlipState {
  from: DiscColor;
  to: DiscColor;
  delayMs: number;
  phase: 'start' | 'flipping';
}

const COLS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const ROWS = ['1', '2', '3', '4', '5', '6', '7', '8'];

function chebyshevDist(a: number, b: number): number {
  const ar = Math.floor(a / 8);
  const ac = a % 8;
  const br = Math.floor(b / 8);
  const bc = b % 8;
  return Math.max(Math.abs(ar - br), Math.abs(ac - bc));
}

export default function ReversiGame({ onBackToHub, user, username }: ReversiGameProps) {
  const startTimeRef = useRef<number>(Date.now());
  const scoreSavedRef = useRef<boolean>(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const rafRef = useRef<number | null>(null);

  const [board, setBoard] = useState<Board>(getInitialBoard);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [playerColor] = useState<DiscColor>('B');
  const [turn, setTurn] = useState<DiscColor>('B');
  const [isBotThinking, setIsBotThinking] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [gameOver, setGameOver] = useState(false);
  const [flipMap, setFlipMap] = useState<Record<number, FlipState>>({});
  const [placedIdx, setPlacedIdx] = useState<number | null>(null);
  const [lastMoveIdx, setLastMoveIdx] = useState<number | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [showMobileLeaderboard, setShowMobileLeaderboard] = useState(false);

  const botColor: DiscColor = playerColor === 'B' ? 'W' : 'B';

  const clearTimers = useCallback(() => {
    timersRef.current.forEach(t => clearTimeout(t));
    timersRef.current = [];
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    setIsMobile(isMobileDevice());
    const handleResize = () => setIsMobile(isMobileDevice());
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      clearTimers();
    };
  }, [clearTimers]);

  useEffect(() => {
    incrementGamePlays('reversi');
  }, []);

  const resetGame = useCallback(() => {
    clearTimers();
    startTimeRef.current = Date.now();
    scoreSavedRef.current = false;
    setBoard(getInitialBoard());
    setTurn('B');
    setIsBotThinking(false);
    setStatusMessage('');
    setGameOver(false);
    setFlipMap({});
    setPlacedIdx(null);
    setLastMoveIdx(null);
    setHoveredIdx(null);
  }, [clearTimers]);

  const { darkCount, lightCount } = useMemo(() => {
    let d = 0;
    let l = 0;
    for (const cell of board) {
      if (cell === 'B') d++;
      else if (cell === 'W') l++;
    }
    return { darkCount: d, lightCount: l };
  }, [board]);

  const legalMoves = useMemo(() => {
    if (gameOver) return [];
    return getLegalMoves(board, turn);
  }, [board, turn, gameOver]);

  const legalMap = useMemo(() => {
    const map = new Map<number, number[]>();
    for (const m of legalMoves) map.set(m.idx, m.flips);
    return map;
  }, [legalMoves]);

  const playFlipCascade = useCallback((originIdx: number, flips: number[], toColor: DiscColor) => {
    const fromColor: DiscColor = toColor === 'B' ? 'W' : 'B';

    setPlacedIdx(originIdx);
    setLastMoveIdx(originIdx);
    audioService.playSound('tictac_move');

    const startMap: Record<number, FlipState> = {};
    let maxDelay = 0;
    flips.forEach(idx => {
      const dist = Math.max(1, chebyshevDist(originIdx, idx));
      const delayMs = (dist - 1) * 65 + 40;
      if (delayMs > maxDelay) maxDelay = delayMs;
      startMap[idx] = { from: fromColor, to: toColor, delayMs, phase: 'start' };
    });

    setFlipMap(startMap);

    // Kick off smooth 3D rotation on next frame
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = requestAnimationFrame(() => {
        setFlipMap(prev => {
          const next: Record<number, FlipState> = {};
          for (const [k, v] of Object.entries(prev)) {
            next[Number(k)] = { ...v, phase: 'flipping' };
          }
          return next;
        });
      });
    });

    // Staggered subtle flip audio ticks
    const tickCount = Math.min(flips.length, 5);
    for (let i = 1; i <= tickCount; i++) {
      const t = setTimeout(() => {
        audioService.playSound('tile_click');
      }, i * 65);
      timersRef.current.push(t);
    }

    const placeClearT = setTimeout(() => {
      setPlacedIdx(prev => (prev === originIdx ? null : prev));
    }, 240);
    timersRef.current.push(placeClearT);

    const clearFlipT = setTimeout(() => {
      setFlipMap({});
    }, maxDelay + 540);
    timersRef.current.push(clearFlipT);
  }, []);

  const handleCellClick = useCallback((idx: number) => {
    if (turn !== playerColor || isBotThinking || gameOver) return;
    const flips = legalMap.get(idx);
    if (!flips) return;

    const nextBoard = applyMove(board, idx, flips, playerColor);
    setBoard(nextBoard);
    setHoveredIdx(null);
    playFlipCascade(idx, flips, playerColor);

    const oppMoves = getLegalMoves(nextBoard, botColor);
    if (oppMoves.length > 0) {
      setTurn(botColor);
      setStatusMessage('Bot thinking');
    } else {
      const myNextMoves = getLegalMoves(nextBoard, playerColor);
      if (myNextMoves.length > 0) {
        setStatusMessage('Bot passed · Your turn');
        audioService.playSound('powerup');
      } else {
        setGameOver(true);
      }
    }
  }, [board, botColor, gameOver, isBotThinking, legalMap, playFlipCascade, playerColor, turn]);

  useEffect(() => {
    if (turn !== botColor || gameOver) return;

    setIsBotThinking(true);
    const delay = difficulty === 'hard' ? 820 : difficulty === 'medium' ? 680 : 520;

    const timer = setTimeout(() => {
      const bestMoveIdx = getBotMove(board, botColor, difficulty);

      if (bestMoveIdx !== null) {
        const move = getLegalMoves(board, botColor).find(m => m.idx === bestMoveIdx);
        const flips = move ? move.flips : [];
        const nextBoard = applyMove(board, bestMoveIdx, flips, botColor);
        setBoard(nextBoard);
        playFlipCascade(bestMoveIdx, flips, botColor);

        const playerMoves = getLegalMoves(nextBoard, playerColor);
        if (playerMoves.length > 0) {
          setTurn(playerColor);
          setStatusMessage('Your turn');
        } else {
          const botNextMoves = getLegalMoves(nextBoard, botColor);
          if (botNextMoves.length > 0) {
            setStatusMessage('No moves · Bot plays again');
            setTurn(botColor);
          } else {
            setGameOver(true);
          }
        }
      } else {
        const playerMoves = getLegalMoves(board, playerColor);
        if (playerMoves.length > 0) {
          setStatusMessage('Bot passed · Your turn');
          setTurn(playerColor);
        } else {
          setGameOver(true);
        }
      }

      setIsBotThinking(false);
    }, delay);

    timersRef.current.push(timer);
    return () => clearTimeout(timer);
  }, [board, botColor, difficulty, gameOver, playFlipCascade, playerColor, turn]);

  const winnerText = useMemo(() => {
    if (!gameOver) return '';
    const playerScore = playerColor === 'B' ? darkCount : lightCount;
    const botScore = playerColor === 'B' ? lightCount : darkCount;
    if (playerScore > botScore) return 'Victory';
    if (botScore > playerScore) return 'Bot Wins';
    return 'Draw';
  }, [darkCount, gameOver, lightCount, playerColor]);

  useEffect(() => {
    if (!gameOver) return;
    const playerScore = playerColor === 'B' ? darkCount : lightCount;
    const botScore = playerColor === 'B' ? lightCount : darkCount;

    if (playerScore > botScore) {
      audioService.playSound('mine_win');
      if (!scoreSavedRef.current && (difficulty === 'medium' || difficulty === 'hard')) {
        scoreSavedRef.current = true;
        const elapsed = Date.now() - startTimeRef.current;
        saveLeaderboardScore(
          user,
          username || user?.displayName || 'Reversi Grandmaster',
          elapsed,
          `${difficulty.toUpperCase()} Speedrun`,
          { mistakes: 0, timeTaken: Math.round(elapsed / 1000), ingredientsMissed: 0, rottenWordsTyped: 0, totalScore: elapsed, levelReached: 1 },
          `reversi-${difficulty}`
        );
      }
    } else if (botScore > playerScore) {
      audioService.playSound('failure');
    }
  }, [gameOver, playerColor, darkCount, lightCount, difficulty, user, username]);

  return (
    <div className="w-full h-full flex flex-row bg-[#09090b] text-white select-none overflow-hidden font-sans">
      <div className="flex-1 h-full flex flex-col relative overflow-hidden min-w-0">
        <header className="flex items-center justify-between px-3 sm:px-4 py-2 bg-[#111113] border-b border-neutral-800 z-20 shrink-0 w-full overflow-hidden gap-2">
          <div className="flex items-center gap-2 shrink min-w-0">
            <button
              onClick={onBackToHub}
              className="px-2.5 py-1 bg-neutral-900 hover:bg-neutral-800 text-xs font-bold rounded-lg border border-neutral-700 text-neutral-300 hover:text-white whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
            >
              <span>←</span>
              <span className="hidden sm:inline">Hub</span>
            </button>
            <h1 className="text-xs sm:text-sm font-black tracking-[0.18em] text-emerald-400 uppercase truncate">Reversi</h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="flex bg-[#09090b] p-0.5 rounded-lg border border-neutral-800 shrink-0">
              {(['easy', 'medium', 'hard'] as Difficulty[]).map(d => (
                <button
                  key={d}
                  disabled={isBotThinking || gameOver}
                  onClick={() => {
                    setDifficulty(d);
                    resetGame();
                  }}
                  className={`px-2 py-0.5 text-[10px] sm:text-xs font-bold rounded capitalize transition-colors whitespace-nowrap cursor-pointer ${
                    difficulty === d
                      ? 'bg-emerald-600 text-white font-bold'
                      : 'text-neutral-400 hover:text-white disabled:opacity-50'
                  }`}
                >
                  <span className="hidden md:inline">{d}</span>
                  <span className="md:hidden">{d[0].toUpperCase()}</span>
                </button>
              ))}
            </div>

            <button
              onClick={resetGame}
              className="px-2.5 py-1 bg-neutral-900 hover:bg-neutral-800 text-xs font-bold rounded-lg border border-neutral-700 text-neutral-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              Reset
            </button>

            {isMobile && (
              <MobileLeaderboardButton
                hidden={!gameOver}
                onClick={() => setShowMobileLeaderboard(true)}
              />
            )}
          </div>
        </header>

        <div className="flex items-center justify-between py-2 bg-[#0d0d10] border-b border-neutral-900 px-4 shrink-0">
          <div className={`flex items-center gap-2.5 px-3 py-1 rounded-lg border transition-colors ${
            turn === 'B' && !gameOver ? 'border-emerald-500/70 bg-neutral-900' : 'border-transparent'
          }`}>
            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-neutral-600 via-neutral-900 to-black border border-neutral-600 shadow-md" />
            <div>
              <div className="text-[9px] text-neutral-500 font-semibold uppercase tracking-wider leading-none">You</div>
              <div className="text-base font-black font-mono text-white leading-tight">{darkCount}</div>
            </div>
          </div>

          <div className="text-center font-mono text-xs text-neutral-300 max-w-[180px] sm:max-w-xs truncate tracking-wide">
            {gameOver ? (
              <span className={winnerText === 'Victory' ? 'text-emerald-400 font-bold uppercase' : winnerText === 'Bot Wins' ? 'text-red-400 font-bold uppercase' : 'text-sky-400 font-bold uppercase'}>
                {winnerText}
              </span>
            ) : isBotThinking ? (
              <span className="text-sky-400 font-bold">Bot thinking…</span>
            ) : (
              statusMessage || 'Your turn'
            )}
          </div>

          <div className={`flex items-center gap-2.5 px-3 py-1 rounded-lg border transition-colors ${
            turn === 'W' && !gameOver ? 'border-sky-500/70 bg-neutral-900' : 'border-transparent'
          }`}>
            <div className="text-right">
              <div className="text-[9px] text-neutral-500 font-semibold uppercase tracking-wider leading-none">Bot</div>
              <div className="text-base font-black font-mono text-white leading-tight">{lightCount}</div>
            </div>
            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-white via-slate-100 to-slate-300 border border-slate-400 shadow-md" />
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center p-3 sm:p-5 relative overflow-hidden">
          <div className="w-full max-w-[min(92vw,calc(100vh-185px),760px)] bg-[#1a1816] p-2.5 sm:p-3.5 rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.85)] border border-neutral-700/80">
            {/* Top column coordinates */}
            <div className="grid grid-cols-[16px_1fr] sm:grid-cols-[20px_1fr] mb-1">
              <div />
              <div className="grid grid-cols-8 text-center font-mono text-[9px] sm:text-[10px] text-neutral-500 font-semibold">
                {COLS.map(c => <span key={c}>{c}</span>)}
              </div>
            </div>

            <div className="grid grid-cols-[16px_1fr] sm:grid-cols-[20px_1fr] items-stretch">
              {/* Left row coordinates */}
              <div className="grid grid-rows-8 items-center text-center font-mono text-[9px] sm:text-[10px] text-neutral-500 font-semibold pr-1">
                {ROWS.map(r => <span key={r}>{r}</span>)}
              </div>

              {/* Felt board */}
              <div className="aspect-square bg-[#053f2f] p-1 sm:p-1.5 rounded-lg border-2 border-[#02241b] shadow-inner grid grid-cols-8 grid-rows-8 gap-[2px] sm:gap-[3px] select-none">
                {board.map((cell, idx) => {
                  const flips = legalMap.get(idx);
                  const isLegal = Boolean(flips) && turn === playerColor && !isBotThinking && !gameOver;
                  const isLast = lastMoveIdx === idx;
                  const isPlaced = placedIdx === idx;
                  const flip = flipMap[idx];
                  const showFlip = Boolean(flip);
                  const frontColor: DiscColor | null = showFlip ? flip.from : cell;
                  const backColor: DiscColor | null = showFlip ? flip.to : cell;
                  const isHovered = hoveredIdx === idx && isLegal;

                  return (
                    <button
                      key={idx}
                      onClick={() => handleCellClick(idx)}
                      onMouseEnter={() => isLegal && setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(prev => (prev === idx ? null : prev))}
                      disabled={!isLegal}
                      className={`w-full h-full rounded-[3px] flex items-center justify-center relative outline-none transition-colors p-0.5 ${
                        isLegal
                          ? 'bg-[#066e50] hover:bg-[#088a64] cursor-pointer'
                          : 'bg-[#056146] cursor-default'
                      }`}
                      aria-label={`Square ${COLS[idx % 8]}${ROWS[Math.floor(idx / 8)]}`}
                    >
                      {frontColor && (
                        <div
                          className="w-[88%] h-[88%] relative [perspective:600px] pointer-events-none"
                          style={{
                            transform: isPlaced ? 'scale(1.08)' : 'scale(1)',
                            transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)'
                          }}
                        >
                          <div
                            className="w-full h-full relative [transform-style:preserve-3d]"
                            style={{
                              transform:
                                showFlip && flip.phase === 'flipping'
                                  ? 'rotateY(180deg) scale(1.02)'
                                  : 'rotateY(0deg) scale(1)',
                              transition: showFlip
                                ? `transform 460ms cubic-bezier(0.34, 1.32, 0.64, 1) ${flip.delayMs}ms`
                                : 'none'
                            }}
                          >
                            {/* Front face (shows initial color during flip, or resting color) */}
                            <div
                              className={`absolute inset-0 rounded-full [backface-visibility:hidden] shadow-[0_3px_6px_rgba(0,0,0,0.65)] ${
                                frontColor === 'B'
                                  ? 'bg-gradient-to-br from-neutral-600 via-neutral-900 to-black border-2 border-neutral-700'
                                  : 'bg-gradient-to-br from-white via-slate-100 to-slate-300 border-2 border-slate-300'
                              }`}
                            >
                              <div className={`w-[55%] h-[30%] rounded-full absolute top-[14%] left-[18%] -rotate-25 ${
                                frontColor === 'B' ? 'bg-white/14' : 'bg-white/75'
                              }`} />
                            </div>

                            {/* Back face (revealed smoothly at 90-180deg) */}
                            <div
                              className={`absolute inset-0 rounded-full [backface-visibility:hidden] [transform:rotateY(180deg)] shadow-[0_3px_6px_rgba(0,0,0,0.65)] ${
                                backColor === 'B'
                                  ? 'bg-gradient-to-br from-neutral-600 via-neutral-900 to-black border-2 border-neutral-700'
                                  : 'bg-gradient-to-br from-white via-slate-100 to-slate-300 border-2 border-slate-300'
                              }`}
                            >
                              <div className={`w-[55%] h-[30%] rounded-full absolute top-[14%] left-[18%] -rotate-25 ${
                                backColor === 'B' ? 'bg-white/14' : 'bg-white/75'
                              }`} />
                            </div>
                          </div>

                          {isLast && (
                            <span
                              className={`w-2 h-2 rounded-full absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none ${
                                cell === 'B' ? 'bg-emerald-400/90' : 'bg-red-500/90'
                              }`}
                            />
                          )}
                        </div>
                      )}

                      {isLegal && !cell && (
                        isHovered ? (
                          <span className="text-[10px] sm:text-xs font-black font-mono text-white bg-black/50 px-1.5 py-0.5 rounded pointer-events-none">
                            +{flips!.length}
                          </span>
                        ) : (
                          <div className="w-2.5 h-2.5 rounded-full bg-emerald-200/45 border border-emerald-200/70 transition-transform pointer-events-none" />
                        )
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {gameOver && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80 backdrop-blur-sm z-30 p-4">
            <div className="bg-[#121215] border border-neutral-800 p-6 sm:p-8 rounded-xl max-w-sm w-full text-center shadow-2xl">
              <h2 className={`text-2xl font-black uppercase tracking-wide mb-2 ${
                winnerText === 'Victory' ? 'text-emerald-400' : winnerText === 'Bot Wins' ? 'text-red-400' : 'text-sky-400'
              }`}>
                {winnerText}
              </h2>
              <p className="text-sm text-neutral-400 mb-5">
                No legal moves remain.
              </p>
              <div className="bg-[#09090b] p-4 rounded-lg border border-neutral-800 mb-6 flex justify-around font-mono">
                <div>
                  <span className="text-[10px] text-neutral-500 uppercase font-semibold block">You (Dark)</span>
                  <span className="text-2xl font-black text-white">{darkCount}</span>
                </div>
                <div>
                  <span className="text-[10px] text-neutral-500 uppercase font-semibold block">Bot (Light)</span>
                  <span className="text-2xl font-black text-neutral-300">{lightCount}</span>
                </div>
              </div>
              <button
                onClick={resetGame}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm tracking-wider uppercase rounded-lg transition-colors active:scale-95 cursor-pointer"
              >
                Play Again
              </button>
            </div>
          </div>
        )}

        <footer className="py-1 px-2 text-center text-[10px] text-neutral-500 border-t border-neutral-900 bg-[#09090b] shrink-0 font-mono">
          Outflank opponent discs to flip them to dark
        </footer>
      </div>

      <GameLeaderboardSidebar
        mode={`reversi-${difficulty === 'easy' ? 'medium' : difficulty}`}
        allowedModes={['reversi-medium', 'reversi-hard']}
        tabLabels={{
          'reversi-medium': 'MED',
          'reversi-hard': 'HARD'
        }}
        title="Reversi Masters"
        scoreLabel="TIME"
        storageKey="reversi_leaderboard_collapsed"
        isMobile={isMobile}
        showMobileLeaderboard={showMobileLeaderboard}
        onCloseMobileLeaderboard={() => setShowMobileLeaderboard(false)}
        isPlaying={!gameOver}
      />
    </div>
  );
}
