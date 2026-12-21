import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TypewriterCameraPreset, TypewriterScene } from './typewriter/TypewriterScene';
import { PAPER_LINE_CHARS } from './typewriter/typewriterTextures';
import { pickTypewriterPassage, wrapPassageToLines } from './typewriter/typewriterPrompts';
import { typewriterAudio } from './typewriter/typewriterAudio';

export interface TypewriterGameProps {
  onComplete: (wpm: number, cpm: number, accuracy: number) => void;
  onQuit: () => void;
  paused?: boolean;
}

interface LineEntry {
  text: string;
  typed: string;
}

interface PaperSession {
  pastLines: LineEntry[];
  activeLines: LineEntry[];
  activeLineIdx: number;
  upcomingLines: string[];
  passagesCompleted: number;
}

const SESSION_SECONDS = 60;

const CAMERA_OPTIONS: Array<{ id: TypewriterCameraPreset; label: string }> = [
  { id: 'typing', label: 'Typing' },
  { id: 'closeup', label: 'Close-Up' },
  { id: 'side', label: 'Side' },
  { id: 'overview', label: 'Overview' },
];

function buildFreshSession(used: Set<string>): PaperSession {
  const first = pickTypewriterPassage(used);
  used.add(first);
  const second = pickTypewriterPassage(used);
  used.add(second);

  const firstLines = wrapPassageToLines(first, PAPER_LINE_CHARS).map((text) => ({ text, typed: '' }));
  const secondLines = wrapPassageToLines(second, PAPER_LINE_CHARS);

  return {
    pastLines: [],
    activeLines: firstLines,
    activeLineIdx: 0,
    upcomingLines: secondLines,
    passagesCompleted: 0,
  };
}

function countCorrectCharsNonBlocking(session: PaperSession): number {
  let correct = 0;

  const scoreLine = (line: LineEntry, isActiveLine: boolean) => {
    const target = line.text;
    const typed = line.typed;
    if (!typed) return;

    let pos = 0;
    while (pos < target.length) {
      if (target[pos] === ' ') {
        if (typed[pos] === ' ') correct += 1;
        pos += 1;
        continue;
      }

      let end = pos;
      while (end < target.length && target[end] !== ' ') end += 1;

      const wordTarget = target.slice(pos, end);
      const wordTyped = typed.slice(pos, end);
      const wordFinished = typed.length >= end;

      if (wordFinished) {
        if (wordTyped === wordTarget) {
          correct += wordTarget.length;
        }
      } else if (isActiveLine && typed.length > pos) {
        for (let j = 0; j < wordTyped.length; j++) {
          if (wordTyped[j] === wordTarget[j]) correct += 1;
          else break;
        }
      }

      pos = end;
    }
  };

  for (let i = 0; i < session.pastLines.length; i++) {
    scoreLine(session.pastLines[i], false);
  }
  for (let i = 0; i < session.activeLines.length; i++) {
    scoreLine(session.activeLines[i], i === session.activeLineIdx);
  }

  return correct;
}

const TypewriterGame: React.FC<TypewriterGameProps> = ({ onComplete, onQuit, paused = false }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sceneRef = useRef<TypewriterScene | null>(null);

  const usedPassagesRef = useRef<Set<string>>(new Set());
  const sessionRef = useRef<PaperSession>(buildFreshSession(usedPassagesRef.current));
  const pausedRef = useRef(paused);
  const finishedRef = useRef(false);
  const startTimeRef = useRef<number | null>(null);
  const pausedElapsedRef = useRef(0);
  const totalKeysRef = useRef(0);
  const correctKeysRef = useRef(0);
  const onCompleteRef = useRef(onComplete);
  const onQuitRef = useRef(onQuit);

  const [timeLeft, setTimeLeft] = useState(SESSION_SECONDS);
  const [wpm, setWpm] = useState(0);
  const [accuracy, setAccuracy] = useState(100);
  const [passagesDone, setPassagesDone] = useState(0);
  const [started, setStarted] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<TypewriterCameraPreset>('typing');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [controlsOpen, setControlsOpen] = useState(true);

  onCompleteRef.current = onComplete;
  onQuitRef.current = onQuit;
  pausedRef.current = paused;

  const syncPaper = useCallback(() => {
    const s = sessionRef.current;
    sceneRef.current?.updatePaper({
      pastLines: s.pastLines,
      activeLines: s.activeLines,
      activeLineIdx: s.activeLineIdx,
      upcomingLines: s.upcomingLines,
    });
  }, []);

  const updateLiveMetrics = useCallback(() => {
    const total = totalKeysRef.current;
    const acc = total > 0 ? Math.min(100, Math.round((correctKeysRef.current / total) * 100)) : 100;
    setAccuracy(acc);

    if (startTimeRef.current !== null) {
      const elapsedSec = Math.max(pausedElapsedRef.current + (Date.now() - startTimeRef.current) / 1000, 1);
      const correctChars = countCorrectCharsNonBlocking(sessionRef.current);
      setWpm(Math.round(correctChars / 5 / (elapsedSec / 60)));
    }
  }, []);

  const finishSession = useCallback(
    (timeUp: boolean) => {
      if (finishedRef.current) return;
      finishedRef.current = true;

      let durationSec = pausedElapsedRef.current;
      if (startTimeRef.current !== null) {
        durationSec += (Date.now() - startTimeRef.current) / 1000;
      }
      if (timeUp) durationSec = SESSION_SECONDS;
      durationSec = Math.max(durationSec, 0.5);

      const mins = durationSec / 60;
      const correctChars = countCorrectCharsNonBlocking(sessionRef.current);
      const finalWpm = Math.round(correctChars / 5 / mins);
      const finalCpm = Math.round(correctChars / mins);
      const total = Math.max(totalKeysRef.current, 1);
      const finalAcc = Math.min(100, Math.round((correctKeysRef.current / total) * 100));

      onCompleteRef.current(finalWpm, finalCpm, finalAcc);
    },
    []
  );

  const resetSheet = useCallback(() => {
    usedPassagesRef.current = new Set();
    sessionRef.current = buildFreshSession(usedPassagesRef.current);
    finishedRef.current = false;
    startTimeRef.current = null;
    pausedElapsedRef.current = 0;
    totalKeysRef.current = 0;
    correctKeysRef.current = 0;
    setStarted(false);
    setTimeLeft(SESSION_SECONDS);
    setWpm(0);
    setAccuracy(100);
    setPassagesDone(0);
    sceneRef.current?.triggerPaperFeed(2.1, true);
    typewriterAudio.playCarriageReturn();
    syncPaper();
    inputRef.current?.focus({ preventScroll: true });
  }, [syncPaper]);

  const advanceLineOrParagraph = useCallback(() => {
    const s = sessionRef.current;
    if (s.activeLineIdx < s.activeLines.length - 1) {
      s.activeLineIdx += 1;
      sceneRef.current?.triggerPaperFeed(1.0, false);
      typewriterAudio.playLineFeed();
    } else {
      const nextPast = [...s.pastLines, ...s.activeLines].slice(-14);
      const nextActive = s.upcomingLines.map((text) => ({ text, typed: '' }));
      const picked = pickTypewriterPassage(usedPassagesRef.current);
      usedPassagesRef.current.add(picked);
      if (usedPassagesRef.current.size > 18) {
        usedPassagesRef.current.clear();
        usedPassagesRef.current.add(picked);
      }

      sessionRef.current = {
        pastLines: nextPast,
        activeLines: nextActive,
        activeLineIdx: 0,
        upcomingLines: wrapPassageToLines(picked, PAPER_LINE_CHARS),
        passagesCompleted: s.passagesCompleted + 1,
      };
      setPassagesDone(sessionRef.current.passagesCompleted);
      sceneRef.current?.triggerPaperFeed(1.85, true);
      typewriterAudio.playCarriageReturn();
    }
    syncPaper();
  }, [syncPaper]);

  const handleChar = useCallback(
    (char: string) => {
      if (finishedRef.current || pausedRef.current) return;

      if (startTimeRef.current === null && !started) {
        startTimeRef.current = Date.now();
        setStarted(true);
      }

      const s = sessionRef.current;
      const line = s.activeLines[s.activeLineIdx];
      if (!line) return;

      const idx = line.typed.length;
      const expected = idx < line.text.length ? line.text[idx] : '';
      const isCorrect = char === expected;

      totalKeysRef.current += 1;
      if (isCorrect) correctKeysRef.current += 1;

      line.typed += char;
      sceneRef.current?.triggerKeyStrike(char, isCorrect);
      typewriterAudio.playKeyStrike(isCorrect, char === ' ');

      if (line.typed.length >= line.text.length) {
        advanceLineOrParagraph();
      } else {
        syncPaper();
      }
      updateLiveMetrics();
    },
    [advanceLineOrParagraph, started, syncPaper, updateLiveMetrics]
  );

  const handleBackspace = useCallback(() => {
    if (finishedRef.current || pausedRef.current) return;
    const s = sessionRef.current;
    const line = s.activeLines[s.activeLineIdx];
    if (!line) return;

    if (line.typed.length > 0) {
      line.typed = line.typed.slice(0, -1);
      sceneRef.current?.triggerBackspace();
      typewriterAudio.playBackspace();
      syncPaper();
      updateLiveMetrics();
    } else if (s.activeLineIdx > 0) {
      s.activeLineIdx -= 1;
      const prevLine = s.activeLines[s.activeLineIdx];
      if (prevLine && prevLine.typed.length > 0) {
        prevLine.typed = prevLine.typed.slice(0, -1);
      }
      sceneRef.current?.triggerBackspace();
      typewriterAudio.playBackspace();
      syncPaper();
      updateLiveMetrics();
    }
  }, [syncPaper, updateLiveMetrics]);

  // Mount Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new TypewriterScene(container);
    sceneRef.current = scene;
    typewriterAudio.preload();
    syncPaper();

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [syncPaper]);

  // Track pause duration accurately
  useEffect(() => {
    if (paused) {
      if (startTimeRef.current !== null) {
        pausedElapsedRef.current += (Date.now() - startTimeRef.current) / 1000;
        startTimeRef.current = null;
      }
    } else if (started && !finishedRef.current && startTimeRef.current === null) {
      startTimeRef.current = Date.now();
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [paused, started]);

  // 60s countdown timer
  useEffect(() => {
    if (!started || paused || finishedRef.current) return;

    const id = window.setInterval(() => {
      if (startTimeRef.current === null) return;
      const elapsed = pausedElapsedRef.current + (Date.now() - startTimeRef.current) / 1000;
      const remaining = Math.max(0, Math.ceil(SESSION_SECONDS - elapsed));
      setTimeLeft(remaining);
      updateLiveMetrics();
      if (elapsed >= SESSION_SECONDS) {
        window.clearInterval(id);
        finishSession(true);
      }
    }, 200);

    return () => window.clearInterval(id);
  }, [started, paused, finishSession, updateLiveMetrics]);

  // Global desktop keyboard listener so users can type without clicking a specific box
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onQuitRef.current();
        return;
      }
      if (pausedRef.current || finishedRef.current) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const s = sessionRef.current;
        const line = s.activeLines[s.activeLineIdx];
        if (line && line.typed.length > 0) {
          advanceLineOrParagraph();
        }
        return;
      }
      if (e.key.length === 1) {
        e.preventDefault();
        handleChar(e.key);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [advanceLineOrParagraph, handleBackspace, handleChar]);

  // Mobile hidden input handler (fires when virtual keyboard sends input events without keydown chars)
  const handleMobileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const native = e.nativeEvent as InputEvent;
    if (native.inputType === 'deleteContentBackward') {
      handleBackspace();
    } else if (e.target.value) {
      const text = e.target.value;
      for (let i = 0; i < text.length; i++) {
        handleChar(text[i]);
      }
    }
    e.target.value = '';
  };

  const handleCameraPreset = (preset: TypewriterCameraPreset) => {
    setCameraPreset(preset);
    sceneRef.current?.setCameraPreset(preset);
    inputRef.current?.focus({ preventScroll: true });
  };

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      typewriterAudio.setEnabled(next);
      return next;
    });
    inputRef.current?.focus({ preventScroll: true });
  };

  const focusTyping = () => {
    inputRef.current?.focus({ preventScroll: true });
  };

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#0b0d12] select-none font-sans"
      onClick={focusTyping}
    >
      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Hidden input for mobile virtual keyboards */}
      <input
        ref={inputRef}
        type="text"
        onChange={handleMobileInput}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-label="Typewriter keyboard input"
        className="opacity-0 absolute -top-10 left-0 w-1 h-1 pointer-events-none"
      />

      {/* Top minimal HUD bar (no backdrop-blur over WebGL, no pulsing dots) */}
      <div className="pointer-events-none absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-3 sm:px-5 pt-3 pb-2.5 bg-[#0c0e12]/90 border-b border-neutral-800 overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-[3px] bg-neutral-900 pointer-events-none">
          <div
            className="h-full bg-red-500 transition-[width] duration-300 ease-linear"
            style={{ width: `${Math.min(100, Math.max(0, ((SESSION_SECONDS - timeLeft) / SESSION_SECONDS) * 100))}%` }}
          />
        </div>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex flex-col gap-0.5 shrink-0" aria-hidden="true">
            <span className="block w-3 h-0.5 bg-blue-500" />
            <span className="block w-3 h-0.5 bg-emerald-500" />
            <span className="block w-3 h-0.5 bg-red-500" />
          </div>
          <span className="text-xs sm:text-sm font-bold tracking-wider uppercase text-neutral-100 truncate">
            3D Typewriter
          </span>
        </div>

        <div className="flex items-center gap-3 sm:gap-6 font-mono">
          <div className="flex flex-col items-center leading-tight">
            <span className="text-[9px] uppercase tracking-widest text-neutral-500">Time</span>
            <span className={`text-sm sm:text-base font-bold ${timeLeft <= 10 ? 'text-red-400' : 'text-neutral-100'}`}>
              {timeLeft}s
            </span>
          </div>
          <div className="flex flex-col items-center leading-tight">
            <span className="text-[9px] uppercase tracking-widest text-neutral-500">WPM</span>
            <span className="text-sm sm:text-base font-bold text-blue-400">{wpm}</span>
          </div>
          <div className="flex flex-col items-center leading-tight">
            <span className="text-[9px] uppercase tracking-widest text-neutral-500">Acc</span>
            <span
              className={`text-sm sm:text-base font-bold ${
                accuracy >= 92 ? 'text-emerald-400' : accuracy >= 75 ? 'text-blue-300' : 'text-red-400'
              }`}
            >
              {accuracy}%
            </span>
          </div>
          <div className="hidden sm:flex flex-col items-center leading-tight">
            <span className="text-[9px] uppercase tracking-widest text-neutral-500">Lines</span>
            <span className="text-sm sm:text-base font-bold text-neutral-300">{passagesDone}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onQuit();
          }}
          className="pointer-events-auto px-2.5 sm:px-3 py-1 text-[11px] font-mono uppercase tracking-wider text-neutral-300 hover:text-white bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 hover:border-red-500/70 transition-colors cursor-pointer"
        >
          ESC / Quit
        </button>
      </div>

      {/* Subtle pre-start hint */}
      {!started && (
        <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-20 px-3 py-1 bg-[#0c0e12]/90 border border-neutral-700/80 text-[11px] font-mono text-neutral-300 whitespace-nowrap">
          Start typing to strike the keys · <span className="text-emerald-400">Green</span> hit ·{' '}
          <span className="text-red-400">Red</span> miss · Drag to orbit
        </div>
      )}

      {/* Single collapsible bottom dock */}
      <div
        className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[96vw]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setControlsOpen((o) => !o)}
          className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-neutral-300 hover:text-white bg-[#0e1116]/95 border border-neutral-700 border-b-0 cursor-pointer transition-colors"
        >
          {controlsOpen ? '▾ Hide Controls' : '▴ Show Controls'}
        </button>

        {controlsOpen && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-2 bg-[#0c0e12]/95 border border-neutral-700 shadow-2xl">
            {CAMERA_OPTIONS.map((cam) => {
              const active = cameraPreset === cam.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => handleCameraPreset(cam.id)}
                  className={`px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider border transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600/25 border-blue-500 text-blue-300'
                      : 'bg-neutral-900 border-neutral-700 text-neutral-300 hover:text-white hover:border-neutral-500'
                  }`}
                >
                  {cam.label}
                </button>
              );
            })}

            <span className="hidden sm:block w-px h-5 bg-neutral-700 mx-0.5" aria-hidden="true" />

            <button
              type="button"
              onClick={handleToggleSound}
              className={`px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider border transition-colors cursor-pointer ${
                soundEnabled
                  ? 'bg-emerald-600/20 border-emerald-500/80 text-emerald-300'
                  : 'bg-neutral-900 border-red-500/70 text-red-300'
              }`}
            >
              {soundEnabled ? 'Sound On' : 'Muted'}
            </button>

            <button
              type="button"
              onClick={resetSheet}
              className="px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 hover:border-red-500/80 text-neutral-200 transition-colors cursor-pointer"
            >
              New Sheet
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default TypewriterGame;
