import React, { useState, useEffect, useCallback, useRef } from 'react';
import { audioService } from '../../services/audioService';
import { incrementGamePlays, saveLeaderboardScore } from '../../services/firebase';
import { isMobileDevice } from '../../utils/device';
import { GameLeaderboardSidebar, MobileLeaderboardButton } from '../shared/GameLeaderboardSidebar';

export type PlayerColor = 'blue' | 'red'; // Blue = Player (You), Red = Bot / Player 2

interface DotsAndBoxesProps {
    onBackToHub: () => void;
    user?: any;
    username?: string | null;
}

export default function DotsAndBoxesGame({ onBackToHub, user, username }: DotsAndBoxesProps) {
    // Grid size N = 6 (6x6 boxes = 7x7 dots)
    const [gridSize, setGridSize] = useState<number>(6);
    const [gameMode, setGameMode] = useState<'bot' | 'pvp'>('bot');
    const [turn, setTurn] = useState<PlayerColor>('blue'); // Blue = Player 1, Red = Bot/Player 2
    const [isBotThinking, setIsBotThinking] = useState(false);
    const [streak, setStreak] = useState(0);
    const [isMobile, setIsMobile] = useState(false);
    const [showMobileLeaderboard, setShowMobileLeaderboard] = useState(false);

    useEffect(() => {
        setIsMobile(isMobileDevice());
        const handleResize = () => setIsMobile(isMobileDevice());
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    // Board structures:
    // Horizontal lines: (N + 1) rows, N cols, stores who drew it ('blue' | 'red' | null)
    const [hLines, setHLines] = useState<(PlayerColor | null)[][]>([]);
    // Vertical lines: N rows, (N + 1) cols, stores who drew it ('blue' | 'red' | null)
    const [vLines, setVLines] = useState<(PlayerColor | null)[][]>([]);
    // Boxes: N x N, holds owner 'blue' | 'red' | null
    const [boxes, setBoxes] = useState<(PlayerColor | null)[][]>([]);

    const [blueScore, setBlueScore] = useState(0);
    const [redScore, setRedScore] = useState(0);
    const [winner, setWinner] = useState<PlayerColor | 'tie' | null>(null);

    const handleGameFinish = useCallback((finalWinner: PlayerColor | 'tie') => {
        setWinner(finalWinner);
        if (gameMode === 'bot') {
            if (finalWinner === 'blue') {
                audioService.playSound('mine_win');
                setStreak(prev => {
                    const next = prev + 1;
                    saveLeaderboardScore(
                        user,
                        username || user?.displayName || 'Box Master',
                        next,
                        'Box Dominator',
                        { mistakes: 0, timeTaken: 0, ingredientsMissed: 0, rottenWordsTyped: 0, totalScore: next, levelReached: gridSize },
                        `dots_and_boxes-${gridSize}`
                    );
                    return next;
                });
            } else if (finalWinner === 'red') {
                audioService.playSound('failure');
                setStreak(0);
            }
        } else {
            if (finalWinner === 'blue' || finalWinner === 'red') {
                audioService.playSound('mine_win');
            }
        }
    }, [gameMode, user, username, gridSize]);

    // Auto-fill state
    const [autoFillEnabled, setAutoFillEnabled] = useState(true);
    const [isAutoFilling, setIsAutoFilling] = useState(false);
    const autoFillTimerRef = useRef<NodeJS.Timeout | null>(null);

    // Initialize/reset board
    const initBoard = useCallback((size: number) => {
        if (autoFillTimerRef.current) {
            clearTimeout(autoFillTimerRef.current);
            autoFillTimerRef.current = null;
        }
        setIsAutoFilling(false);

        const newH = Array(size + 1).fill(null).map(() => Array(size).fill(null));
        const newV = Array(size).fill(null).map(() => Array(size + 1).fill(null));
        const newB = Array(size).fill(null).map(() => Array(size).fill(null));

        setHLines(newH);
        setVLines(newV);
        setBoxes(newB);
        setBlueScore(0);
        setRedScore(0);
        setTurn('blue');
        setWinner(null);
        setIsBotThinking(false);
    }, []);

    useEffect(() => {
        return () => {
            if (autoFillTimerRef.current) clearTimeout(autoFillTimerRef.current);
        };
    }, []);

    useEffect(() => {
        incrementGamePlays('dots_and_boxes');
        initBoard(gridSize);
    }, [gridSize, initBoard]);

    // Count drawn sides for box (r, c)
    const countBoxSides = (r: number, c: number, h: (PlayerColor | null)[][], v: (PlayerColor | null)[][]): number => {
        let count = 0;
        if (h[r]?.[c]) count++;
        if (h[r + 1]?.[c]) count++;
        if (v[r]?.[c]) count++;
        if (v[r]?.[c + 1]) count++;
        return count;
    };

    // Check whether box (r, c) is orthogonally connected to at least one box already claimed by targetColor
    const isConnectedToColor = (
        r: number,
        c: number,
        b: (PlayerColor | null)[][],
        targetColor: PlayerColor,
        size: number
    ): boolean => {
        if (r > 0 && b[r - 1][c] === targetColor) return true;
        if (r < size - 1 && b[r + 1][c] === targetColor) return true;
        if (c > 0 && b[r][c - 1] === targetColor) return true;
        if (c < size - 1 && b[r][c + 1] === targetColor) return true;
        return false;
    };

    // Find the next smart line to auto-fill:
    // 1. Box must NOT be filled yet
    // 2. Box must have EXACTLY 3 sides completed (guarantees placing the line will fill the box)
    // 3. Box MUST be connected to an already filled box of the SAME color
    const findSmartAutoFillLine = (
        h: (PlayerColor | null)[][],
        v: (PlayerColor | null)[][],
        b: (PlayerColor | null)[][],
        targetColor: PlayerColor,
        size: number
    ): { type: 'h' | 'v'; r: number; c: number } | null => {
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (b[r][c] !== null) continue;
                if (countBoxSides(r, c, h, v) !== 3) continue;
                if (!isConnectedToColor(r, c, b, targetColor, size)) continue;

                // Return the single missing line that completes this box
                if (!h[r]?.[c]) return { type: 'h', r, c };
                if (!h[r + 1]?.[c]) return { type: 'h', r: r + 1, c };
                if (!v[r]?.[c]) return { type: 'v', r, c };
                if (!v[r]?.[c + 1]) return { type: 'v', r, c: c + 1 };
            }
        }
        return null;
    };

    // Check which boxes were completed by drawing a line
    const checkNewlyCompletedBoxes = (
        type: 'h' | 'v',
        r: number,
        c: number,
        h: (PlayerColor | null)[][],
        v: (PlayerColor | null)[][],
        b: (PlayerColor | null)[][]
    ): { r: number; c: number }[] => {
        const completed: { r: number; c: number }[] = [];

        if (type === 'h') {
            if (r > 0 && !b[r - 1][c] && countBoxSides(r - 1, c, h, v) === 4) {
                completed.push({ r: r - 1, c });
            }
            if (r < gridSize && !b[r][c] && countBoxSides(r, c, h, v) === 4) {
                completed.push({ r, c });
            }
        } else {
            if (c > 0 && !b[r][c - 1] && countBoxSides(r, c - 1, h, v) === 4) {
                completed.push({ r, c: c - 1 });
            }
            if (c < gridSize && !b[r][c] && countBoxSides(r, c, h, v) === 4) {
                completed.push({ r, c });
            }
        }

        return completed;
    };

    // Auto-fill chain execution
    const triggerAutoFillSequence = (
        startH: (PlayerColor | null)[][],
        startV: (PlayerColor | null)[][],
        startB: (PlayerColor | null)[][],
        curBlue: number,
        curRed: number,
        activeColor: PlayerColor
    ) => {
        setIsAutoFilling(true);

        const step = (
            cH: (PlayerColor | null)[][],
            cV: (PlayerColor | null)[][],
            cB: (PlayerColor | null)[][],
            bScore: number,
            rScore: number
        ) => {
            const nextCandidate = findSmartAutoFillLine(cH, cV, cB, activeColor, gridSize);
            if (!nextCandidate) {
                setIsAutoFilling(false);
                const total = gridSize * gridSize;
                if (bScore + rScore === total) {
                    handleGameFinish(bScore > rScore ? 'blue' : rScore > bScore ? 'red' : 'tie');
                }
                return;
            }

            const nH = cH.map(row => [...row]);
            const nV = cV.map(row => [...row]);
            const nB = cB.map(row => [...row]);

            if (nextCandidate.type === 'h') nH[nextCandidate.r][nextCandidate.c] = activeColor;
            else nV[nextCandidate.r][nextCandidate.c] = activeColor;

            audioService.playSound('piece_drop');

            const completed = checkNewlyCompletedBoxes(nextCandidate.type, nextCandidate.r, nextCandidate.c, nH, nV, nB);
            let nb = bScore;
            let nr = rScore;

            if (completed.length > 0) {
                audioService.playSound('powerup');
                for (const box of completed) {
                    nB[box.r][box.c] = activeColor;
                    if (activeColor === 'blue') nb++;
                    else nr++;
                }
            }

            setHLines(nH);
            setVLines(nV);
            setBoxes(nB);
            setBlueScore(nb);
            setRedScore(nr);

            const total = gridSize * gridSize;
            if (nb + nr === total) {
                setIsAutoFilling(false);
                handleGameFinish(nb > nr ? 'blue' : nr > nb ? 'red' : 'tie');
                return;
            }

            autoFillTimerRef.current = setTimeout(() => {
                step(nH, nV, nB, nb, nr);
            }, 120);
        };

        autoFillTimerRef.current = setTimeout(() => {
            step(startH, startV, startB, curBlue, curRed);
        }, 120);
    };

    // Make a move
    const makeMove = useCallback((type: 'h' | 'v', r: number, c: number, activeTurn: PlayerColor) => {
        if (type === 'h' && hLines[r]?.[c]) return;
        if (type === 'v' && vLines[r]?.[c]) return;

        const nextH = hLines.map(row => [...row]);
        const nextV = vLines.map(row => [...row]);
        const nextB = boxes.map(row => [...row]);

        if (type === 'h') nextH[r][c] = activeTurn;
        else nextV[r][c] = activeTurn;

        audioService.playSound('piece_drop');

        // Check for completed boxes
        const completed = checkNewlyCompletedBoxes(type, r, c, nextH, nextV, nextB);

        let newBlueScore = blueScore;
        let newRedScore = redScore;

        if (completed.length > 0) {
            audioService.playSound('powerup');
            for (const box of completed) {
                nextB[box.r][box.c] = activeTurn;
                if (activeTurn === 'blue') newBlueScore++;
                else newRedScore++;
            }
            setBlueScore(newBlueScore);
            setRedScore(newRedScore);
        }

        setHLines(nextH);
        setVLines(nextV);
        setBoxes(nextB);

        // Check if game is completed
        const totalBoxes = gridSize * gridSize;
        if (newBlueScore + newRedScore === totalBoxes) {
            handleGameFinish(newBlueScore > newRedScore ? 'blue' : newRedScore > newBlueScore ? 'red' : 'tie');
            return;
        }

        // Auto-fill logic for connected lines of boxes
        if (completed.length > 0 && autoFillEnabled && (gameMode === 'pvp' || activeTurn === 'blue')) {
            const hasAutoFillChain = findSmartAutoFillLine(nextH, nextV, nextB, activeTurn, gridSize);
            if (hasAutoFillChain) {
                triggerAutoFillSequence(nextH, nextV, nextB, newBlueScore, newRedScore, activeTurn);
                return;
            }
        }

        // Turn logic: if a box was completed, player gets another turn!
        if (completed.length === 0) {
            setTurn(prev => (prev === 'blue' ? 'red' : 'blue'));
        }
    }, [hLines, vLines, boxes, blueScore, redScore, gridSize, gameMode, autoFillEnabled]);

    // Bot AI move calculation (Bot plays Red)
    const makeBotMove = useCallback(() => {
        if (winner || turn !== 'red') return;

        setIsBotThinking(true);

        setTimeout(() => {
            interface LineMove {
                type: 'h' | 'v';
                r: number;
                c: number;
                sidesCompleted: number; // how many boxes this move would complete (0, 1, or 2)
                badMoveForUs: boolean; // would this move create a 3rd side in any box (giving it away)?
            }

            const available: LineMove[] = [];

            // Check horizontal lines
            for (let r = 0; r <= gridSize; r++) {
                for (let c = 0; c < gridSize; c++) {
                    if (!hLines[r]?.[c]) {
                        const nextH = hLines.map(row => [...row]);
                        nextH[r][c] = 'red';
                        const completes = checkNewlyCompletedBoxes('h', r, c, nextH, vLines, boxes).length;

                        let creates3rdSide = false;
                        if (r > 0 && countBoxSides(r - 1, c, nextH, vLines) === 3) creates3rdSide = true;
                        if (r < gridSize && countBoxSides(r, c, nextH, vLines) === 3) creates3rdSide = true;

                        available.push({
                            type: 'h',
                            r,
                            c,
                            sidesCompleted: completes,
                            badMoveForUs: completes === 0 && creates3rdSide
                        });
                    }
                }
            }

            // Check vertical lines
            for (let r = 0; r < gridSize; r++) {
                for (let c = 0; c <= gridSize; c++) {
                    if (!vLines[r]?.[c]) {
                        const nextV = vLines.map(row => [...row]);
                        nextV[r][c] = 'red';
                        const completes = checkNewlyCompletedBoxes('v', r, c, hLines, nextV, boxes).length;

                        let creates3rdSide = false;
                        if (c > 0 && countBoxSides(r, c - 1, hLines, nextV) === 3) creates3rdSide = true;
                        if (c < gridSize && countBoxSides(r, c, hLines, nextV) === 3) creates3rdSide = true;

                        available.push({
                            type: 'v',
                            r,
                            c,
                            sidesCompleted: completes,
                            badMoveForUs: completes === 0 && creates3rdSide
                        });
                    }
                }
            }

            if (available.length === 0) {
                setIsBotThinking(false);
                return;
            }

            // Decision priority:
            // 1. Take any move that completes a box (or 2 boxes!)
            const boxTakers = available.filter(m => m.sidesCompleted > 0);
            if (boxTakers.length > 0) {
                boxTakers.sort((a, b) => b.sidesCompleted - a.sidesCompleted);
                const choice = boxTakers[0];
                makeMove(choice.type, choice.r, choice.c, 'red');
                setIsBotThinking(false);
                return;
            }

            // 2. Take a safe move that doesn't create a 3rd side
            const safeMoves = available.filter(m => !m.badMoveForUs);
            if (safeMoves.length > 0) {
                const choice = safeMoves[Math.floor(Math.random() * safeMoves.length)];
                makeMove(choice.type, choice.r, choice.c, 'red');
                setIsBotThinking(false);
                return;
            }

            // 3. Forced move: pick any available move
            const choice = available[Math.floor(Math.random() * available.length)];
            makeMove(choice.type, choice.r, choice.c, 'red');
            setIsBotThinking(false);
        }, 300);
    }, [winner, turn, gridSize, hLines, vLines, boxes, makeMove]);

    // Trigger Bot Move
    useEffect(() => {
        if (gameMode === 'bot' && turn === 'red' && !winner && !isBotThinking) {
            makeBotMove();
        }
    }, [turn, gameMode, winner, isBotThinking, makeBotMove]);

    const handleLineClick = (type: 'h' | 'v', r: number, c: number) => {
        if (winner || isAutoFilling) return;
        if (gameMode === 'bot' && (turn === 'red' || isBotThinking)) return;
        makeMove(type, r, c, turn);
    };

    return (
        <div className="flex flex-col h-full w-full bg-[#0a0a0c] text-white font-sans select-none overflow-hidden relative">
            {/* Top Bar */}
            <div className="flex justify-between items-center w-full px-2 sm:px-4 py-1.5 sm:py-2 border-b border-neutral-800/80 bg-black/60 backdrop-blur-md shrink-0 z-20 overflow-hidden gap-1 sm:gap-2">
                <button
                    onClick={onBackToHub}
                    className="flex items-center gap-1 px-2 sm:px-3 py-1 sm:py-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 rounded-full text-xs font-bold transition-transform active:scale-95 shadow-md whitespace-nowrap shrink-0"
                    title="Back to Hub"
                >
                    <span>⬅️</span>
                    <span className="hidden min-[380px]:inline">Hub</span>
                </button>

                {/* Grid Size Selector */}
                <div className="flex items-center gap-0.5 sm:gap-1 bg-neutral-900/90 border border-neutral-800 p-0.5 sm:p-1 rounded-full shrink-0">
                    {[4, 5, 6].map(size => (
                        <button
                            key={size}
                            onClick={() => {
                                if (size !== gridSize) {
                                    setStreak(0);
                                }
                                setGridSize(size);
                                initBoard(size);
                            }}
                            className={`px-1.5 sm:px-3 py-0.5 sm:py-1 rounded-full text-[9px] sm:text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                                gridSize === size
                                    ? 'bg-amber-500 text-black shadow-md'
                                    : 'text-neutral-400 hover:text-white'
                            }`}
                        >
                            {size}x{size}
                        </button>
                    ))}
                </div>

                {/* Auto-Fill Toggle, Mode Selector & Reset */}
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                    <button
                        onClick={() => setAutoFillEnabled(prev => !prev)}
                        className={`px-1.5 sm:px-2.5 py-1 sm:py-1.5 rounded-xl border text-[9px] sm:text-xs font-bold transition-all flex items-center gap-1 shadow-sm whitespace-nowrap shrink-0 cursor-pointer ${
                            autoFillEnabled
                                ? 'bg-sky-500/20 border-sky-400/80 text-sky-300 shadow-[0_0_10px_rgba(56,189,248,0.25)]'
                                : 'bg-neutral-900 hover:bg-neutral-800 border-neutral-700 text-neutral-400'
                        }`}
                        title="Automatically fill connected boxes in a chain"
                    >
                        <span>⚡</span>
                        <span className="hidden md:inline">Auto-Fill:</span>
                        <span className={autoFillEnabled ? 'text-sky-400 font-black' : 'text-neutral-500'}>
                            {autoFillEnabled ? 'ON' : 'OFF'}
                        </span>
                    </button>

                    <button
                        onClick={() => {
                            const nextM = gameMode === 'bot' ? 'pvp' : 'bot';
                            setGameMode(nextM);
                            initBoard(gridSize);
                        }}
                        className="px-1.5 sm:px-2.5 py-1 sm:py-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 rounded-xl text-[9px] sm:text-xs font-bold transition-transform active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
                        title={gameMode === 'bot' ? 'Playing vs Bot' : 'Playing 2-Player'}
                    >
                        <span className="hidden min-[480px]:inline">{gameMode === 'bot' ? '🤖 vs Bot' : '👥 2-Player'}</span>
                        <span className="min-[480px]:hidden">{gameMode === 'bot' ? '🤖 Bot' : '👥 PvP'}</span>
                    </button>
                    <button
                        onClick={() => initBoard(gridSize)}
                        className="px-2 py-1 sm:px-2.5 sm:py-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 rounded-xl text-xs font-bold transition-transform active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
                        title="Restart Game"
                    >
                        🔄
                    </button>
                    {isMobile && (
                        <MobileLeaderboardButton
                            hidden={!winner}
                            onClick={() => setShowMobileLeaderboard(true)}
                        />
                    )}
                </div>
            </div>

            <div className="flex-1 w-full relative overflow-hidden flex flex-row min-h-0">
                {/* Main Content Area */}
                <div className="flex-1 flex flex-col md:flex-row items-center justify-center p-2 sm:p-4 gap-2 md:gap-8 overflow-hidden min-h-0 min-w-0">
                
                {/* Score & Turn Banner (Responsive layout) */}
                <div className="flex md:flex-col items-center justify-between md:justify-center gap-3 w-full md:w-52 shrink-0 bg-neutral-900/70 border border-neutral-800/80 px-3.5 py-2 md:py-4 rounded-2xl shadow-lg">
                    {/* Blue Player Card (Your Lines) */}
                    <div className={`flex items-center gap-2.5 p-2 rounded-xl border transition-all flex-1 md:w-full ${turn === 'blue' && !winner ? 'border-sky-500 bg-sky-500/15 shadow-md scale-[1.02]' : 'border-transparent'}`}>
                        <div className="w-8 h-8 rounded-full bg-sky-600 border-2 border-sky-300 flex items-center justify-center font-bold text-sm shadow-md">
                            🔵
                        </div>
                        <div className="min-w-0">
                            <div className="text-[11px] sm:text-xs font-bold text-sky-300 truncate">You (Blue)</div>
                            <div className="text-base sm:text-xl font-black font-mono text-white">{blueScore} pts</div>
                        </div>
                    </div>

                    <div className="hidden md:block text-neutral-600 font-bold text-xs uppercase tracking-widest text-center">VS</div>

                    {/* Auto-Filling In Progress Indicator */}
                    {isAutoFilling && (
                        <div className="w-full text-center px-2 py-1 bg-sky-500/20 border border-sky-400/50 rounded-lg text-[10px] text-sky-300 font-bold animate-pulse flex items-center justify-center gap-1 shadow-sm">
                            <span>⚡</span>
                            <span>Auto-Filling Chain...</span>
                        </div>
                    )}

                    {/* Red Bot / Player 2 Card (Bot Lines) */}
                    <div className={`flex items-center gap-2.5 p-2 rounded-xl border transition-all flex-1 md:w-full ${turn === 'red' && !winner ? 'border-rose-500 bg-rose-500/15 shadow-md scale-[1.02]' : 'border-transparent'}`}>
                        <div className="w-8 h-8 rounded-full bg-rose-600 border-2 border-rose-300 flex items-center justify-center font-bold text-sm shadow-md">
                            {gameMode === 'bot' ? '🤖' : '🔴'}
                        </div>
                        <div className="min-w-0">
                            <div className="text-[11px] sm:text-xs font-bold text-rose-300 flex items-center gap-1 truncate">
                                <span>{gameMode === 'bot' ? 'Bot (Red)' : 'P2 (Red)'}</span>
                                {isBotThinking && <span className="w-1.5 h-1.5 bg-rose-400 rounded-full animate-ping" />}
                            </div>
                            <div className="text-base sm:text-xl font-black font-mono text-white">{redScore} pts</div>
                        </div>
                    </div>
                </div>

                {/* Dots and Boxes Interactive Board Container with Stable Aspect-Ratio Responsive Sizing */}
                <div className="flex-1 min-h-0 w-full flex items-center justify-center p-2 sm:p-4">
                    <div 
                        className="aspect-square w-full max-w-[min(100%,calc(100vh-140px),540px)] max-h-[min(100%,calc(100vh-140px),540px)] relative flex items-center justify-center p-2 sm:p-4 bg-neutral-900 border-2 sm:border-4 border-neutral-800 rounded-2xl shadow-2xl overflow-hidden"
                    >
                        <svg
                            className="w-full h-full block select-none touch-manipulation"
                            viewBox={`-20 -20 ${(gridSize * 100) + 40} ${(gridSize * 100) + 40}`}
                        >
                            {/* 1. Claimed Box Fills: Smooth colored rounded tiles */}
                            {boxes.map((row, r) =>
                                row.map((owner, c) => {
                                    if (!owner) return null;
                                    return (
                                        <rect
                                            key={`box-${r}-${c}`}
                                            x={c * 100 + 7}
                                            y={r * 100 + 7}
                                            width={86}
                                            height={86}
                                            rx={12}
                                            fill={owner === 'blue' ? '#0284c7' : '#e11d48'}
                                            fillOpacity={0.88}
                                            stroke={owner === 'blue' ? '#38bdf8' : '#fb7185'}
                                            strokeWidth={2}
                                            className="transition-all duration-300 ease-out"
                                        />
                                    );
                                })
                            )}

                            {/* 2. Horizontal Lines */}
                            {hLines.map((row, r) =>
                                row.map((lineOwner, c) => {
                                    const isDrawn = lineOwner !== null;
                                    return (
                                        <g key={`h-${r}-${c}`}>
                                            {/* Visible Line */}
                                            <line
                                                x1={c * 100 + 8}
                                                y1={r * 100}
                                                x2={(c + 1) * 100 - 8}
                                                y2={r * 100}
                                                stroke={
                                                    lineOwner === 'blue'
                                                        ? '#38bdf8'
                                                        : lineOwner === 'red'
                                                        ? '#f43f5e'
                                                        : 'rgba(255, 255, 255, 0.16)'
                                                }
                                                strokeWidth={isDrawn ? 7.5 : 3.5}
                                                strokeLinecap="round"
                                                className="pointer-events-none transition-all duration-150"
                                            />
                                            {/* Large Transparent Hit Area for Touch & Mouse */}
                                            <rect
                                                x={c * 100}
                                                y={r * 100 - 20}
                                                width={100}
                                                height={40}
                                                fill="transparent"
                                                className={`cursor-pointer ${!isDrawn ? 'hover:opacity-75 active:opacity-50' : ''}`}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleLineClick('h', r, c);
                                                }}
                                                onTouchEnd={(e) => {
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                    handleLineClick('h', r, c);
                                                }}
                                            />
                                        </g>
                                    );
                                })
                            )}

                            {/* 3. Vertical Lines */}
                            {vLines.map((row, r) =>
                                row.map((lineOwner, c) => {
                                    const isDrawn = lineOwner !== null;
                                    return (
                                        <g key={`v-${r}-${c}`}>
                                            {/* Visible Line */}
                                            <line
                                                x1={c * 100}
                                                y1={r * 100 + 8}
                                                x2={c * 100}
                                                y2={(r + 1) * 100 - 8}
                                                stroke={
                                                    lineOwner === 'blue'
                                                        ? '#38bdf8'
                                                        : lineOwner === 'red'
                                                        ? '#f43f5e'
                                                        : 'rgba(255, 255, 255, 0.16)'
                                                }
                                                strokeWidth={isDrawn ? 7.5 : 3.5}
                                                strokeLinecap="round"
                                                className="pointer-events-none transition-all duration-150"
                                            />
                                            {/* Large Transparent Hit Area for Touch & Mouse */}
                                            <rect
                                                x={c * 100 - 20}
                                                y={r * 100}
                                                width={40}
                                                height={100}
                                                fill="transparent"
                                                className={`cursor-pointer ${!isDrawn ? 'hover:opacity-75 active:opacity-50' : ''}`}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleLineClick('v', r, c);
                                                }}
                                                onTouchEnd={(e) => {
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                    handleLineClick('v', r, c);
                                                }}
                                            />
                                        </g>
                                    );
                                })
                            )}

                            {/* 4. Grid Intersection Dots */}
                            {Array.from({ length: gridSize + 1 }).map((_, r) =>
                                Array.from({ length: gridSize + 1 }).map((_, c) => (
                                    <circle
                                        key={`dot-${r}-${c}`}
                                        cx={c * 100}
                                        cy={r * 100}
                                        r={6.5}
                                        fill="#fbbf24"
                                        stroke="#0f172a"
                                        strokeWidth={2.5}
                                        className="pointer-events-none"
                                    />
                                ))
                            )}
                        </svg>

                        {/* Game Over Screen Modal */}
                        {winner && (
                            <div className="absolute inset-0 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center animate-fade-in rounded-2xl z-30">
                                <div className="text-5xl mb-2">
                                    {winner === 'blue' ? '🏆' : winner === 'red' ? '🤖' : '🤝'}
                                </div>
                                <h2 className="text-2xl sm:text-3xl font-black mb-1 font-mono text-amber-400">
                                    {winner === 'blue'
                                        ? 'BLUE WINS!'
                                        : winner === 'red'
                                        ? (gameMode === 'bot' ? 'BOT WINS!' : 'RED WINS!')
                                        : 'TIE GAME!'}
                                </h2>
                                <p className="text-sm text-neutral-300 mb-6">
                                    Final Score: Blue {blueScore} - {redScore} Red
                                </p>

                                <button
                                    onClick={() => initBoard(gridSize)}
                                    className="px-6 py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black font-black text-sm uppercase tracking-wider rounded-xl shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                                >
                                    Play Again 🔄
                                </button>
                            </div>
                        )}
                    </div>
                </div>
                </div>

                <GameLeaderboardSidebar
                    mode={`dots_and_boxes-${gridSize}`}
                    allowedModes={['dots_and_boxes-4', 'dots_and_boxes-5', 'dots_and_boxes-6']}
                    tabLabels={{
                        'dots_and_boxes-4': '4×4',
                        'dots_and_boxes-5': '5×5',
                        'dots_and_boxes-6': '6×6'
                    }}
                    title="Box Masters"
                    scoreLabel="STREAK"
                    storageKey="dots_and_boxes_leaderboard_collapsed"
                    isMobile={isMobile}
                    showMobileLeaderboard={showMobileLeaderboard}
                    onCloseMobileLeaderboard={() => setShowMobileLeaderboard(false)}
                    isPlaying={!winner}
                />
            </div>
        </div>
    );
}
