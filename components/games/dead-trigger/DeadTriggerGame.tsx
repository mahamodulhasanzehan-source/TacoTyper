import React, { useCallback, useEffect, useRef, useState } from 'react';
import { incrementGamePlays } from '../../../services/firebase';

interface DeadTriggerGameProps {
  onBackToHub: () => void;
  user?: unknown;
  username?: string | null;
}

export default function DeadTriggerGame({ onBackToHub }: DeadTriggerGameProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [showExitPopup, setShowExitPopup] = useState(false);
  const showExitPopupRef = useRef(false);
  const wasPointerLockedRef = useRef(false);
  const lastOpenedAtRef = useRef(0);
  const lastNonEscKeyAtRef = useRef(0);
  const iframeCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    showExitPopupRef.current = showExitPopup;
  }, [showExitPopup]);

  useEffect(() => {
    incrementGamePlays('dead_trigger');
  }, []);

  const openPopup = useCallback(() => {
    lastOpenedAtRef.current = performance.now();
    showExitPopupRef.current = true;
    setShowExitPopup(true);
    try {
      const iframeDoc = iframeRef.current?.contentDocument;
      if (iframeDoc?.pointerLockElement) {
        iframeDoc.exitPointerLock?.();
      }
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // Ignore cross-origin / pointer lock errors
    }
  }, []);

  const handleResume = useCallback(() => {
    showExitPopupRef.current = false;
    setShowExitPopup(false);
    requestAnimationFrame(() => {
      iframeRef.current?.focus();
      iframeRef.current?.contentWindow?.focus();
    });
  }, []);

  const handleExit = useCallback(() => {
    try {
      iframeRef.current?.contentDocument?.exitPointerLock?.();
      document.exitPointerLock?.();
    } catch {
      // Ignore pointer lock errors
    }
    onBackToHub();
  }, [onBackToHub]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key !== 'Escape') {
        lastNonEscKeyAtRef.current = performance.now();
        return;
      }
      if (e.repeat) return;

      // Avoid immediately closing a popup that was just opened by pointerlockchange on the same ESC press
      if (performance.now() - lastOpenedAtRef.current < 220) {
        e.preventDefault();
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      if (showExitPopupRef.current) {
        handleResume();
      } else {
        openPopup();
      }
    },
    [handleResume, openPopup]
  );

  // Listen on parent window for ESC
  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      iframeCleanupRef.current?.();
      iframeCleanupRef.current = null;
    };
  }, [handleKeyDown]);

  const attachIframeListeners = useCallback(() => {
    iframeCleanupRef.current?.();
    iframeCleanupRef.current = null;

    const iframe = iframeRef.current;
    if (!iframe) return;

    try {
      const win = iframe.contentWindow;
      const doc = iframe.contentDocument;
      if (!win || !doc) return;

      let programmaticUnlock = false;
      let programmaticUnlockTimer: number | null = null;
      const origExitPointerLock = doc.exitPointerLock?.bind(doc);

      if (origExitPointerLock) {
        doc.exitPointerLock = () => {
          programmaticUnlock = true;
          if (programmaticUnlockTimer !== null) {
            window.clearTimeout(programmaticUnlockTimer);
          }
          programmaticUnlockTimer = window.setTimeout(() => {
            programmaticUnlock = false;
            programmaticUnlockTimer = null;
          }, 150);
          return origExitPointerLock();
        };
      }

      const onPointerLockChange = () => {
        const isLocked = Boolean(doc.pointerLockElement);
        if (isLocked) {
          wasPointerLockedRef.current = true;
        } else if (wasPointerLockedRef.current) {
          wasPointerLockedRef.current = false;
          const wasProgrammatic = programmaticUnlock;
          programmaticUnlock = false;

          // Only treat pointer-lock exit as ESC when the game didn't call exitPointerLock() itself (e.g. pressing F for shop, death, chat)
          const recentNonEscKey = performance.now() - lastNonEscKeyAtRef.current < 150;
          if (!wasProgrammatic && !recentNonEscKey && document.hasFocus() && !showExitPopupRef.current) {
            openPopup();
          }
        }
      };

      win.addEventListener('keydown', handleKeyDown, true);
      doc.addEventListener('pointerlockchange', onPointerLockChange);
      win.focus();

      iframeCleanupRef.current = () => {
        try {
          if (programmaticUnlockTimer !== null) {
            window.clearTimeout(programmaticUnlockTimer);
          }
          if (origExitPointerLock) {
            doc.exitPointerLock = origExitPointerLock;
          }
          win.removeEventListener('keydown', handleKeyDown, true);
          doc.removeEventListener('pointerlockchange', onPointerLockChange);
        } catch {
          // Ignore teardown errors if iframe navigated away
        }
      };
    } catch {
      // Ignore if iframe is not accessible
    }
  }, [handleKeyDown, openPopup]);

  return (
    <div className="w-full h-full relative overflow-hidden bg-black">
      <iframe
        ref={iframeRef}
        src="/Dead Trigger.html"
        title="Dead Trigger"
        onLoad={attachIframeListeners}
        className="w-full h-full border-0 block"
        allow="fullscreen; pointer-lock; autoplay"
      />

      {showExitPopup && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dead-trigger-pause-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-neutral-800 bg-neutral-950 p-6 shadow-2xl text-center">
            <h2
              id="dead-trigger-pause-title"
              className="text-xl font-bold tracking-tight text-white"
            >
              Game Paused
            </h2>
            <p className="mt-2 text-sm text-neutral-400">
              Would you like to resume playing or exit back to the hub?
            </p>
            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleResume}
                className="flex-1 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-neutral-950 transition hover:bg-neutral-200 active:scale-[0.99] cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={handleExit}
                className="flex-1 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800 hover:text-white active:scale-[0.99] cursor-pointer"
              >
                Exit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
