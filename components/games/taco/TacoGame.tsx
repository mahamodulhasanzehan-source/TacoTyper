import React, { useState, useEffect, useRef, useCallback } from 'react';
import { COLORS, COMBO_FIESTA, COMBO_SPICY } from '../../../constants';
import {
  GameScreen,
  GameMode,
  WordEntity,
  StreakState,
  InfiniteConfig,
  UniversalConfig,
  SessionStats,
} from '../../../types';
import { audioService } from '../../../services/audioService';
import { aiService } from '../../../services/aiService';
import { getDeterministicSpeedText } from '../../../services/tacoEngine';
import {
  saveGameStats,
  saveSpeedTestStats,
  saveUsername,
  saveLeaderboardScore,
  incrementGamePlays,
} from '../../../services/firebase';
import type { User } from '../../../services/firebase';
import { isMobileDevice } from '../../../utils/device';
import { LeaderboardWidget } from '../../shared/LeaderboardWidget';
import WordComponent from './WordComponent';
import TypingSpeedGame from './TypingSpeedGame';
import TypewriterGame from './TypewriterGame';
import { spawnRunnerWord } from './runnerEngine';
import { StartScreen } from './StartScreen';
import { GameOverScreen } from './GameOverScreen';
import { SpeedResultScreen } from './SpeedResultScreen';
import {
  PauseScreen,
  InfoModal,
  UsernameScreen,
  ExitConfirmScreen,
  GeneratingModal,
} from './TacoModals';

export interface TacoGameProps {
  user: User;
  onLogout: () => void;
  customUsername?: string | null;
  onUpdateUsername?: (name: string) => void;
  onBackToHub: () => void;
  initialScreen?: GameScreen;
  onScreenChange?: (screen: GameScreen) => void;
}

export default function TacoGame({
  user,
  onLogout,
  customUsername: initialUsername,
  onUpdateUsername,
  onBackToHub,
  initialScreen = 'start',
  onScreenChange
}: TacoGameProps) {
  const [screen, setScreenState] = useState<GameScreen>(initialScreen === 'hub' ? 'start' : initialScreen);
  const [gameMode, setGameMode] = useState<GameMode>(
    initialScreen === 'playing'
      ? 'universal'
      : initialScreen === 'typewriter-playing'
      ? 'typewriter'
      : 'speed-test'
  );
  
  const [score, setScore] = useState(0); 
  const [sessionHighScore, setSessionHighScore] = useState(0);
  const [showHighScoreAlert, setShowHighScoreAlert] = useState(false);
  
  const [lives, setLives] = useState(3);
  const [fallingWords, setFallingWords] = useState<WordEntity[]>([]);
  const [activeWordId, setActiveWordId] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);
  const [streakState, setStreakState] = useState<StreakState>('normal');
  const [shake, setShake] = useState(false);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [infoModalText, setInfoModalText] = useState('');
  const [customUsername, setCustomUsername] = useState<string | null>(initialUsername || null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const [gameDimensions, setGameDimensions] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [isMobile, setIsMobile] = useState(false);
  const hiddenInputRef = useRef<HTMLInputElement>(null);

  const [isLeaderboardCollapsed, setIsLeaderboardCollapsed] = useState(() => {
    return localStorage.getItem('taco_leaderboard_collapsed') !== 'false';
  });
  const [showMobileLeaderboard, setShowMobileLeaderboard] = useState(false);

  const [speedTestText, setSpeedTestText] = useState('');
  const [speedTestRunId, setSpeedTestRunId] = useState(0);
  const [typewriterRunId, setTypewriterRunId] = useState(0);
  const [speedTestResult, setSpeedTestResult] = useState<{wpm: number, cpm: number, accuracy: number, comment: string} | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);

  const [isCalculatingScore, setIsCalculatingScore] = useState(false);
  const [finalAiScore, setFinalAiScore] = useState<number | undefined>(undefined);
  const [finalAiTitle, setFinalAiTitle] = useState<string | undefined>(undefined);

  const [popups, setPopups] = useState<Array<{ id: string, x: number, y: number, text: string, color: string }>>([]);
  const [sparkles, setSparkles] = useState<Array<{ id: string, x: number, y: number, tx: string, ty: string, color: string }>>([]);

  const speedTestBootingRef = useRef(false);
  const runnerBootedRef = useRef(false);

  const clearRunnerWords = useCallback(() => {
    stateRef.current.fallingWords = [];
    stateRef.current.activeWordId = null;
    setFallingWords([]);
    setActiveWordId(null);
  }, []);

  const setScreen = useCallback((scr: GameScreen) => {
    if (scr !== 'speed-test-playing' && scr !== 'paused') {
      setSpeedTestText('');
    }
    if (scr === 'start' || scr === 'speed-test-playing' || scr === 'typewriter-playing' || scr === 'game-over') {
      clearRunnerWords();
    }
    setScreenState(scr);
    if (onScreenChange) onScreenChange(scr);
  }, [clearRunnerWords, onScreenChange]);

  useEffect(() => {
    if (initialUsername !== undefined) {
      setCustomUsername(initialUsername);
    }
  }, [initialUsername]);

  useEffect(() => {
    if (initialScreen && initialScreen !== 'hub' && initialScreen !== screen) {
      if (initialScreen !== 'speed-test-playing' && initialScreen !== 'paused') {
        setSpeedTestText('');
      }
      if (initialScreen === 'typewriter-playing') {
        setGameMode('typewriter');
      } else if (initialScreen === 'playing') {
        setGameMode('universal');
      } else if (initialScreen === 'speed-test-playing') {
        setGameMode('speed-test');
      }
      setScreenState(initialScreen);
    }
  }, [initialScreen]);

  const stateRef = useRef({
    fallingWords: [] as WordEntity[],
    activeWordId: null as string | null,
    score: 0,
    lives: 3,
    gameMode: 'speed-test' as GameMode,
    screen: 'start' as GameScreen,
    streak: 0,
    streakState: 'normal' as StreakState,
    consecutivePerfectWords: 0,
    recentWords: [] as string[],
    infiniteConfig: { speedMult: 1.0, difficultyIncrease: 1.1, wordsTyped: 0 } as InfiniteConfig,
    universalConfig: { wordCount: 0, maxWordLength: 5, forcedWordsLeft: 0 } as UniversalConfig,
    lastTime: 0,
    spawnTimer: 0,
    stats: {
        mistakes: 0,
        timeTaken: 0, 
        ingredientsMissed: 0,
        rottenWordsTyped: 0,
        totalScore: 0,
        levelReached: 1
    } as SessionStats,
    levelStartTime: 0,
    gameHeight: window.innerHeight
  });

  useEffect(() => {
    setIsMobile(isMobileDevice());
  }, []);

  useEffect(() => {
    const handleResize = () => {
      const currentHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      const currentWidth = window.visualViewport ? window.visualViewport.width : window.innerWidth;
      setGameDimensions({ width: currentWidth, height: currentHeight });
      stateRef.current.gameHeight = currentHeight;
      setIsMobile(isMobileDevice());
    };

    window.addEventListener('resize', handleResize);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleResize);
    }
    handleResize();

    return () => {
      window.removeEventListener('resize', handleResize);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleResize);
      }
    };
  }, []);

  useEffect(() => {
    if (screen === 'playing' && isMobile) {
      const focusInterval = setInterval(() => {
        if (hiddenInputRef.current && document.activeElement !== hiddenInputRef.current) {
          hiddenInputRef.current.focus();
        }
      }, 500);
      return () => clearInterval(focusInterval);
    }
  }, [screen, isMobile]);

  useEffect(() => {
    stateRef.current.screen = screen;
    stateRef.current.gameMode = gameMode;
  }, [screen, gameMode]);

  const requestRef = useRef<number>(0);

  const addPopup = (x: number, y: number, text: string, color: string) => {
    const id = Math.random().toString(36).substr(2, 9);
    setPopups(prev => [...prev, { id, x, y, text, color }]);
    setTimeout(() => setPopups(prev => prev.filter(p => p.id !== id)), 800);
  };

  const addSparkles = (x: number, y: number, color: string, count = 5) => {
    const newSparkles = Array.from({length: count}).map(() => ({
      id: Math.random().toString(36).substr(2, 9),
      x, y, color,
      tx: `${(Math.random() - 0.5) * 120}px`,
      ty: `${(Math.random() - 0.5) * 120}px`
    }));
    setSparkles(prev => [...prev, ...newSparkles]);
    setTimeout(() => {
      const ids = newSparkles.map(s => s.id);
      setSparkles(prev => prev.filter(s => !ids.includes(s.id)));
    }, 500);
  };

  const generateWord = useCallback((): WordEntity | null => {
    const state = stateRef.current;
    const ctx = {
      fallingWords: state.fallingWords,
      consecutivePerfectWords: state.consecutivePerfectWords,
      recentWords: state.recentWords,
      speedMult: state.infiniteConfig.speedMult,
      universalConfig: state.universalConfig,
    };
    const word = spawnRunnerWord(ctx);
    state.consecutivePerfectWords = ctx.consecutivePerfectWords;
    return word;
  }, []);

  const update = useCallback((time: number) => {
    const state = stateRef.current;
    if (state.screen !== 'playing') {
      state.lastTime = time;
      requestRef.current = requestAnimationFrame(update);
      return;
    }

    if (!state.lastTime) state.lastTime = time;
    const delta = (time - state.lastTime) / 1000;

    const spawnInterval = Math.max(700, 1900 / state.infiniteConfig.speedMult);

    if (time - state.spawnTimer > spawnInterval) {
      const newWord = generateWord();
      if (newWord) {
        state.fallingWords.push(newWord);
        setFallingWords([...state.fallingWords]);
        state.spawnTimer = time;
      }
    }

    let livesChanged = false;
    let activeReset = false;
    let streakReset = false;

    const height = state.gameHeight;
    const minVerticalGap = window.innerWidth < 768 ? 42 : 50;
    const nextWords: WordEntity[] = [];
    let prevNextY: number | null = null;

    state.fallingWords.forEach(w => {
      let nextY = w.y + (w.speed * 60 * delta);
      if (prevNextY !== null) {
        const maxAllowedY = prevNextY - minVerticalGap;
        if (nextY > maxAllowedY) {
          nextY = Math.max(w.y, maxAllowedY);
        }
      }
      if (nextY >= height - 80) {
        if (w.type === 'normal') {
          state.lives--;
          state.streak = 0;
          state.streakState = 'normal';
          state.stats.ingredientsMissed++;
          addPopup(w.x, height - 100, "MISSED!", COLORS.accent);
          audioService.playSound('rotten_penalty');
          livesChanged = true;
          streakReset = true;
        }

        if (w.id === state.activeWordId) {
          state.activeWordId = null;
          activeReset = true;
        }
      } else {
        nextWords.push({ ...w, y: nextY });
        prevNextY = nextY;
      }
    });

    state.fallingWords = nextWords;
    setFallingWords(nextWords);

    if (livesChanged) {
      setLives(state.lives);
      triggerShake();
      if (state.lives <= 0) {
        gameOver("You dropped a word!");
        return;
      }
    }
    if (activeReset) setActiveWordId(null);
    if (streakReset) {
      setStreak(0);
      setStreakState('normal');
    }

    state.lastTime = time;
    requestRef.current = requestAnimationFrame(update);
  }, [generateWord]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(update);
    return () => cancelAnimationFrame(requestRef.current!);
  }, [update]);

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  };

  const startRunner = useCallback(() => {
    incrementGamePlays('taco_typer');
    runnerBootedRef.current = true;

    setScore(0);
    setLives(3);
    setStreak(0);
    setStreakState('normal');
    setGameMode('universal');
    setFallingWords([]);
    setActiveWordId(null);
    setScreen('playing');
    setPopups([]);
    setSparkles([]);
    setFinalAiScore(undefined);
    setFinalAiTitle(undefined);
    setIsCalculatingScore(false);
    setShowExitConfirm(false);

    stateRef.current.fallingWords = [];
    stateRef.current.activeWordId = null;
    stateRef.current.score = 0;
    stateRef.current.lives = 3;
    stateRef.current.gameMode = 'universal';
    stateRef.current.screen = 'playing';
    stateRef.current.streak = 0;
    stateRef.current.streakState = 'normal';
    stateRef.current.consecutivePerfectWords = 0;
    stateRef.current.recentWords = [];
    stateRef.current.spawnTimer = performance.now();
    stateRef.current.lastTime = performance.now();
    stateRef.current.infiniteConfig = { speedMult: 1.0, difficultyIncrease: 1.12, wordsTyped: 0 };
    stateRef.current.universalConfig = { wordCount: 0, maxWordLength: 5, forcedWordsLeft: 0 };
    stateRef.current.stats = {
      mistakes: 0,
      timeTaken: 0,
      ingredientsMissed: 0,
      rottenWordsTyped: 0,
      totalScore: 0,
      levelReached: 1
    };
    stateRef.current.levelStartTime = Date.now();
    stateRef.current.gameHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;

    setTimeout(() => {
      if (isMobile && hiddenInputRef.current) hiddenInputRef.current.focus();
    }, 100);
  }, [isMobile, setScreen]);

  const startSpeedTest = useCallback(() => {
    if (speedTestBootingRef.current) return;
    speedTestBootingRef.current = true;
    try {
      incrementGamePlays('taco_typer');
      runnerBootedRef.current = false;
      clearRunnerWords();
      setSpeedTestResult(null);
      const text = getDeterministicSpeedText();
      const cleanText = text.replace(/[\n\r]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
      setSpeedTestText(cleanText);
      setSpeedTestRunId(id => id + 1);
      setGameMode('speed-test');
      setScreenState('speed-test-playing');
      if (onScreenChange) onScreenChange('speed-test-playing');
    } finally {
      speedTestBootingRef.current = false;
    }
  }, [clearRunnerWords, onScreenChange]);

  const startTypewriter = useCallback(() => {
    incrementGamePlays('taco_typer');
    runnerBootedRef.current = false;
    clearRunnerWords();
    setSpeedTestResult(null);
    setShowExitConfirm(false);
    setTypewriterRunId(id => id + 1);
    setGameMode('typewriter');
    setScreenState('typewriter-playing');
    if (onScreenChange) onScreenChange('typewriter-playing');
  }, [clearRunnerWords, onScreenChange]);

  // Ensure direct links/reloads (e.g. #/taco/speed-test-playing) immediately boot a fresh session
  useEffect(() => {
    if (screen === 'speed-test-playing' && !speedTestText && !speedTestBootingRef.current) {
      startSpeedTest();
    } else if (screen === 'playing' && !runnerBootedRef.current) {
      startRunner();
    } else if ((screen === 'speed-test-result' || screen === 'typewriter-result') && !speedTestResult) {
      setScreen('start');
    } else if (screen === 'game-over' && !infoModalText) {
      setScreen('start');
    }
  }, [screen, speedTestText, speedTestResult, infoModalText, startSpeedTest, startRunner, setScreen]);

  const handleUsernameSubmit = async (name: string) => {
    setCustomUsername(name);
    if (onUpdateUsername) onUpdateUsername(name);
    try {
      await saveUsername(user.uid, name);
    } catch (err) {
      console.warn("Could not save username remotely:", err);
    }
    setScreen('start');
  };

  const finishSpeedTest = async (wpm: number, cpm: number, accuracy: number) => {
    setIsEvaluating(true);
    const comment = await aiService.generateSpeedComment(wpm, cpm, accuracy);
    const { title: rankTitle } = await aiService.generateCompetitiveScore(stateRef.current.stats, { wpm, accuracy });
    if (user) {
      saveSpeedTestStats(user, wpm, accuracy);
      const usernameToUse = customUsername || user.displayName || 'Chef';
      if (usernameToUse) {
        await saveLeaderboardScore(
          user, 
          usernameToUse, 
          wpm, 
          rankTitle,
          stateRef.current.stats, 
          'speed-test', 
          { accuracy }
        );
      }
    }
    setSpeedTestResult({ wpm, cpm, accuracy, comment });
    setScreen('speed-test-result');
    setIsEvaluating(false);
  };

  const finishTypewriter = async (wpm: number, cpm: number, accuracy: number) => {
    setIsEvaluating(true);
    const comment = await aiService.generateSpeedComment(wpm, cpm, accuracy);
    const { title: rankTitle } = await aiService.generateCompetitiveScore(stateRef.current.stats, { wpm, accuracy });
    if (user) {
      saveSpeedTestStats(user, wpm, accuracy);
      const usernameToUse = customUsername || user.displayName || 'Chef';
      if (usernameToUse) {
        await saveLeaderboardScore(
          user,
          usernameToUse,
          wpm,
          rankTitle,
          stateRef.current.stats,
          'speed-test',
          { accuracy }
        );
      }
    }
    setSpeedTestResult({ wpm, cpm, accuracy, comment });
    setScreen('typewriter-result');
    setIsEvaluating(false);
  };

  const gameOver = async (reason: string) => {
    runnerBootedRef.current = false;
    clearRunnerWords();
    setScreen('game-over');
    setInfoModalText(reason);
    const state = stateRef.current;
    const usernameToUse = customUsername || user?.displayName;
    if (user && usernameToUse) {
      state.stats.totalScore = state.score;
      state.stats.levelReached = Math.max(1, Math.floor(state.universalConfig.wordCount / 5) + 1);
      state.stats.timeTaken = Math.floor((Date.now() - state.levelStartTime) / 1000);

      setIsCalculatingScore(true);
      const aiResult = await aiService.generateCompetitiveScore(state.stats);
      const title = aiResult.title;
      const finalScore = state.score;
      setFinalAiScore(finalScore);
      setFinalAiTitle(title);
      setIsCalculatingScore(false);

      await saveLeaderboardScore(user, usernameToUse, finalScore, title, state.stats, 'universal');
      saveGameStats(user, state.score, 'universal', state.stats.levelReached);
    }
  };

  const handleQuitAttempt = () => {
    if (gameMode === 'speed-test' || gameMode === 'typewriter') {
      setScreen('paused'); 
      setShowExitConfirm(true); 
    } else {
      runnerBootedRef.current = false;
      clearRunnerWords();
      setScreen('start');
    }
  };

  const resetCombo = () => {
    const state = stateRef.current;
    setStreak(0);
    setStreakState('normal');
    state.streak = 0;
    state.streakState = 'normal';
  };

  const increaseCombo = () => {
    const state = stateRef.current;
    state.streak++;
    setStreak(state.streak);

    let newState: StreakState = 'normal';
    if (state.streak >= COMBO_SPICY) newState = 'spicy';
    else if (state.streak >= COMBO_FIESTA) newState = 'fiesta';

    if (newState !== state.streakState) {
      state.streakState = newState;
      setStreakState(newState);
      audioService.playSound('fiesta'); 
      addPopup(window.innerWidth / 2, window.innerHeight / 2, newState === 'spicy' ? "SPICY!" : "FIESTA!", newState === 'spicy' ? COLORS.comboPurple : COLORS.comboRed);
    }
  };

  const processWordCompletion = (word: WordEntity) => {
    const state = stateRef.current;
    const newWords = state.fallingWords.filter(w => w.id !== word.id);
    state.fallingWords = newWords;
    setFallingWords(newWords);
    state.activeWordId = null;
    setActiveWordId(null);

    if (word.type === 'heart') {
      state.lives++;
      setLives(state.lives);
      state.score += 100;
      setScore(state.score);
      if (state.score > sessionHighScore) {
        setSessionHighScore(state.score);
        if (!showHighScoreAlert) {
          setShowHighScoreAlert(true);
          setTimeout(() => setShowHighScoreAlert(false), 2000);
        }
      }
      audioService.playSound('powerup');
      state.consecutivePerfectWords++;
      increaseCombo();
      addPopup(word.x, word.y, "HEAL!", "#ff69b4");
      addSparkles(word.x + 40, word.y + 20, "#ff69b4", 15);
    } else {
      let mult = 1;
      if (state.streakState === 'spicy') mult = 3;
      else if (state.streakState === 'fiesta') mult = 2;
      const points = (word.text.length * 10) * mult;
      state.score += points;
      setScore(state.score);

      if (state.score > sessionHighScore) {
        setSessionHighScore(state.score);
        if (!showHighScoreAlert) {
          setShowHighScoreAlert(true);
          setTimeout(() => setShowHighScoreAlert(false), 2000);
        }
      }

      audioService.playSound('hit');
      addPopup(word.x, word.y, `+${points}`, state.streakState === 'spicy' ? COLORS.comboPurple : (state.streakState === 'fiesta' ? COLORS.comboRed : COLORS.text));
      addSparkles(word.x + 40, word.y + 20, COLORS.correct, 10);

      state.infiniteConfig.wordsTyped++;
      state.universalConfig.wordCount++;
      if (state.infiniteConfig.wordsTyped % 5 === 0) {
        state.infiniteConfig.speedMult = Number((state.infiniteConfig.speedMult + 0.12).toFixed(2));
        state.universalConfig.maxWordLength = Math.min(12, 5 + Math.floor(state.universalConfig.wordCount / 5));
        state.universalConfig.forcedWordsLeft = 2;
        addPopup(window.innerWidth / 2 - 50, window.innerHeight / 2, "SPEED UP!", COLORS.warn);
      }

      const w = generateWord();
      if (w) {
        state.fallingWords.push(w);
        setFallingWords([...state.fallingWords]);
        state.spawnTimer = performance.now();
      }
      state.consecutivePerfectWords++;
      increaseCombo();
    }
  };

  const handleInputChar = (char: string) => {
    const state = stateRef.current;
    let activeWord = state.fallingWords.find(w => w.id === state.activeWordId);
    if (!activeWord) {
      const matches = state.fallingWords.filter(w => w.text.startsWith(char)).sort((a, b) => b.y - a.y);
      if (matches.length > 0) {
        activeWord = matches[0];
        state.activeWordId = activeWord.id;
        setActiveWordId(activeWord.id);
        activeWord.typed = char;
        setFallingWords([...state.fallingWords]);
        audioService.playSound('type');
        addSparkles(activeWord.x + 20, activeWord.y + 15, COLORS.text, 3);
        if (activeWord.text === char) {
          processWordCompletion(activeWord);
        }
      } else {
        state.consecutivePerfectWords = 0;
      }
      return;
    }

    const nextChar = activeWord.text[activeWord.typed.length];
    if (char === nextChar) {
      activeWord.typed += char;
      setFallingWords([...state.fallingWords]);
      audioService.playSound('type');
      addSparkles(activeWord.x + (activeWord.typed.length * 14), activeWord.y + 15, COLORS.correct, 4);
      if (activeWord.typed === activeWord.text) {
        processWordCompletion(activeWord);
      }
    } else {
      state.consecutivePerfectWords = 0;
      resetCombo();
      audioService.playSound('rotten_penalty');
      triggerShake();
      state.stats.mistakes++;
    }
  };

  const handleBackspace = () => {
    const state = stateRef.current;
    const activeWord = state.fallingWords.find(w => w.id === state.activeWordId);
    if (activeWord && activeWord.typed.length > 0) {
      activeWord.typed = activeWord.typed.slice(0, -1);
      setFallingWords([...state.fallingWords]);
      if (activeWord.typed.length === 0) {
        state.activeWordId = null;
        setActiveWordId(null);
      }
      state.consecutivePerfectWords = 0;
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (screen === 'speed-test-playing' || screen === 'typewriter-playing' || screen === 'username-setup' || showExitConfirm || isMobile) return;

      if (e.key === 'Escape') {
        if (screen === 'playing') {
          setScreen('paused');
        } else if (screen === 'paused') {
          setScreen('playing');
        }
        return;
      }
      if (screen !== 'playing') return;
      if (e.key.length > 1 && e.key !== 'Backspace') return;
      if (e.key === ' ') e.preventDefault();
      if (e.key === 'Backspace') {
        handleBackspace();
      } else {
        handleInputChar(e.key);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [screen, showExitConfirm, isMobile, setScreen]);

  const handleMobileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    const nativeEvent = e.nativeEvent as InputEvent;
    const inputType = nativeEvent.inputType;

    if (inputType === 'deleteContentBackward') {
      handleBackspace();
    } else if (val.length > 0) {
      const char = val.slice(-1);
      handleInputChar(char);
    }

    if (hiddenInputRef.current) {
      hiddenInputRef.current.value = '';
    }
  };

  const handleManualSelect = (word: WordEntity) => {
    if (stateRef.current.activeWordId !== word.id) {
      stateRef.current.activeWordId = word.id;
      setActiveWordId(word.id);
      if (isMobile && hiddenInputRef.current) {
        hiddenInputRef.current.focus();
      }
    }
  };

  const getContainerStyles = () => {
    if (gameMode === 'typewriter' && (screen === 'typewriter-playing' || screen === 'paused')) {
      return {
        width: '100%',
        height: '100%',
        border: 'none',
        backgroundColor: '#0b0d12',
        boxSizing: 'border-box' as const,
      };
    }

    let borderColor = COLORS.gameBorder;
    let boxShadow = '0 0 15px rgba(255, 0, 0, 0.5), inset 0 0 10px rgba(255,255,255,0.1)';
    let animation = shake ? 'shake 0.5s' : '';

    if (gameMode === 'universal') {
      borderColor = COLORS.universal;
      boxShadow = `0 0 15px ${COLORS.universal}, inset 0 0 10px rgba(255,255,255,0.1)`;
    } else if (gameMode === 'speed-test') {
      borderColor = '#ff2a2a';
      boxShadow = '0 0 20px rgba(255, 42, 42, 0.3), inset 0 0 10px rgba(255,255,255,0.1)';
    }

    if (gameMode === 'universal' && streakState === 'spicy') {
      animation = shake ? 'shake 0.5s' : 'spicyPulse 2s infinite';
    }

    return {
      width: '100%',
      height: '100%',
      border: `15px solid ${borderColor}`,
      backgroundColor: COLORS.background,
      boxShadow,
      animation,
      boxSizing: 'border-box' as const,
    };
  };

  const handleGameTouch = () => {
    if (screen === 'playing' && isMobile && hiddenInputRef.current) {
      hiddenInputRef.current.focus({ preventScroll: true });
    }
  };

  const leaderboardOffset = !isMobile && (screen === 'start' || screen === 'game-over') 
    ? (isLeaderboardCollapsed ? 38 : 300) 
    : 0;

  return (
    <div 
      className="flex justify-center items-center w-full bg-black font-['Press_Start_2P'] text-white overflow-hidden relative"
      style={{ height: gameDimensions.height, backgroundColor: COLORS.background, color: COLORS.text }} 
      onTouchStart={handleGameTouch}
    >
      {isMobile && (
        <input 
          ref={hiddenInputRef}
          type="text" 
          className="opacity-0 absolute top-0 left-0 w-1 h-1"
          style={{ transform: 'translate(-1000px, -1000px)' }}
          onChange={handleMobileInput}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck="false"
        />
      )}

      {isGenerating && <GeneratingModal message="Preparing Speed Test..." />}
      {isEvaluating && <GeneratingModal message="Evaluating Performance..." />}

      <div style={getContainerStyles()} className="relative transition-all duration-500 animate-fade-in">
        <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 10% 10%, #f4b400 2px, transparent 2px), radial-gradient(circle at 90% 90%, #f4b400 2px, transparent 2px)', backgroundSize: '120px 120px' }}></div>

        {sparkles.map(s => (
          <div key={s.id} className="sparkle" style={{ left: s.x, top: s.y, backgroundColor: s.color, '--tx': s.tx, '--ty': s.ty } as any} />
        ))}
        {popups.map(p => (
          <div key={p.id} className="popup-text" style={{ left: p.x, top: p.y, color: p.color, fontSize: '20px' }}>{p.text}</div>
        ))}

        {showHighScoreAlert && (
          <div className="absolute top-20 left-1/2 transform -translate-x-1/2 text-[#f4b400] text-xl md:text-2xl animate-bounce z-50 text-center" style={{ textShadow: '2px 2px 0px #000', color: COLORS.warn }}>
            NEW HIGH SCORE!
          </div>
        )}

        {/* Desktop Leaderboard Column (Collapsible) */}
        {!isMobile && (screen === 'start' || screen === 'game-over') && (
          <div 
            className={`absolute top-0 right-0 h-full z-[120] transition-all duration-300 ease-in-out ${
              isLeaderboardCollapsed 
                ? 'w-[38px] border-l-2 border-white bg-[#0a0a0a] flex flex-col items-center py-2 cursor-pointer hover:bg-neutral-900 group select-none shadow-[-5px_0_15px_rgba(0,0,0,0.5)]' 
                : 'w-[300px] border-l-4 border-white bg-[#0a0a0a] shadow-[-10px_0_30px_rgba(0,0,0,0.8)]'
            }`}
          >
            {isLeaderboardCollapsed ? (
              <div 
                className="w-full h-full flex flex-col items-center justify-center py-4 gap-4"
                onClick={() => {
                  setIsLeaderboardCollapsed(false);
                  localStorage.setItem('taco_leaderboard_collapsed', 'false');
                }}
                title="Click anywhere on the bar to expand leaderboard"
              >
                <span className="text-amber-400 group-hover:scale-125 transition-transform drop-shadow-[0_0_8px_rgba(245,158,11,0.5)]">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path>
                    <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path>
                    <path d="M4 22h16"></path>
                    <path d="M10 14.66V17c0 .55-.45 1-1 1H7"></path>
                    <path d="M14 14.66V17c0 .55.45 1 1 1h2"></path>
                    <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path>
                  </svg>
                </span>
                <span 
                  className="text-[10px] tracking-widest text-[#f4b400] font-black uppercase select-none group-hover:text-amber-300 transition-colors"
                  style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                >
                  LEADERBOARD
                </span>
              </div>
            ) : (
              <div className="h-full w-full relative">
                <LeaderboardWidget 
                  className="h-full border-none" 
                  allowedModes={['speed', 'universal']} 
                  defaultMode={gameMode === 'universal' ? 'universal' : 'speed'} 
                  onCollapse={() => {
                    setIsLeaderboardCollapsed(true);
                    localStorage.setItem('taco_leaderboard_collapsed', 'true');
                  }}
                />
              </div>
            )}
          </div>
        )}

        {/* Mobile Leaderboard Top-Right Button */}
        {isMobile && (screen === 'start' || screen === 'game-over') && (
          <button
            onClick={() => setShowMobileLeaderboard(true)}
            className="absolute top-4 right-4 z-[110] h-8 px-2.5 bg-[#f4b400] text-black border-2 border-white hover:bg-yellow-400 font-bold text-xs shadow-md active:scale-95 inline-flex items-center justify-center gap-1.5 cursor-pointer font-['Press_Start_2P']"
            title="Open Leaderboard"
          >
            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path>
              <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path>
              <path d="M4 22h16"></path>
              <path d="M10 14.66V17c0 .55-.45 1-1 1H7"></path>
              <path d="M14 14.66V17c0 .55.45 1 1 1h2"></path>
              <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path>
            </svg>
            <span className="text-[9px]">RANK</span>
          </button>
        )}

        {/* Mobile Leaderboard Popup Modal */}
        {isMobile && showMobileLeaderboard && (
          <div 
            className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 animate-fade-in"
            onClick={() => setShowMobileLeaderboard(false)}
          >
            <div 
              className="w-full max-w-sm h-[85vh] max-h-[580px] flex flex-col bg-[#0a0a0a] border-4 border-white shadow-2xl relative"
              onClick={e => e.stopPropagation()}
            >
              <LeaderboardWidget 
                className="h-full border-none" 
                allowedModes={['speed', 'universal']} 
                defaultMode={gameMode === 'universal' ? 'universal' : 'speed'} 
                onClose={() => setShowMobileLeaderboard(false)}
              />
            </div>
          </div>
        )}

        {screen === 'playing' && (
          <div className="absolute top-0 left-0 w-full p-2 box-border bg-black/40 backdrop-blur-xs z-10 flex flex-col gap-1.5" style={{ color: COLORS.text }}>
            <div className="flex justify-between items-center w-full text-[10px] md:text-sm font-bold">
              <button
                onClick={() => setScreen('paused')}
                className="h-6 px-2.5 bg-neutral-900 border border-neutral-700 hover:border-white rounded text-[10px] md:text-xs text-white cursor-pointer inline-flex items-center justify-center gap-1.5 active:scale-95 transition-colors"
              >
                <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16"></rect>
                  <rect x="14" y="4" width="4" height="16"></rect>
                </svg>
                <span>Menu</span>
              </button>
              <div>Score: {score}</div>
              <div>{'❤️'.repeat(lives)}</div>
              <div>Runner {stateRef.current.infiniteConfig.speedMult.toFixed(1)}x</div>
            </div>
            {(screen === 'playing' || streak > 0) && (
              <div className="w-full h-1.5 md:h-2 bg-[#333] border relative" style={{ borderColor: COLORS.text }}>
                <div 
                  className="h-full transition-all duration-300 ease-out"
                  style={{ 
                    width: `${Math.min(100, streak < COMBO_FIESTA ? (streak/COMBO_FIESTA)*50 : 50 + ((streak-COMBO_FIESTA)/(COMBO_SPICY-COMBO_FIESTA))*50)}%`,
                    backgroundColor: streak < COMBO_FIESTA ? '#aaa' : (streak < COMBO_SPICY ? COLORS.comboRed : COLORS.comboPurple)
                  }}
                />
                <div className="absolute top-2 md:top-2.5 left-1/2 transform -translate-x-1/2 text-[8px] md:text-[10px] text-[#aaa] shadow-black drop-shadow-md">
                  Streak: {streak}
                </div>
              </div>
            )}
          </div>
        )}

        {gameMode === 'universal' && (screen === 'playing' || screen === 'paused') && fallingWords.map(word => (
          <WordComponent 
            key={word.id} 
            word={word} 
            isActive={word.id === activeWordId} 
            onClick={handleManualSelect}
          />
        ))}

        {screen === 'username-setup' && (
          <UsernameScreen onSubmit={handleUsernameSubmit} />
        )}

        {screen === 'start' && (
          <StartScreen 
            onRunner={startRunner}
            onSpeedTest={startSpeedTest}
            onTypewriter={startTypewriter}
            onBackToHub={onBackToHub}
            user={user}
            isGenerating={isGenerating}
            username={customUsername}
            onUpdateUsername={onUpdateUsername || handleUsernameSubmit}
            onLogout={onLogout}
            leaderboardOffset={leaderboardOffset}
            isMobile={isMobile}
          />
        )}

        {(screen === 'speed-test-playing' || (screen === 'paused' && gameMode === 'speed-test')) && speedTestText && (
          <TypingSpeedGame 
            key={speedTestRunId}
            targetText={speedTestText}
            onComplete={finishSpeedTest}
            onQuit={handleQuitAttempt}
          />
        )}

        {(screen === 'typewriter-playing' || (screen === 'paused' && gameMode === 'typewriter')) && (
          <TypewriterGame
            key={typewriterRunId}
            onComplete={finishTypewriter}
            onQuit={handleQuitAttempt}
            paused={screen === 'paused'}
          />
        )}

        {screen === 'speed-test-result' && speedTestResult && (
          <SpeedResultScreen 
            wpm={speedTestResult.wpm}
            cpm={speedTestResult.cpm}
            accuracy={speedTestResult.accuracy}
            comment={speedTestResult.comment}
            onRestart={() => startSpeedTest()}
            onHome={() => setScreen('start')}
          />
        )}

        {screen === 'typewriter-result' && speedTestResult && (
          <SpeedResultScreen
            title="Typewriter Result"
            wpm={speedTestResult.wpm}
            cpm={speedTestResult.cpm}
            accuracy={speedTestResult.accuracy}
            comment={speedTestResult.comment}
            onRestart={() => startTypewriter()}
            onHome={() => setScreen('start')}
          />
        )}

        {screen === 'game-over' && (
          <GameOverScreen 
            score={score}
            message={infoModalText}
            stats={`Runner Speed: ${stateRef.current.infiniteConfig.speedMult.toFixed(1)}x`}
            onRestart={() => startRunner()}
            onHome={() => setScreen('start')}
            aiTitle={finalAiTitle}
            aiScore={finalAiScore}
            isCalculating={isCalculatingScore}
            leaderboardOffset={leaderboardOffset}
            isMobile={isMobile}
          />
        )}

        {screen === 'paused' && !showExitConfirm && (
          <PauseScreen 
            onResume={() => setScreen('playing')} 
            onQuit={handleQuitAttempt} 
            onHome={onBackToHub}
          />
        )}

        {showExitConfirm && (
          <ExitConfirmScreen 
            onConfirm={() => {
              setShowExitConfirm(false);
              setScreen('start');
            }}
            onCancel={() => {
              setShowExitConfirm(false);
              setScreen(gameMode === 'typewriter' ? 'typewriter-playing' : 'speed-test-playing');
            }}
          />
        )}

        {showInfoModal && (
          <InfoModal text={infoModalText} onClose={() => setShowInfoModal(false)} />
        )}
      </div>
    </div>
  );
}
