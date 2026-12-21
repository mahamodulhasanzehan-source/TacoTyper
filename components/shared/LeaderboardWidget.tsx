import React, { useEffect, useState } from 'react';
import { LeaderboardEntry } from '../../types';
import {
  getLeaderboard,
  getLocalLeaderboard,
  subscribeLeaderboard,
  deleteLeaderboardEntry,
  isAscendingMetric,
} from '../../services/firebase';
import { useSettings } from '../../contexts/SettingsContext';
import { LoadingScreen } from './LoadingScreen';

interface LeaderboardWidgetProps {
  className?: string;
  allowedModes?: string[];
  defaultMode?: string;
  tabLabels?: Record<string, string>;
  customTitle?: string;
  scoreLabel?: string;
  onClose?: () => void;
  onCollapse?: () => void;
}

export const LeaderboardWidget: React.FC<LeaderboardWidgetProps> = ({
  className = '',
  allowedModes,
  defaultMode,
  tabLabels,
  customTitle,
  scoreLabel: customScoreLabel,
  onClose,
  onCollapse,
}) => {
  const modes = allowedModes || ['speed', 'universal'];
  const initialMode = defaultMode && modes.includes(defaultMode) ? defaultMode : modes[0];

  const [mode, setMode] = useState<string>(initialMode);
  const [entries, setEntries] = useState<LeaderboardEntry[]>(() =>
    getLocalLeaderboard(initialMode === 'speed' ? 'speed-test' : initialMode)
  );
  const [loading, setLoading] = useState(true);
  const { isAdmin } = useSettings();

  useEffect(() => {
    if (defaultMode && modes.includes(defaultMode)) {
      setMode(defaultMode);
    }
  }, [defaultMode]);

  const fetchLeaderboard = async (targetMode: string = mode) => {
    setLoading(true);
    const resolvedMode = targetMode === 'speed' ? 'speed-test' : targetMode;
    const data = await getLeaderboard(resolvedMode);
    if (data && data.length > 0) {
      setEntries(data);
    } else {
      setEntries(getLocalLeaderboard(resolvedMode));
    }
    setLoading(false);
  };

  useEffect(() => {
    setLoading(true);
    const resolvedMode = mode === 'speed' ? 'speed-test' : mode;

    const unsubscribe = subscribeLeaderboard(resolvedMode, (updatedEntries) => {
      setEntries(updatedEntries);
      setLoading(false);
    });

    const handleUpdate = (e: any) => {
      if (!e.detail || !e.detail.mode || e.detail.mode === resolvedMode || e.detail.mode === mode) {
        if (e.detail?.entries && Array.isArray(e.detail.entries)) {
          setEntries(e.detail.entries);
          setLoading(false);
        } else {
          fetchLeaderboard(mode);
        }
      }
    };

    window.addEventListener('leaderboard_updated', handleUpdate);
    return () => {
      unsubscribe();
      window.removeEventListener('leaderboard_updated', handleUpdate);
    };
  }, [mode]);

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this score permanently?')) return;
    setEntries((prev) => prev.filter((e) => e.id !== id));
    const success = await deleteLeaderboardEntry(id);
    if (!success) fetchLeaderboard(mode);
  };

  const formatScoreValue = (entry: LeaderboardEntry) => {
    if (
      (mode.includes('quick_draw') && mode.endsWith('-time')) ||
      mode.startsWith('reaction_time') ||
      mode.startsWith('reaction-time')
    ) {
      return `${entry.score}ms`;
    }
    if (mode === 'tower_stacker-thinnest') return `${entry.score}/100`;
    if (mode.startsWith('finger_sumo')) {
      return `${typeof entry.score === 'number' ? entry.score.toFixed(1) : entry.score}`;
    }
    if (isAscendingMetric(mode)) {
      if (entry.score >= 1000) {
        const totalSec = entry.score / 1000;
        if (totalSec >= 60) {
          const mins = Math.floor(totalSec / 60);
          const secs = (totalSec % 60).toFixed(1);
          return `${mins}:${secs.padStart(4, '0')}`;
        }
        return `${totalSec.toFixed(2)}s`;
      }
      const mins = Math.floor(entry.score / 60);
      const secs = Math.floor(entry.score % 60);
      return mins > 0 ? `${mins}:${secs.toString().padStart(2, '0')}` : `${secs}s`;
    }
    return `${entry.score}`;
  };

  const getScoreLabel = () => {
    if (customScoreLabel) return customScoreLabel;
    if (mode === 'iq-test' || mode === 'iq_test') return 'IQ';
    if (mode.includes('quick_draw') && mode.endsWith('-time')) return 'MS';
    if (mode.startsWith('reaction_time') || mode.startsWith('reaction-time')) return 'MS';
    if (mode === 'tower_stacker-thinnest') return 'WIDTH';
    if (mode.startsWith('finger_sumo')) return 'CPS';
    if (mode === 'color_memory' || mode === 'doodle_jump' || mode === 'flappy_bird') return 'SCORE';
    if (mode === 'knife_flip') return 'KNIVES';
    if (mode === 'snake') return 'LEN';
    if (mode === 'tower_stacker') return 'FLOORS';
    if (mode === 'simon') return 'STEPS';
    if (
      mode.includes('streak') ||
      mode.startsWith('tic_tac_toe') ||
      mode.startsWith('wordle') ||
      mode === 'angle' ||
      mode.startsWith('dots_and_boxes') ||
      mode === 'nim' ||
      mode.startsWith('pong') ||
      mode.startsWith('connect_4')
    ) {
      return 'STREAK';
    }
    if (isAscendingMetric(mode)) return 'TIME';
    return 'PTS';
  };

  const getTitle = () => {
    if (isAdmin) return 'ADMIN MODE';
    if (customTitle) return customTitle;
    if (mode === 'doodle_jump') return 'Doodle Jump';
    if (mode === 'flappy_bird') return 'Flappy Bird';
    if (mode === 'iq-test' || mode === 'iq_test') return 'Top Minds';
    if (mode.includes('minesweeper')) return 'Top Defusers';
    if (mode === 'speed') return 'Fastest Hands';
    if (mode === 'typewriter') return 'Typewriter Ranks';
    if (mode === 'universal') return 'Runner Ranks';
    if (mode.startsWith('tic_tac_toe')) return 'Tic Tac Toe';
    if (mode.includes('connect_4')) return 'Connect 4';
    return 'Leaderboard';
  };

  const getTabLabel = (m: string) => {
    if (tabLabels && tabLabels[m]) return tabLabels[m];
    if (m === 'universal') return 'RUNNER';
    if (m === 'speed') return 'SPEED';
    if (m === 'typewriter') return '3D';
    if (m.startsWith('minesweeper-')) return m.replace('minesweeper-', '').toUpperCase();
    if (m.startsWith('tic_tac_toe-')) return m.replace('tic_tac_toe-', '').toUpperCase();
    if (m.startsWith('wordle-')) return `${m.replace('wordle-', '')}L`;
    return m.substring(0, 7).toUpperCase();
  };

  return (
    <div
      className={`flex flex-col bg-[#0a0a0a] p-2.5 md:p-3.5 z-[150] shadow-[-10px_0_30px_rgba(0,0,0,0.8)] h-full overflow-hidden select-none font-sans ${className}`}
    >
      <div className="flex items-center justify-between border-b border-neutral-800 pb-2.5 mb-2.5 relative shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {onCollapse && (
            <button
              onClick={onCollapse}
              className="text-neutral-300 hover:text-white w-7 h-7 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 transition-colors cursor-pointer shadow-sm active:scale-95 shrink-0 inline-flex items-center justify-center"
              title="Collapse Leaderboard"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5v14l11-7z" />
              </svg>
            </button>
          )}
          <div className="flex items-center gap-1.5 min-w-0">
            <svg
              className="w-4 h-4 text-amber-400 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path>
              <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path>
              <path d="M4 22h16"></path>
              <path d="M10 14.66V17c0 .55-.45 1-1 1H7"></path>
              <path d="M14 14.66V17c0 .55.45 1 1 1h2"></path>
              <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path>
            </svg>
            <h3 className="text-amber-400 text-xs sm:text-sm font-black uppercase tracking-wider truncate">
              {getTitle()}
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => fetchLeaderboard(mode)}
            disabled={loading}
            className={`w-7 h-7 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white transition-colors cursor-pointer active:scale-95 inline-flex items-center justify-center ${
              loading ? 'animate-spin text-amber-400' : ''
            }`}
            title="Refresh Leaderboard"
          >
            <svg
              className="w-3.5 h-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
            </svg>
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="text-neutral-400 hover:text-white w-7 h-7 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 transition-colors cursor-pointer active:scale-95 inline-flex items-center justify-center"
              title="Close Leaderboard"
            >
              <svg
                className="w-3.5 h-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          )}
        </div>
      </div>

      {modes.length > 1 && (
        <div className="flex items-center gap-1.5 p-1 bg-neutral-950/90 rounded-xl border border-neutral-800/90 mb-3 select-none shrink-0 overflow-x-auto custom-scrollbar shadow-inner">
          {modes.map((m) => {
            const isActive = mode === m;
            return (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`flex-1 min-w-[54px] py-1.5 px-2.5 rounded-lg text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-center transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-black shadow-md shadow-amber-500/30 scale-[1.02]'
                    : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
                }`}
              >
                {getTabLabel(m)}
              </button>
            );
          })}
        </div>
      )}

      {loading && entries.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center min-h-0">
          <LoadingScreen text="Loading Ranks..." color="#f4b400" compact={true} />
        </div>
      ) : entries.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center text-xs text-neutral-400 leading-relaxed px-4 min-h-0">
          <span className="text-2xl mb-1">🎮</span>
          <span>No scores recorded yet.</span>
          <span className="text-[10px] text-amber-400/80 mt-1 font-bold">Be the first to rank!</span>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto pr-1 space-y-2 custom-scrollbar min-h-0">
          {entries.map((entry, idx) => {
            const isFirst = idx === 0;
            const isSecond = idx === 1;
            const isThird = idx === 2;

            const rankBadgeClass = isFirst
              ? 'bg-gradient-to-br from-amber-300 via-amber-400 to-amber-600 text-black font-black shadow-md shadow-amber-500/40 border border-amber-300/60'
              : isSecond
              ? 'bg-gradient-to-br from-slate-200 via-slate-300 to-slate-400 text-black font-black shadow-md shadow-slate-400/30 border border-white/60'
              : isThird
              ? 'bg-gradient-to-br from-amber-600 via-amber-700 to-amber-900 text-amber-100 font-black shadow-md shadow-amber-800/30 border border-amber-600/60'
              : 'bg-neutral-850 text-neutral-400 font-bold border border-neutral-700/60';

            const cardBorderClass = isFirst
              ? 'border-amber-500/50 bg-gradient-to-r from-amber-950/30 via-neutral-900 to-neutral-900 shadow-amber-500/10'
              : isSecond
              ? 'border-slate-400/40 bg-gradient-to-r from-slate-900/30 via-neutral-900 to-neutral-900 shadow-slate-400/10'
              : isThird
              ? 'border-amber-800/40 bg-gradient-to-r from-amber-950/20 via-neutral-900 to-neutral-900 shadow-amber-800/10'
              : 'border-neutral-800/90 bg-neutral-900/70 hover:bg-neutral-850 hover:border-neutral-700';

            return (
              <div
                key={entry.id || idx}
                className={`flex flex-col p-2.5 rounded-xl border transition-all relative group shadow-sm ${cardBorderClass}`}
              >
                {isAdmin && (
                  <button
                    onClick={() => handleDelete(entry.id)}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center text-[10px] border border-white hover:bg-red-700 z-50 shadow-md"
                    title="Delete Entry"
                  >
                    ✕
                  </button>
                )}
                <div className="flex justify-between items-center gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs shadow shrink-0 ${rankBadgeClass}`}>
                      {isFirst ? '👑' : isSecond ? '🥈' : isThird ? '🥉' : `#${idx + 1}`}
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs sm:text-sm font-black text-white truncate max-w-[95px] sm:max-w-[120px]">
                        {entry.username}
                      </span>
                      {entry.title && (
                        <span className="text-[9px] text-neutral-400 italic truncate max-w-[95px] sm:max-w-[120px]">
                          "{entry.title}"
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-end shrink-0 pl-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-lg sm:text-xl font-black font-mono tracking-tight text-emerald-400 drop-shadow-[0_0_10px_rgba(52,211,153,0.4)]">
                        {formatScoreValue(entry)}
                      </span>
                      <span className="text-[8px] sm:text-[9px] font-black uppercase tracking-wider text-emerald-300 bg-emerald-950/80 border border-emerald-500/40 px-1.5 py-0.5 rounded leading-none">
                        {getScoreLabel()}
                      </span>
                    </div>
                    {(mode === 'speed' || mode === 'typewriter') && entry.accuracy != null && (
                      <span
                        className={`text-[8px] font-bold px-1 rounded mt-0.5 ${
                          entry.accuracy < 80 ? 'text-red-400 bg-red-950/50' : 'text-emerald-400 bg-emerald-950/50'
                        }`}
                      >
                        {entry.accuracy}% ACC
                      </span>
                    )}
                    {mode === 'competitive' && entry.levelReached && (
                      <span className="text-[8px] text-neutral-400 font-bold mt-0.5">LVL {entry.levelReached}</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
