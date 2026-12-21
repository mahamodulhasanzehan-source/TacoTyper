import React, { useState, useEffect, useCallback } from 'react';
import { User, incrementGamePlays, saveLeaderboardScore } from '../../services/firebase';
import { audioService } from '../../services/audioService';
import { isMobileDevice } from '../../utils/device';
import { GameLeaderboardSidebar, MobileLeaderboardButton } from '../shared/GameLeaderboardSidebar';

interface AngleGameProps {
    user: User;
    onBackToHub: () => void;
    username?: string | null;
    onUpdateUsername: (name: string) => void;
    onLogout: () => void;
}

export default function AngleGame({ user, onBackToHub, username }: AngleGameProps) {
    const [targetAngle, setTargetAngle] = useState(0);
    const [guess, setGuess] = useState('');
    const [feedback, setFeedback] = useState<{ message: string, color: string, arrow: string } | null>(null);
    const [gameOver, setGameOver] = useState(false);
    const [lastDiff, setLastDiff] = useState<number | null>(null);
    const [streak, setStreak] = useState(0);
    const [previousGuesses, setPreviousGuesses] = useState<number[]>([]);
    const [isWon, setIsWon] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [showMobileLeaderboard, setShowMobileLeaderboard] = useState(false);
    
    useEffect(() => {
        setIsMobile(isMobileDevice());
        const handleResize = () => setIsMobile(isMobileDevice());
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const displayableName = username || user.displayName || 'Angler';

    const startNewGame = useCallback(() => {
        const angle = Math.floor(Math.random() * 360);
        setTargetAngle(angle);
        setGuess('');
        setFeedback(null);
        setGameOver(false);
        setIsWon(false);
        setLastDiff(null);
        setPreviousGuesses([]);
        incrementGamePlays('angle');
    }, []);

    useEffect(() => {
        startNewGame();
    }, [startNewGame]);

    const handleGuess = useCallback(async (forcedGuess?: number) => {
        if (gameOver) return;

        let numGuess = forcedGuess !== undefined ? forcedGuess : parseInt(guess, 10);
        if (isNaN(numGuess) || numGuess < 0 || numGuess > 360) {
            audioService.playSound('wrong_answer');
            setFeedback({ message: 'Enter a valid angle (0-360°)', color: '#f59e0b', arrow: '' });
            return;
        }
        
        if (numGuess === 360) numGuess = 0;
        const actualTarget = targetAngle === 360 ? 0 : targetAngle;

        let diff = Math.abs(actualTarget - numGuess);
        if (diff > 180) {
            diff = 360 - diff;
        }

        const newGuesses = [...previousGuesses, numGuess];
        setPreviousGuesses(newGuesses);
        
        if (diff === 0) {
            audioService.playSound('correct_answer');
            setFeedback({ message: 'Bullseye! Perfect! 🎯', color: '#10b981', arrow: '🎯' });
            setGameOver(true);
            setIsWon(true);
            const newStreak = streak + 1;
            setStreak(newStreak);

            await saveLeaderboardScore(
                user,
                displayableName,
                newStreak,
                'Angle Sniper',
                { mistakes: newGuesses.length - 1, timeTaken: 0, ingredientsMissed: 0, rottenWordsTyped: 0, totalScore: newStreak * 100, levelReached: newStreak },
                'angle'
            );
        } else {
            let tempMsg = '';
            let color = '#fff';
            
            if (lastDiff !== null) {
                if (diff < lastDiff) {
                    audioService.playSound('tile_click');
                    tempMsg = 'Hotter! 🔥';
                    color = '#ef4444';
                } else if (diff > lastDiff) {
                    audioService.playSound('button_click');
                    tempMsg = 'Colder! ❄️';
                    color = '#38bdf8';
                } else {
                    tempMsg = 'Same distance.';
                    color = '#9ca3af';
                }
            } else {
                if (diff <= 10) { tempMsg = 'Boiling Hot! 🔥'; color = '#ef4444'; }
                else if (diff <= 35) { tempMsg = 'Warm! ☀️'; color = '#f59e0b'; }
                else { tempMsg = 'Cold! ❄️'; color = '#38bdf8'; }
            }

            let antiClockwiseDiff = actualTarget - numGuess;
            if (antiClockwiseDiff < 0) antiClockwiseDiff += 360;
            
            const arrow = antiClockwiseDiff <= 180 ? '↺ Rotate Anti-Clockwise' : '↻ Rotate Clockwise';

            setFeedback({ message: tempMsg, color, arrow });
            setLastDiff(diff);

            if (newGuesses.length >= 6) {
                audioService.playSound('wrong_answer');
                setGameOver(true);
                setIsWon(false);
                setFeedback({ message: `Detonated! The angle was ${actualTarget}°`, color: '#ef4444', arrow: '' });
                setStreak(0);
            }
        }
        setGuess('');
    }, [gameOver, guess, targetAngle, previousGuesses, lastDiff, streak, user, displayableName]);

    const handleKeypadClick = useCallback((num: string) => {
        if (gameOver) return;
        audioService.playSound('button_click');
        if (num === 'DEL') {
            setGuess(prev => prev.slice(0, -1));
        } else if (num === 'ENTER') {
            handleGuess();
        } else {
            setGuess(prev => {
                const newVal = prev + num;
                if (parseInt(newVal, 10) > 360) return prev;
                return newVal;
            });
        }
    }, [gameOver, handleGuess]);

    // Handle touch/click on dial to set angle directly
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (gameOver) return;
            if (e.key >= '0' && e.key <= '9') {
                handleKeypadClick(e.key);
            } else if (e.key === 'Backspace') {
                handleKeypadClick('DEL');
            } else if (e.key === 'Enter') {
                handleKeypadClick('ENTER');
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleKeypadClick, gameOver]);

    return (
        <div className="w-full h-screen flex flex-row overflow-hidden bg-[#050508]">
            <div className="flex-1 h-full flex flex-col items-center justify-between relative overflow-hidden p-2 sm:p-3 select-none font-sans min-w-0">
                <div className="absolute inset-0 opacity-15 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 10% 20%, #d946ef 2px, transparent 2px)', backgroundSize: '70px 70px' }}></div>

                {/* Top Bar - Compact Header */}
                <div className="flex justify-between items-center w-full max-w-2xl shrink-0 h-10 mb-1 z-10 gap-1 sm:gap-2">
                    <button 
                        onClick={() => {
                            audioService.playSound('button_click');
                            onBackToHub();
                        }} 
                        className="flex items-center gap-1 px-2 sm:px-2.5 py-1 bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        title="Back to Hub"
                    >
                        <span>⬅️</span>
                        <span className="hidden min-[380px]:inline">Hub</span>
                    </button>

                    <div className="flex flex-col items-center min-w-0">
                        <h1 className="text-xs sm:text-base md:text-lg font-black text-transparent bg-clip-text bg-gradient-to-r from-fuchsia-400 to-purple-500 tracking-wide whitespace-nowrap truncate">
                            <span className="hidden sm:inline">ANGLE ESTIMATE</span>
                            <span className="sm:hidden">ANGLE</span>
                        </h1>
                    </div>

                    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                        <div className="text-[11px] sm:text-xs font-bold text-neutral-400 bg-neutral-900 px-1.5 sm:px-2 py-0.5 rounded-lg border border-neutral-800 whitespace-nowrap shrink-0">
                            🔥 <span className="text-amber-400 font-mono">{streak}</span>
                        </div>
                        {isMobile && (
                            <MobileLeaderboardButton
                                hidden={!gameOver}
                                onClick={() => setShowMobileLeaderboard(true)}
                            />
                        )}
                    </div>
                </div>

                {/* Middle Section: Responsive Protractor Dial & Feedback */}
                <div className="flex-1 flex flex-col items-center justify-center w-full max-w-2xl my-auto py-1 z-10 min-h-0">
                    {/* Protractor Dial: Scaled dynamically to viewport height */}
                    <div 
                        className="relative w-[min(42vh,72vw,340px)] h-[min(42vh,72vw,340px)] bg-neutral-900/90 rounded-full border-4 border-neutral-700 flex items-center justify-center shadow-2xl transition-all mb-2 shrink-0"
                    >
                        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100">
                            {/* Reference Base Line (0 deg) */}
                            <line x1="50" y1="50" x2="95" y2="50" stroke="#737373" strokeWidth="2.5" strokeLinecap="round" />
                            
                            {/* Arc fill (anti-clockwise) */}
                            <circle 
                                cx="50" cy="50" r="18" 
                                fill="none" stroke="#d946ef" strokeWidth="4" strokeOpacity="0.4"
                                strokeDasharray={2 * Math.PI * 18}
                                strokeDashoffset={2 * Math.PI * 18 * (1 - targetAngle / 360)}
                                style={{ transform: 'scaleY(-1)', transformOrigin: '50px 50px' }}
                                className="transition-all duration-700 ease-out"
                            />

                            {/* Previous Guesses (shown only after submit, anti-clockwise) */}
                            {previousGuesses.map((g, i) => (
                                <line 
                                    key={i}
                                    x1="50" y1="50" 
                                    x2="95" y2="50" 
                                    stroke="#737373" strokeWidth="1.5" strokeDasharray="2,2"
                                    style={{ transform: `rotate(${-g}deg)`, transformOrigin: '50px 50px' }}
                                />
                            ))}
                            
                            {/* Target Angle Line (anti-clockwise) */}
                            <line 
                                x1="50" y1="50" 
                                x2="95" y2="50" 
                                stroke="#d946ef" strokeWidth="3" strokeLinecap="round"
                                className="transition-all duration-700 ease-out shadow-[0_0_10px_rgba(217,70,239,0.8)]"
                                style={{ transform: `rotate(${-targetAngle}deg)`, transformOrigin: '50px 50px' }}
                            />

                            {/* Center Hub */}
                            <circle cx="50" cy="50" r="4" fill="#ffffff" />
                        </svg>
                    </div>

                    {/* Status & Input Display */}
                    <div className="flex flex-col items-center w-full shrink-0">
                        <div className="text-[10px] sm:text-[11px] text-neutral-400 font-bold mb-0.5">
                            Attempts remaining: <span className="text-amber-400 font-mono text-xs sm:text-sm">{6 - previousGuesses.length}</span>
                        </div>

                        <div className="flex items-center gap-2 mb-1">
                            <div className="w-20 sm:w-24 px-2 py-0.5 text-center text-lg sm:text-xl font-mono font-black bg-neutral-950 border border-neutral-700 rounded-lg text-white flex items-center justify-center shadow-inner">
                                {guess || '0'}°
                            </div>
                        </div>

                        <div className="flex flex-col items-center text-center min-h-[22px]">
                            {feedback && (
                                <div className="animate-fade-in flex flex-col items-center">
                                    <span className="text-xs font-black" style={{ color: feedback.color }}>{feedback.message}</span>
                                    {feedback.arrow && <span className="text-[10px] font-bold text-neutral-300">{feedback.arrow}</span>}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Bottom Keypad - Sized to always remain on-screen with Delete|0|Submit row fully visible */}
                <div className="w-full max-w-[270px] shrink-0 pb-1 z-10 flex flex-col items-center">
                    {!gameOver && (
                        <div className="grid grid-cols-3 gap-1 w-full">
                            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'DEL', '0', 'ENTER'].map((key) => (
                                <button
                                    key={key}
                                    onClick={() => handleKeypadClick(key)}
                                    className={`h-8 sm:h-9 md:h-9.5 rounded-lg font-black text-xs sm:text-sm flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                                        key === 'ENTER' 
                                            ? 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white shadow-md' 
                                            : key === 'DEL'
                                            ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700'
                                            : 'bg-neutral-900 hover:bg-neutral-800 text-white border border-neutral-800'
                                    }`}
                                >
                                    {key === 'DEL' ? '⌫ DEL' : key === 'ENTER' ? 'SUBMIT' : key}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

            {/* Result Modal */}
            {gameOver && (
                <div className="fixed inset-0 bg-black/85 flex items-center justify-center z-50 p-4 animate-fade-in">
                    <div className={`bg-neutral-900 border-2 ${isWon ? 'border-emerald-500' : 'border-fuchsia-500'} rounded-2xl p-6 max-w-xs w-full flex flex-col items-center text-center shadow-2xl`}>
                        <div className="text-5xl mb-3">{isWon ? '🎯' : '📐'}</div>
                        <h3 className={`text-xl font-black mb-2 ${isWon ? 'text-emerald-400' : 'text-fuchsia-400'}`}>
                            {isWon ? 'BULLSEYE!' : 'ROUND OVER'}
                        </h3>
                        
                        <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-800 w-full mb-4">
                            <p className="text-neutral-400 text-xs font-bold mb-1">Target Angle</p>
                            <div className="text-3xl font-black text-fuchsia-400 font-mono">{targetAngle}°</div>
                        </div>

                        <div className="flex gap-3 w-full">
                            <button 
                                onClick={() => {
                                    audioService.playSound('button_click');
                                    onBackToHub();
                                }}
                                className="flex-1 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white font-bold rounded-xl text-xs transition-colors"
                            >
                                Hub
                            </button>
                            <button 
                                onClick={() => {
                                    audioService.playSound('button_click');
                                    startNewGame();
                                }}
                                className="flex-1 py-2.5 bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-black rounded-xl text-xs transition-transform active:scale-95 shadow-lg"
                            >
                                Next Angle
                            </button>
                        </div>
                    </div>
                </div>
            )}
            </div>

            <GameLeaderboardSidebar
                mode="angle"
                title="Angle Masters"
                scoreLabel="STREAK"
                storageKey="angle_leaderboard_collapsed"
                isMobile={isMobile}
                showMobileLeaderboard={showMobileLeaderboard}
                onCloseMobileLeaderboard={() => setShowMobileLeaderboard(false)}
                isPlaying={!gameOver}
            />
        </div>
    );
}
