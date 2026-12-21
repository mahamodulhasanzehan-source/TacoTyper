import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { COLORS } from '../../../constants';
import { audioService } from '../../../services/audioService';
import { getDeterministicSpeedText } from '../../../services/tacoEngine';

interface TypingSpeedGameProps {
  targetText: string;
  onComplete: (wpm: number, cpm: number, accuracy: number) => void;
  onQuit: () => void;
}

const MAX_WORD_OVERSHOOT = 8;

const calculateWordStats = (
  targetWords: string[],
  committedWords: string[],
  wordIndex: number,
  currentInput: string
) => {
  let correctChars = 0;

  // Each completed word is evaluated independently so an earlier typo never blocks later words
  for (let i = 0; i < wordIndex && i < targetWords.length; i++) {
    if (committedWords[i] === targetWords[i]) {
      correctChars += targetWords[i].length + (i < targetWords.length - 1 ? 1 : 0);
    }
  }

  // Also credit correctly typed prefix characters on the active word
  const activeTarget = targetWords[wordIndex];
  if (activeTarget && currentInput.length > 0) {
    const compareLen = Math.min(currentInput.length, activeTarget.length);
    for (let j = 0; j < compareLen; j++) {
      if (currentInput[j] === activeTarget[j]) {
        correctChars++;
      } else {
        break;
      }
    }
  }

  return { correctChars };
};

const MIN_LOOKAHEAD_WORDS = 45;

const TypingSpeedGame: React.FC<TypingSpeedGameProps> = ({ targetText, onComplete, onQuit }) => {
  const [promptState, setPromptState] = useState<{ words: string[]; paragraphStarts: number[] }>(() => ({
    words: targetText.trim().split(/\s+/).filter(Boolean),
    paragraphStarts: [],
  }));
  const targetWords = promptState.words;
  const paragraphStarts = promptState.paragraphStarts;

  const [wordIndex, setWordIndex] = useState(0);
  const [typedWords, setTypedWords] = useState<string[]>([]);
  const [currentInput, setCurrentInput] = useState('');
  const [startTime, setStartTime] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(60);
  const [wpm, setWpm] = useState(0);
  const [cpm, setCpm] = useState(0);

  const timerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const textContainerRef = useRef<HTMLDivElement>(null);
  const totalKeystrokesRef = useRef(0);
  const correctKeystrokesRef = useRef(0);
  const finishedRef = useRef(false);
  const usedParagraphsRef = useRef<Set<string>>(new Set());

  const appendNextParagraph = useCallback(() => {
    const nextParagraph = getDeterministicSpeedText(usedParagraphsRef.current);
    const nextWords = nextParagraph.split(/\s+/).filter(Boolean);
    if (nextWords.length === 0) return;

    usedParagraphsRef.current.add(nextParagraph);
    setPromptState((prev) => ({
      words: [...prev.words, ...nextWords],
      paragraphStarts: [...prev.paragraphStarts, prev.words.length],
    }));
  }, []);

  // Reset state whenever a new prompt text loads, stitching short passages with line breaks
  useEffect(() => {
    const initialWords = targetText.trim().split(/\s+/).filter(Boolean);
    const initialUsed = new Set<string>();
    if (targetText.trim()) {
      initialUsed.add(targetText.trim());
    }
    const extraStarts: number[] = [];

    while (initialWords.length < MIN_LOOKAHEAD_WORDS * 2) {
      const extraParagraph = getDeterministicSpeedText(initialUsed);
      const extraWords = extraParagraph.split(/\s+/).filter(Boolean);
      if (extraWords.length === 0) break;
      initialUsed.add(extraParagraph);
      extraStarts.push(initialWords.length);
      initialWords.push(...extraWords);
    }

    usedParagraphsRef.current = initialUsed;
    setPromptState({ words: initialWords, paragraphStarts: extraStarts });
    setWordIndex(0);
    setTypedWords([]);
    setCurrentInput('');
    setStartTime(null);
    setTimeLeft(60);
    setWpm(0);
    setCpm(0);
    totalKeystrokesRef.current = 0;
    correctKeystrokesRef.current = 0;
    finishedRef.current = false;
    audioService.preloadMechSounds();
    if (inputRef.current) inputRef.current.focus();
  }, [targetText]);

  // Continuously append fresh paragraphs so fast typers never hit the end before time expires
  useEffect(() => {
    if (!finishedRef.current && targetWords.length > 0 && targetWords.length - wordIndex <= MIN_LOOKAHEAD_WORDS) {
      appendNextParagraph();
    }
  }, [wordIndex, targetWords.length, appendNextParagraph]);

  const finishGame = useCallback(
    (timeUp = false, finalCommitted = typedWords, finalIdx = wordIndex, finalInput = currentInput) => {
      if (finishedRef.current || targetWords.length === 0) return;
      finishedRef.current = true;
      if (timerRef.current) clearInterval(timerRef.current);

      const now = Date.now();
      let durationSecs = startTime ? (now - startTime) / 1000 : 1;
      if (timeUp) durationSecs = 60;
      durationSecs = Math.max(durationSecs, 0.1);

      const mins = durationSecs / 60;
      const stats = calculateWordStats(targetWords, finalCommitted, finalIdx, finalInput);
      const finalWpm = Math.round(stats.correctChars / 5 / mins);
      const finalCpm = Math.round(stats.correctChars / mins);

      const totalTyped = Math.max(totalKeystrokesRef.current, 1);
      const accuracy = Math.min(100, Math.round((correctKeystrokesRef.current / totalTyped) * 100));

      onComplete(finalWpm, finalCpm, accuracy);
    },
    [targetWords, typedWords, wordIndex, currentInput, startTime, onComplete]
  );

  useEffect(() => {
    if (startTime !== null && timeLeft > 0) {
      timerRef.current = window.setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            if (timerRef.current) clearInterval(timerRef.current);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [startTime]);

  useEffect(() => {
    if (timeLeft === 0 && startTime !== null) {
      finishGame(true);
    }
  }, [timeLeft, startTime, finishGame]);

  useEffect(() => {
    if (startTime && timeLeft > 0) {
      const elapsedSecs = Math.max((Date.now() - startTime) / 1000, 1);
      const mins = elapsedSecs / 60;
      const stats = calculateWordStats(targetWords, typedWords, wordIndex, currentInput);
      setWpm(Math.round(stats.correctChars / 5 / mins));
      setCpm(Math.round(stats.correctChars / mins));
    }
  }, [typedWords, wordIndex, currentInput, timeLeft, startTime, targetWords]);

  useEffect(() => {
    if (!textContainerRef.current) return;
    const cursorEl = document.getElementById('cursor-ref');
    if (cursorEl) {
      const containerRect = textContainerRef.current.getBoundingClientRect();
      const cursorRect = cursorEl.getBoundingClientRect();
      if (cursorRect.bottom > containerRect.bottom - 40) {
        textContainerRef.current.scrollTop += 60;
      } else if (cursorRect.top < containerRect.top + 20) {
        textContainerRef.current.scrollTop -= 60;
      }
    }
  }, [wordIndex, currentInput]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      onQuit();
      return;
    }

    // Allow stepping back into an incorrect previous word when current word input is empty
    if (e.key === 'Backspace' && currentInput.length === 0 && wordIndex > 0) {
      const prevIdx = wordIndex - 1;
      if (typedWords[prevIdx] !== targetWords[prevIdx]) {
        e.preventDefault();
        const prevTyped = typedWords[prevIdx] || '';
        setWordIndex(prevIdx);
        setCurrentInput(prevTyped);
        setTypedWords(prev => prev.slice(0, prevIdx));
      }
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (finishedRef.current || targetWords.length === 0) return;

    const rawVal = e.target.value;
    if (startTime === null && rawVal.length > 0) {
      setStartTime(Date.now());
    }

    const activeTarget = targetWords[wordIndex] || '';

    // Pressing space commits the current word and unlocks the next word regardless of mistakes
    if (rawVal.includes(' ')) {
      const committedSegment = rawVal.replace(/\s+/g, '');
      if (committedSegment.length === 0 && currentInput.length === 0) {
        return;
      }

      totalKeystrokesRef.current += 1;
      if (committedSegment === activeTarget) {
        correctKeystrokesRef.current += 1;
        audioService.playSound('mech_space');
      } else {
        audioService.playSound('mech_error');
      }

      const nextCommitted = [...typedWords];
      nextCommitted[wordIndex] = committedSegment;
      const nextWordIdx = wordIndex + 1;

      if (targetWords.length - nextWordIdx <= MIN_LOOKAHEAD_WORDS) {
        appendNextParagraph();
      }

      setTypedWords(nextCommitted);
      setWordIndex(nextWordIdx);
      setCurrentInput('');
      return;
    }

    // Standard character typing / deletion within the active word
    const maxLen = activeTarget.length + MAX_WORD_OVERSHOOT;
    const boundedVal = rawVal.slice(0, maxLen);

    if (boundedVal.length > currentInput.length) {
      const added = boundedVal.slice(currentInput.length);
      for (let i = 0; i < added.length; i++) {
        const pos = currentInput.length + i;
        totalKeystrokesRef.current += 1;
        if (pos < activeTarget.length && added[i] === activeTarget[pos]) {
          correctKeystrokesRef.current += 1;
          audioService.playSound('mech_key');
        } else {
          audioService.playSound('mech_error');
        }
      }
    }

    setCurrentInput(boundedVal);
  };

  const paragraphStartSet = useMemo(() => new Set(paragraphStarts), [paragraphStarts]);

  const renderWords = () => {
    return targetWords.map((word, wIdx) => {
      const isPast = wIdx < wordIndex;
      const isCurrent = wIdx === wordIndex;
      const entered = isPast ? (typedWords[wIdx] || '') : isCurrent ? currentInput : '';
      const extraChars = entered.length > word.length ? entered.slice(word.length) : '';
      const hasWordError = isPast && entered !== word;

      return (
        <React.Fragment key={wIdx}>
          {paragraphStartSet.has(wIdx) && (
            <span className="block w-full h-3 md:h-4" aria-hidden="true" />
          )}
          <span
            className={`inline-block whitespace-nowrap mr-2 md:mr-3 my-0.5 ${
              hasWordError ? 'border-b border-red-500/70' : ''
            }`}
          >
          {word.split('').map((char, cIdx) => {
            let color = '#555';
            let bg = 'transparent';
            const isCursor = isCurrent && cIdx === currentInput.length;

            if (cIdx < entered.length) {
              if (entered[cIdx] === char) {
                color = COLORS.correct;
              } else {
                color = '#ff5555';
                bg = 'rgba(255, 68, 68, 0.22)';
              }
            } else if (isPast) {
              color = '#ff5555';
              bg = 'rgba(255, 68, 68, 0.14)';
            }

            return (
              <span
                key={cIdx}
                style={{ color, backgroundColor: bg }}
                className={`relative inline-block transition-colors duration-75 ${
                  isCursor ? 'border-b-2 md:border-b-4 border-[#f4b400] animate-pulse' : ''
                }`}
              >
                <span id={isCursor ? 'cursor-ref' : undefined}>{char}</span>
              </span>
            );
          })}

          {extraChars.split('').map((extraChar, eIdx) => (
            <span
              key={`extra-${eIdx}`}
              style={{ color: '#ff5555', backgroundColor: 'rgba(255, 68, 68, 0.28)' }}
              className="relative inline-block"
            >
              {extraChar}
            </span>
          ))}

          {isCurrent && currentInput.length >= word.length && (
            <span
              id="cursor-ref"
              className="inline-block w-1.5 h-5 md:h-7 align-middle bg-[#f4b400] animate-pulse ml-0.5"
            />
          )}
          </span>
        </React.Fragment>
      );
    });
  };

  return (
    <div
      className="absolute top-0 left-0 w-full h-full bg-black flex flex-col items-center p-3 md:p-6 pb-4 md:pb-6 z-50 animate-fade-in select-none"
      onClick={() => inputRef.current?.focus()}
    >
      <div className="w-full max-w-[1600px] flex items-center justify-between gap-3 md:gap-6 mb-2 border-2 border-[#333] px-3 md:px-5 pt-2 pb-1.5 bg-[#111] rounded-lg relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-[3px] bg-neutral-900 pointer-events-none">
          <div
            className="h-full bg-red-500 transition-[width] duration-300 ease-linear"
            style={{ width: `${Math.min(100, Math.max(0, ((60 - timeLeft) / 60) * 100))}%` }}
          />
        </div>

        <div className="flex flex-1 items-center justify-around gap-3 md:gap-6 text-sm md:text-lg">
          <div className="flex flex-col items-center leading-tight">
            <span className="text-[#888] text-[9px] md:text-[10px] tracking-wider">TIME</span>
            <span className={`font-mono font-bold ${timeLeft < 10 ? 'text-red-500 animate-pulse' : 'text-white'}`}>{timeLeft}s</span>
          </div>
          <div className="flex flex-col items-center leading-tight">
            <span className="text-[#888] text-[9px] md:text-[10px] tracking-wider">NET WPM</span>
            <span className="font-mono font-bold text-[#4facfe]">{wpm}</span>
          </div>
          <div className="flex flex-col items-center leading-tight">
            <span className="text-[#888] text-[9px] md:text-[10px] tracking-wider">CPM</span>
            <span className="font-mono font-bold text-[#e55934]">{cpm}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onQuit();
          }}
          className="shrink-0 text-[10px] md:text-xs text-[#aaa] hover:text-white px-2.5 py-1 rounded border border-[#333] hover:border-red-500/70 bg-black/50 transition-colors uppercase font-mono cursor-pointer"
        >
          ESC / Quit
        </button>
      </div>

      <div
        ref={textContainerRef}
        className="w-full max-w-[1600px] flex-1 min-h-0 bg-[#0d0d0d] border-2 md:border-4 border-white/80 rounded-lg p-4 md:p-6 overflow-y-auto leading-relaxed md:leading-loose text-[1.15rem] sm:text-[1.3rem] md:text-[1.7rem] lg:text-[2.1rem] xl:text-[2.3rem] relative shadow-[0_0_25px_rgba(255,255,255,0.06)] cursor-text select-text"
        style={{ fontFamily: '"Comic Sans MS", "Comic Sans", "Comic Neue", cursive, sans-serif' }}
        onClick={() => inputRef.current?.focus()}
      >
        {targetWords.length > 0 ? (
          renderWords()
        ) : (
          <div className="h-full flex items-center justify-center text-sm text-[#888]">
            Preparing prompt...
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        value={currentInput}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        className="opacity-0 absolute top-0 left-0 h-0 w-0 pointer-events-none"
        autoFocus
      />

      <div className="mt-1.5 text-[#777] text-xs md:text-sm text-center font-mono">
        Start typing to begin • Space advances to next word
      </div>
    </div>
  );
};

export default TypingSpeedGame;
