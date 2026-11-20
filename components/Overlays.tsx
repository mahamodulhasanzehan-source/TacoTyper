import React, { useEffect, useState } from 'react';
import { COLORS, LEVEL_CONFIGS } from '../constants';
import type { User, FriendRequest } from '../services/firebase';
import { LeaderboardEntry } from '../types';
import { getLeaderboard, getLocalLeaderboard, subscribeLeaderboard, deleteLeaderboardEntry, fetchActiveUsers, sendFriendRequest, getFriendRequests, acceptFriendRequest, resetGlobalGameStats, isAscendingMetric } from '../services/firebase';
import { RandomReveal, RandomText } from './Visuals';
import { useSettings } from '../contexts/SettingsContext';
import { LoadingScreen } from './LoadingScreen';

interface OverlayProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

export interface ExitConfirmProps {
    onConfirm: () => void;
    onCancel: () => void;
}

export interface UsernameScreenProps {
    onSubmit: (name: string) => void;
}

export interface ModeSelectProps {
    onCompetitive: () => void;
    onUnrated: () => void;
    onBack: () => void;
}

export interface LevelSelectProps {
    onSelectLevel: (level: number) => void;
    onBack: () => void;
}

export interface LevelCompleteProps {
    levelName: string;
    message: string;
    emoji: string;
    onNext: () => void;
}

export interface GameOverProps {
    score: number;
    message: string;
    stats?: string;
    onRestart: () => void;
    onHome?: () => void;
    aiTitle?: string;
    aiScore?: number;
    isCalculating?: boolean;
    isTimeScore?: boolean;
    leaderboardOffset?: number;
    isMobile?: boolean;
}

export interface SpeedResultProps {
    wpm: number;
    cpm: number;
    accuracy: number;
    comment: string;
    onRestart: () => void;
    onHome?: () => void;
}

export interface GeneratingModalProps {
    message: string;
}

export interface BossIntroProps {
    onStart: () => void;
}

export interface PauseScreenProps {
    onResume: () => void;
    onQuit: () => void;
    onHome?: () => void;
}

export interface InfoModalProps {
    text: string;
    onClose: () => void;
}

export interface FriendsModalProps {
    onClose: () => void;
    currentUser: User;
}

export interface SettingsModalProps {
    onClose: () => void;
    username: string | null;
    onUpdateUsername: (name: string) => void;
    onLogout?: () => void;
}

export interface StartScreenProps {
    onStart: () => void;
    onInfinite: () => void;
    onUniversal: () => void;
    onSpeedTest: () => void;
    onBackToHub: () => void;
    user: User;
    isGenerating: boolean;
    username: string | null;
    onUpdateUsername: (name: string) => void;
    onLogout: () => void;
    leaderboardOffset?: number;
    isMobile?: boolean;
}

const Overlay: React.FC<OverlayProps> = ({ children, className = '', style }) => (
  <div 
    className={`absolute top-0 left-0 w-full h-full bg-black/90 text-white flex flex-col justify-center items-center z-[100] animate-fade-in p-4 overflow-y-auto transition-all duration-300 ${className}`}
    style={{ animation: 'fadeIn 0.5s ease-out forwards', ...style }}
  >
    {children}
  </div>
);

// --- Buttons ---
export const Button: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'accent' | 'pro' }> = ({ children, variant = 'primary', className = '', ...props }) => {
  let bgColor = COLORS.correct;
  if (variant === 'secondary') bgColor = COLORS.secondaryBtn;
  if (variant === 'accent') bgColor = COLORS.accent;
  if (variant === 'pro') bgColor = COLORS.pro;

  return (
    <button
      {...props}
      style={{ 
          backgroundColor: bgColor,
          fontFamily: '"Press Start 2P", cursive',
          color: 'var(--color-text)' 
      }}
      className={`text-xs md:text-sm py-2.5 px-4 md:py-3 md:px-5 border-2 md:border-[3px] border-white cursor-pointer inline-flex items-center justify-center text-center transition-all duration-150 hover:brightness-110 hover:scale-[1.02] active:scale-[0.98] box-border ${className}`}
    >
      {children}
    </button>
  );
};

// --- Leaderboard Component ---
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
    onCollapse
}) => {
    const modes = allowedModes || ['competitive', 'infinite', 'universal', 'speed'];
    const initialMode = defaultMode && modes.includes(defaultMode) ? defaultMode : modes[0];

    const [mode, setMode] = useState<string>(initialMode);
    const [entries, setEntries] = useState<LeaderboardEntry[]>(() => 
        getLocalLeaderboard(initialMode === 'speed' ? 'speed-test' : initialMode)
    );
    const [loading, setLoading] = useState(true);
    const { isAdmin } = useSettings();

    // Sync mode with defaultMode prop when it changes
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

        // Real-time Firestore stream: scores on any device sync live instantly!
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
        if (!confirm("Delete this score permanently?")) return;
        setEntries(prev => prev.filter(e => e.id !== id));
        const success = await deleteLeaderboardEntry(id);
        if (!success) fetchLeaderboard(mode);
    };

    const formatScoreValue = (entry: LeaderboardEntry) => {
        if ((mode.includes('quick_draw') && mode.endsWith('-time')) || mode.startsWith('reaction_time') || mode.startsWith('reaction-time')) {
            return `${entry.score}ms`;
        }
        if (mode === 'tower_stacker-thinnest') {
            return `${entry.score}/100`;
        }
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
        if (mode.includes('streak') || mode.startsWith('tic_tac_toe') || mode.startsWith('wordle') || mode === 'angle' || mode.startsWith('dots_and_boxes') || mode === 'nim' || mode.startsWith('pong') || mode.startsWith('connect_4')) return 'STREAK';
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
        if (mode.startsWith('tic_tac_toe')) return 'Tic Tac Toe';
        if (mode.includes('connect_4')) return 'Connect 4';
        return 'Leaderboard';
    };

    const getTabLabel = (m: string) => {
        if (tabLabels && tabLabels[m]) return tabLabels[m];
        if (m === 'competitive') return 'COMP';
        if (m === 'universal') return 'UNIV';
        if (m === 'speed') return 'SPEED';
        if (m.startsWith('minesweeper-')) return m.replace('minesweeper-', '').toUpperCase();
        if (m.startsWith('tic_tac_toe-')) return m.replace('tic_tac_toe-', '').toUpperCase();
        if (m.startsWith('wordle-')) return `${m.replace('wordle-', '')}L`;
        return m.substring(0, 7).toUpperCase();
    };

    return (
        <div className={`flex flex-col bg-[#0a0a0a] p-2.5 md:p-3.5 z-[150] shadow-[-10px_0_30px_rgba(0,0,0,0.8)] h-full overflow-hidden select-none font-sans ${className}`}>
            {/* Header with single collapse button */}
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2.5 mb-2.5 relative shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                    {onCollapse && (
                        <button 
                            onClick={onCollapse}
                            className="text-neutral-300 hover:text-white w-7 h-7 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 transition-colors cursor-pointer shadow-sm active:scale-95 shrink-0 inline-flex items-center justify-center"
                            title="Collapse Leaderboard"
                        >
                            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M8 5v14l11-7z"/>
                            </svg>
                        </button>
                    )}
                    <div className="flex items-center gap-1.5 min-w-0">
                        <svg className="w-4 h-4 text-amber-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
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
                        className={`w-7 h-7 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white transition-colors cursor-pointer active:scale-95 inline-flex items-center justify-center ${loading ? 'animate-spin text-amber-400' : ''}`}
                        title="Refresh Leaderboard"
                    >
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/>
                        </svg>
                    </button>
                    {onClose && (
                        <button 
                            onClick={onClose}
                            className="text-neutral-400 hover:text-white w-7 h-7 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 transition-colors cursor-pointer active:scale-95 inline-flex items-center justify-center"
                            title="Close Leaderboard"
                        >
                            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                <line x1="18" y1="6" x2="6" y2="18"></line>
                                <line x1="6" y1="6" x2="18" y2="18"></line>
                            </svg>
                        </button>
                    )}
                </div>
            </div>
            
            {/* Segmented Category Selector */}
            {modes.length > 1 && (
                <div className="flex items-center gap-1.5 p-1 bg-neutral-950/90 rounded-xl border border-neutral-800/90 mb-3 select-none shrink-0 overflow-x-auto custom-scrollbar shadow-inner">
                    {modes.map(m => {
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

                                    {/* Big bold highlight tracked metric! Highlight text for all statistics */}
                                    <div className="flex flex-col items-end shrink-0 pl-1">
                                        <div className="flex items-baseline gap-1.5">
                                            <span className="text-lg sm:text-xl font-black font-mono tracking-tight text-emerald-400 drop-shadow-[0_0_10px_rgba(52,211,153,0.4)]">
                                                {formatScoreValue(entry)}
                                            </span>
                                            <span className="text-[8px] sm:text-[9px] font-black uppercase tracking-wider text-emerald-300 bg-emerald-950/80 border border-emerald-500/40 px-1.5 py-0.5 rounded leading-none">
                                                {getScoreLabel()}
                                            </span>
                                        </div>
                                        {mode === 'speed' && entry.accuracy != null && (
                                            <span className={`text-[8px] font-bold px-1 rounded mt-0.5 ${entry.accuracy < 80 ? 'text-red-400 bg-red-950/50' : 'text-emerald-400 bg-emerald-950/50'}`}>
                                                {entry.accuracy}% ACC
                                            </span>
                                        )}
                                        {mode === 'competitive' && entry.levelReached && (
                                            <span className="text-[8px] text-neutral-400 font-bold mt-0.5">
                                                LVL {entry.levelReached}
                                            </span>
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

export const FriendsModal: React.FC<FriendsModalProps> = ({ onClose, currentUser }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [allUsers, setAllUsers] = useState<{uid: string, username: string, isFriend: boolean, hasPending: boolean}[]>([]);
    const [requests, setRequests] = useState<FriendRequest[]>([]);
    const [activeTab, setActiveTab] = useState<'search' | 'requests'>('search');
    const [loading, setLoading] = useState(false);
    const [feedback, setFeedback] = useState<string | null>(null);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        const reqs = await getFriendRequests(currentUser.uid);
        setRequests(reqs);
        const users = await fetchActiveUsers(currentUser.uid);
        setAllUsers(users);
        setLoading(false);
    };

    const handleSendRequest = async (toUid: string) => {
        const success = await sendFriendRequest(currentUser.uid, toUid);
        if (success) {
            setFeedback("Request Sent!");
            setAllUsers(prev => prev.map(u => u.uid === toUid ? {...u, hasPending: true} : u));
        } else {
            setFeedback("Failed to send.");
        }
        setTimeout(() => setFeedback(null), 2000);
    };

    const handleAccept = async (fromUid: string) => {
        await acceptFriendRequest(currentUser.uid, fromUid);
        setRequests(prev => prev.filter(r => r.from !== fromUid));
        setAllUsers(prev => prev.map(u => u.uid === fromUid ? {...u, isFriend: true} : u));
        setFeedback("New Friend Added!");
        setTimeout(() => setFeedback(null), 2000);
    };

    const filteredUsers = allUsers.filter(u => 
        u.username.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="absolute top-0 left-0 w-full h-full bg-black/95 z-[250] flex items-center justify-center p-4">
            <RandomReveal className="bg-[#111] border-4 border-white p-6 md:p-8 w-full max-w-md flex flex-col gap-6 h-[500px]">
                <div className="flex justify-between items-center mb-2">
                    <h2 className="text-xl md:text-2xl text-[#f4b400]"><RandomText text="Social Kitchen" /></h2>
                    <button onClick={onClose} className="text-red-500 text-xl font-bold">X</button>
                </div>

                {/* Tabs */}
                <div className="flex gap-4 border-b border-[#333] pb-2">
                    <button 
                        onClick={() => setActiveTab('search')}
                        className={`text-xs pb-1 transition-colors ${activeTab === 'search' ? 'text-white border-b-2 border-white' : 'text-[#555] hover:text-[#888]'}`}
                    >
                        FIND CHEFS
                    </button>
                    <button 
                        onClick={() => setActiveTab('requests')}
                        className={`text-xs pb-1 transition-colors relative ${activeTab === 'requests' ? 'text-white border-b-2 border-white' : 'text-[#555] hover:text-[#888]'}`}
                    >
                        REQUESTS
                        {requests.length > 0 && (
                            <span className="absolute -top-2 -right-3 bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-[8px] animate-bounce">
                                {requests.length}
                            </span>
                        )}
                    </button>
                </div>

                {feedback && <div className="text-center text-[#57a863] text-xs animate-pulse">{feedback}</div>}

                {activeTab === 'search' && (
                    <div className="flex flex-col gap-4 flex-1 overflow-hidden">
                        <div className="flex gap-2">
                            <input 
                                type="text" 
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Filter by Name..."
                                className="bg-[#000] border border-[#555] p-2 flex-1 text-white text-xs outline-none focus:border-[#f4b400]"
                                autoFocus
                            />
                        </div>
                        
                        <div className="flex-1 overflow-y-auto space-y-2 custom-scrollbar">
                            {loading ? (
                                <div className="text-center text-[#555] text-xs mt-4">Loading Chefs...</div>
                            ) : filteredUsers.length === 0 ? (
                                <div className="text-center text-[#555] text-xs mt-4">
                                    No chefs found matching "{searchTerm}".
                                </div>
                            ) : (
                                filteredUsers.map(user => (
                                    <RandomReveal key={user.uid} distance={50} className="flex justify-between items-center bg-[#1a1a1a] p-3 border border-[#333]">
                                        <div className="flex flex-col">
                                            <span className="text-xs text-white font-bold">{user.username}</span>
                                            <span className="text-[8px] text-[#666]">Chef</span>
                                        </div>
                                        {user.isFriend ? (
                                            <span className="text-[#57a863] text-[10px]">Friends ✓</span>
                                        ) : user.hasPending ? (
                                            <span className="text-[#aaa] text-[10px]">Pending...</span>
                                        ) : (
                                            <button 
                                                onClick={() => handleSendRequest(user.uid)}
                                                className="bg-[#222] hover:bg-[#333] border border-[#555] rounded-full w-6 h-6 flex items-center justify-center text-[#f4b400] transition-colors"
                                                title="Add Friend"
                                            >
                                                +
                                            </button>
                                        )}
                                    </RandomReveal>
                                ))
                            )}
                        </div>
                    </div>
                )}

                {activeTab === 'requests' && (
                    <div className="flex flex-col gap-2 flex-1 overflow-y-auto custom-scrollbar">
                        {requests.length === 0 ? (
                            <div className="text-center text-[#555] text-xs mt-10">No pending requests.</div>
                        ) : (
                            requests.map((req, idx) => (
                                <RandomReveal key={idx} className="flex justify-between items-center bg-[#1a1a1a] p-3 border border-[#333]">
                                    <div className="flex flex-col">
                                        <span className="text-xs text-white font-bold">{req.fromName}</span>
                                        <span className="text-[8px] text-[#f4b400]">Wants to connect</span>
                                    </div>
                                    <button 
                                        onClick={() => handleAccept(req.from)}
                                        className="bg-[#57a863] text-black text-[10px] px-3 py-1 border border-white hover:brightness-110"
                                    >
                                        ACCEPT
                                    </button>
                                </RandomReveal>
                            ))
                        )}
                    </div>
                )}
            </RandomReveal>
        </div>
    );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose, username, onUpdateUsername, onLogout }) => {
    const { settings, updateSettings, isAdmin, setIsAdmin } = useSettings();
    const [passwordInput, setPasswordInput] = useState('');
    const [editName, setEditName] = useState(username || '');
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

    const handleAdminLogin = (e: React.FormEvent) => {
        e.preventDefault();
        if (passwordInput === 'tacos') {
            setIsAdmin(true);
            setPasswordInput('');
        } else {
            alert("Wrong password, Chef!");
        }
    };

    const handleSaveName = () => {
        if (editName.trim().length > 0) {
            onUpdateUsername(editName.trim());
            alert("Name updated!");
        }
    };

    const handleResetPopularity = async () => {
        if (window.confirm("Are you sure you want to reset all game play counts? This cannot be undone.")) {
            const success = await resetGlobalGameStats();
            if (success) {
                alert("Game popularity has been reset!");
                window.location.reload();
            } else {
                alert("Failed to reset popularity.");
            }
        }
    };

    return (
        <div className="absolute top-0 left-0 w-full h-full bg-black/95 z-[250] flex items-center justify-center p-4">
            <RandomReveal className="bg-[#111] border-4 border-white p-6 md:p-8 w-full max-w-md flex flex-col gap-6 h-[80vh] overflow-y-auto custom-scrollbar">
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-2xl text-[#f4b400]"><RandomText text="Settings" /></h2>
                    <button onClick={onClose} className="text-red-500 text-xl font-bold">X</button>
                </div>

                <div className="flex flex-col gap-4">
                     <div className="flex flex-col gap-2 border-b border-[#333] pb-4">
                         <label className="text-sm">Player Name</label>
                         <div className="flex gap-2">
                             <input 
                                type="text" 
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                maxLength={12}
                                className="bg-black border border-[#555] flex-1 p-2 text-xs text-white outline-none focus:border-[#f4b400]"
                                placeholder="Your Name"
                             />
                             <button onClick={handleSaveName} className="bg-[#333] text-white text-xs px-3 border border-[#555] hover:bg-[#555]">
                                 SAVE
                             </button>
                         </div>
                     </div>

                     {/* Animation Speed Slider */}
                     <div className="flex flex-col gap-2 pb-4 border-b border-[#333]">
                        <div className="flex justify-between items-center">
                            <label className="text-sm">Animation Speed</label>
                            <span className="text-xs text-[#f4b400] font-bold">{settings.animDuration}s</span>
                        </div>
                        <input 
                            type="range" 
                            min="0" 
                            max="6" 
                            step="0.5"
                            value={settings.animDuration} 
                            onChange={(e) => updateSettings({ animDuration: Number(e.target.value) })}
                            className="w-full accent-[#e55934] h-2 bg-[#333] rounded-lg appearance-none cursor-pointer"
                        />
                        <div className="flex justify-between text-[10px] text-[#555]">
                            <span>Instant</span>
                            <span>Slow</span>
                        </div>
                     </div>

                    <label className="flex items-center justify-between cursor-pointer group hover:bg-[#222] p-2 rounded">
                        <div className="flex flex-col">
                            <span className="text-sm text-white">Reduced Motion</span>
                            <span className="text-[10px] text-[#aaa]">Simple fades instead of chaos</span>
                        </div>
                        <input 
                            type="checkbox" 
                            checked={settings.reducedMotion}
                            onChange={(e) => updateSettings({ reducedMotion: e.target.checked })}
                            className="w-5 h-5 accent-[#e55934]"
                        />
                    </label>

                    <div className="flex flex-col gap-3">
                         <div className="flex items-center justify-between">
                             <span className="text-sm">Visual Theme</span>
                             <div className="flex gap-2">
                                 <button 
                                    onClick={() => updateSettings({ theme: 'taco' })}
                                    className={`text-[10px] px-3 py-2 border transition-all ${settings.theme === 'taco' ? 'bg-[#e55934] border-white' : 'bg-transparent border-[#555] text-[#888]'}`}
                                 >
                                    TACO
                                 </button>
                                 <button 
                                    onClick={() => updateSettings({ theme: 'dark' })}
                                    className={`text-[10px] px-3 py-2 border transition-all ${settings.theme === 'dark' ? 'bg-white text-black border-white' : 'bg-transparent border-[#555] text-[#888]'}`}
                                 >
                                    DARK
                                 </button>
                                 <button 
                                    onClick={() => updateSettings({ theme: 'neon', neonColor: settings.neonColor || '#00ff00' })}
                                    className={`text-[10px] px-3 py-2 border transition-all font-bold ${settings.theme === 'neon' ? 'border-white text-black' : 'bg-transparent border-[#555] text-[#888]'}`}
                                    style={{ 
                                        backgroundColor: settings.theme === 'neon' ? settings.neonColor : 'transparent',
                                        boxShadow: settings.theme === 'neon' ? `0 0 10px ${settings.neonColor}` : 'none'
                                    }}
                                 >
                                    NEON
                                 </button>
                             </div>
                         </div>
                         
                         {settings.theme === 'neon' && (
                             <div className="flex items-center justify-end gap-2 animate-fade-in p-2 border border-[#333] bg-[#000]">
                                 <span className="text-[10px] text-[#aaa] mr-2">COLOR:</span>
                                 <button 
                                    onClick={() => updateSettings({ neonColor: '#00ffff' })}
                                    className="w-6 h-6 border border-white"
                                    style={{ backgroundColor: '#00ffff', boxShadow: settings.neonColor === '#00ffff' ? '0 0 8px #00ffff' : 'none' }}
                                    title="Blue"
                                 />
                                 <button 
                                    onClick={() => updateSettings({ neonColor: '#00ff00' })}
                                    className="w-6 h-6 border border-white"
                                    style={{ backgroundColor: '#00ff00', boxShadow: settings.neonColor === '#00ff00' ? '0 0 8px #00ff00' : 'none' }}
                                    title="Green"
                                 />
                                 <div className="relative group">
                                     <input 
                                        type="color" 
                                        value={settings.neonColor}
                                        onChange={(e) => updateSettings({ neonColor: e.target.value })}
                                        className="w-6 h-6 p-0 border border-white cursor-pointer"
                                        title="Custom"
                                     />
                                 </div>
                             </div>
                         )}
                    </div>
                </div>

                <div className="h-px bg-[#333] my-2"></div>

                {onLogout && (
                    <div className="border-t border-[#333] pt-4">
                        {!showLogoutConfirm ? (
                             <button 
                                onClick={() => setShowLogoutConfirm(true)}
                                className="w-full bg-[#333] text-[#ff2a2a] py-2 border border-[#ff2a2a] hover:bg-[#ff2a2a] hover:text-white transition-colors"
                             >
                                 LOG OUT
                             </button>
                        ) : (
                             <div className="flex gap-2 items-center justify-between">
                                 <span className="text-xs text-[#aaa]">Are you sure?</span>
                                 <div className="flex gap-2">
                                     <button onClick={onLogout} className="bg-[#ff2a2a] text-white px-3 py-1 text-xs hover:brightness-110">Yes</button>
                                     <button onClick={() => setShowLogoutConfirm(false)} className="bg-[#333] text-white px-3 py-1 text-xs border border-[#555]">No</button>
                                 </div>
                             </div>
                        )}
                    </div>
                )}

                <div className="mt-auto pt-4 border-t border-[#333]">
                     {isAdmin ? (
                         <div className="flex flex-col gap-4">
                             <div className="flex justify-between items-center">
                                 <span className="text-green-500 text-xs">Admin Access Active</span>
                                 <button onClick={() => setIsAdmin(false)} className="text-red-500 text-xs border border-red-500 px-2 py-1 hover:bg-red-900">Logout</button>
                             </div>
                             <div className="border border-green-500/30 p-3 bg-green-900/10 flex flex-col gap-2">
                                 <h3 className="text-green-500 text-xs font-bold mb-1">Admin Perks</h3>
                                 <button 
                                     onClick={handleResetPopularity}
                                     className="bg-[#222] text-white text-[10px] py-2 border border-[#555] hover:border-green-500 transition-colors w-full"
                                 >
                                     Reset Game Popularity
                                 </button>
                             </div>
                         </div>
                     ) : (
                         <form onSubmit={handleAdminLogin} className="flex flex-col gap-2">
                             <label className="text-[10px] text-[#555] uppercase">Admin Access</label>
                             <div className="flex gap-2">
                                 <input 
                                     type="password"
                                     value={passwordInput}
                                     onChange={(e) => setPasswordInput(e.target.value)}
                                     placeholder="Password"
                                     className="bg-black border border-[#333] flex-1 p-2 text-xs text-white outline-none focus:border-[#f4b400]"
                                 />
                                 <button type="submit" className="bg-[#333] text-white text-xs px-3 border border-[#555] hover:bg-[#555]">Login</button>
                             </div>
                         </form>
                     )}
                </div>
            </RandomReveal>
        </div>
    );
};

export const StartScreen: React.FC<StartScreenProps> = ({ 
    onStart, 
    onInfinite, 
    onUniversal, 
    onSpeedTest, 
    onBackToHub, 
    user, 
    isGenerating, 
    username, 
    onUpdateUsername, 
    onLogout,
    leaderboardOffset = 0,
    isMobile = false
}) => {
    return (
        <Overlay style={{ paddingRight: !isMobile && leaderboardOffset > 0 ? `${leaderboardOffset}px` : undefined }}>
            {/* Universal button positioned dynamically so it is never covered by the leaderboard */}
            <div 
                className="absolute top-4 z-20 transition-all duration-300"
                style={{ right: isMobile ? '88px' : `${leaderboardOffset + 16}px` }}
            >
                 <Button onClick={onUniversal} variant="secondary" className="text-xs md:text-sm shadow-md hover:scale-110">
                    Universal
                 </Button>
            </div>

            <RandomReveal className="bg-[#111] border-2 sm:border-4 border-white p-5 sm:p-8 rounded-none max-w-lg w-full text-center shadow-[6px_6px_0px_#f4b400] sm:shadow-[10px_10px_0px_#f4b400] relative mx-2">
                <h1 className="text-2xl sm:text-3xl md:text-4xl text-[#f4b400] mb-2 font-['Press_Start_2P'] tracking-tight"><RandomText text="TACO TYPER" /></h1>
                <p className="text-xs text-[#aaa] mb-6 sm:mb-8">Type fast, don't drop the food!</p>

                <div className="flex flex-col gap-3 sm:gap-4 mb-5 sm:mb-6 items-center">
                    <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-4 w-full">
                        <Button onClick={onStart} className="flex-1 hover:scale-105 text-sm sm:text-base md:text-lg py-2.5 sm:py-3">Play Standard</Button>
                        <Button onClick={onInfinite} variant="accent" className="flex-1 hover:scale-105 text-sm sm:text-base py-2.5 sm:py-3">Infinite Mode</Button>
                    </div>
                    
                    <Button onClick={onSpeedTest} variant="pro" className="w-full hover:scale-105 text-sm sm:text-base py-2.5 sm:py-3" disabled={isGenerating}>
                        {isGenerating ? 'Generating...' : 'Speed Test (AI)'}
                    </Button>
                </div>

                <div className="border-t border-[#333] pt-4 mt-4">
                    <Button onClick={onBackToHub} className="w-full bg-[#333] border-[#555] text-white hover:bg-[#444]">
                        Home
                    </Button>
                </div>
            </RandomReveal>
        </Overlay>
    );
};

export const ModeSelectScreen: React.FC<ModeSelectProps> = ({ onCompetitive, onUnrated, onBack }) => (
  <Overlay>
      <RandomReveal className="bg-[#111] border-4 border-white p-6 md:p-8 text-center max-w-md w-full">
          <h2 className="text-2xl text-[#f4b400] mb-6"><RandomText text="Select Mode" /></h2>
          <div className="flex flex-col gap-4">
              <Button onClick={onCompetitive} variant="pro" className="w-full group">
                  <div className="text-lg">COMPETITIVE</div>
                  <div className="text-[10px] text-[#ccc] mt-1 normal-case font-sans">Ranked • Time Attack • Leaderboards</div>
              </Button>
              <Button onClick={onUnrated} className="w-full group">
                  <div className="text-lg">UNRATED</div>
                  <div className="text-[10px] text-[#ccc] mt-1 normal-case font-sans">Practice • Select Level • Relax</div>
              </Button>
              <div className="mt-4 pt-4 border-t border-[#333]">
                  <Button onClick={onBack} variant="secondary" className="w-full text-xs">Back</Button>
              </div>
          </div>
      </RandomReveal>
  </Overlay>
);

export const ExitConfirmScreen: React.FC<ExitConfirmProps> = ({ onConfirm, onCancel }) => (
    <Overlay>
        <RandomReveal className="bg-[#111] border-4 border-red-500 p-8 text-center max-w-sm w-full">
            <h2 className="text-xl text-red-500 mb-4 font-bold">ABANDON KITCHEN?</h2>
            <p className="text-xs text-[#aaa] mb-8">Progress will be lost!</p>
            <div className="flex gap-4">
                <Button onClick={onConfirm} className="flex-1 bg-red-600 border-red-800 hover:bg-red-700">QUIT</Button>
                <Button onClick={onCancel} className="flex-1">STAY</Button>
            </div>
        </RandomReveal>
    </Overlay>
);

export const UsernameScreen: React.FC<UsernameScreenProps> = ({ onSubmit }) => {
    const [name, setName] = useState('');
    return (
        <Overlay>
            <RandomReveal className="bg-[#111] border-4 border-white p-8 max-w-md w-full flex flex-col items-center">
                <h2 className="text-2xl text-[#f4b400] mb-6">Who are you, Chef?</h2>
                <input 
                    type="text" 
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={12}
                    className="w-full bg-black border-2 border-[#555] p-3 text-white text-center mb-6 focus:border-[#f4b400] outline-none font-bold"
                    placeholder="ENTER NAME"
                    autoFocus
                />
                <Button onClick={() => name.trim() && onSubmit(name.trim())} disabled={!name.trim()} className="w-full">
                    CLOCK IN
                </Button>
            </RandomReveal>
        </Overlay>
    );
};

export const LevelSelectScreen: React.FC<LevelSelectProps> = ({ onSelectLevel, onBack }) => (
    <Overlay>
        <RandomReveal className="bg-[#111] border-4 border-white p-8 max-w-lg w-full text-center max-h-[80vh] overflow-y-auto custom-scrollbar">
            <h2 className="text-2xl text-[#f4b400] mb-6"><RandomText text="Select Level" /></h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2, 3, 4, 5].map(lvl => (
                    <Button 
                        key={lvl} 
                        onClick={() => onSelectLevel(lvl)}
                        className="p-4 flex flex-col items-center gap-2 group"
                    >
                        <span className="text-2xl group-hover:scale-125 transition-transform">{LEVEL_CONFIGS[lvl]?.emoji || '🍳'}</span>
                        <span className="text-xs">{LEVEL_CONFIGS[lvl]?.name || `Level ${lvl}`}</span>
                    </Button>
                ))}
            </div>
            <div className="mt-8 pt-4 border-t border-[#333]">
                <Button onClick={onBack} variant="secondary" className="w-full">Back</Button>
            </div>
        </RandomReveal>
    </Overlay>
);

export const LevelCompleteScreen: React.FC<LevelCompleteProps> = ({ levelName, message, emoji, onNext }) => (
    <Overlay>
        <RandomReveal className="bg-[#111] border-4 border-[#57a863] p-8 text-center max-w-md w-full">
            <div className="text-6xl mb-4 animate-bounce">{emoji}</div>
            <h2 className="text-2xl text-[#57a863] mb-2"><RandomText text={levelName} /></h2>
            <p className="text-sm text-white mb-8">{message}</p>
            <Button onClick={onNext} className="w-full bg-[#57a863] border-[#2e5934] animate-pulse">
                NEXT SERVICE
            </Button>
        </RandomReveal>
    </Overlay>
);

export const GameOverScreen: React.FC<GameOverProps> = ({ 
    score, 
    message, 
    stats, 
    onRestart, 
    onHome, 
    aiTitle, 
    aiScore, 
    isCalculating, 
    isTimeScore,
    leaderboardOffset = 0,
    isMobile = false
}) => (
    <Overlay style={{ paddingRight: !isMobile && leaderboardOffset > 0 ? `${leaderboardOffset}px` : undefined }}>
        <div className="flex flex-col md:flex-row gap-4 max-w-4xl w-full items-center md:items-start justify-center p-2 sm:p-4">
             <RandomReveal className="bg-[#111] border-2 sm:border-4 border-white p-5 sm:p-8 text-center w-full max-w-md md:w-[400px] flex flex-col gap-3 sm:gap-4 relative mx-2">
                {isCalculating ? (
                    <div className="absolute top-2 right-2 text-[10px] text-[#f4b400] animate-pulse">AI Analyzing...</div>
                ) : (
                    aiTitle && (
                        <div className="absolute top-0 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-[#f4b400] text-black px-4 py-1 border-2 border-white font-bold text-xs whitespace-nowrap shadow-lg rotate-[-2deg]">
                            {aiTitle}
                        </div>
                    )
                )}

                <h2 className="text-2xl sm:text-3xl text-red-500 mt-2 sm:mt-4 mb-1 sm:mb-2"><RandomText text="GAME OVER" /></h2>
                <div className="text-xs sm:text-sm text-[#aaa] mb-2 sm:mb-4 min-h-[32px] flex items-center justify-center">{message}</div>
                
                <div className="flex flex-col gap-1.5 sm:gap-2 bg-[#222] p-3 sm:p-4 rounded border border-[#333]">
                    <div className="text-[10px] sm:text-xs text-[#888] uppercase">{isTimeScore ? "Final Time" : "Final Score"}</div>
                    <div className="text-3xl sm:text-4xl text-white font-bold">
                        {isCalculating ? (
                            <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"/>
                        ) : (
                            isTimeScore ? (
                                <span>{Math.floor(score / 60)}:{(score % 60).toString().padStart(2, '0')}</span>
                            ) : (
                                <RandomText text={aiScore !== undefined ? aiScore.toString() : score.toString()} />
                            )
                        )}
                    </div>
                    {stats && <div className="text-[11px] sm:text-xs text-[#f4b400] mt-1">{stats}</div>}
                </div>

                <div className="flex gap-2 sm:gap-3 mt-3 sm:mt-4">
                    {onHome && (
                        <Button onClick={onHome} variant="secondary" className="flex-1 text-xs py-2 sm:py-2.5">HOME</Button>
                    )}
                    <Button onClick={onRestart} className="flex-1 text-xs py-2 sm:py-2.5">PLAY AGAIN</Button>
                </div>
            </RandomReveal>
        </div>
    </Overlay>
);

export const BossIntroScreen: React.FC<BossIntroProps> = ({ onStart }) => (
    <Overlay>
        <RandomReveal className="bg-[#111] border-2 sm:border-4 border-red-600 p-5 sm:p-8 text-center max-w-lg w-full shadow-[0_0_50px_rgba(255,0,0,0.3)] mx-2">
            <h1 className="text-2xl sm:text-4xl text-red-600 mb-3 sm:mb-4 font-creepster tracking-widest animate-pulse">THE RUSH</h1>
            <p className="text-xs sm:text-sm text-white mb-5 sm:mb-6 leading-relaxed sm:leading-loose">
                The dinner rush is here.<br/>
                Socialize with guests while cooking.<br/>
                <span className="text-[#f4b400]">Don't get distracted!</span>
            </p>
            <div className="flex justify-center mb-6 sm:mb-8 gap-4">
                 <span className="text-3xl sm:text-4xl animate-bounce delay-100">🍷</span>
                 <span className="text-3xl sm:text-4xl animate-bounce delay-200">🥗</span>
                 <span className="text-3xl sm:text-4xl animate-bounce delay-300">🍛</span>
            </div>
            <Button onClick={onStart} className="w-full bg-red-600 border-red-800 text-white hover:bg-red-700 hover:scale-105 text-sm sm:text-base py-2.5 sm:py-3">
                OPEN DOORS
            </Button>
        </RandomReveal>
    </Overlay>
);

export const PauseScreen: React.FC<PauseScreenProps> = ({ onResume, onQuit, onHome }) => (
    <Overlay>
        <RandomReveal className="bg-[#111] border-4 border-white p-8 text-center max-w-sm w-full">
            <h2 className="text-2xl text-[#f4b400] mb-8"><RandomText text="PAUSED" /></h2>
            <div className="flex flex-col gap-4">
                <Button onClick={onResume} className="w-full">RESUME</Button>
                {onHome && <Button onClick={onHome} className="w-full bg-[#333] border-[#555] text-white hover:bg-[#444]">HOME</Button>}
                <Button onClick={onQuit} variant="secondary" className="w-full">QUIT</Button>
            </div>
        </RandomReveal>
    </Overlay>
);

export const InfoModal: React.FC<InfoModalProps> = ({ text, onClose }) => (
    <Overlay>
        <RandomReveal className="bg-[#111] border-4 border-[#f4b400] p-6 text-center max-w-sm w-full">
            <p className="text-sm text-white mb-6 leading-relaxed">{text}</p>
            <Button onClick={onClose} className="w-full">OK</Button>
        </RandomReveal>
    </Overlay>
);

export const SpeedResultScreen: React.FC<SpeedResultProps> = ({ wpm, cpm, accuracy, comment, onRestart, onHome }) => (
    <Overlay>
        <div className="w-full max-w-md my-auto py-2">
            <RandomReveal className="bg-[#111] border-2 sm:border-4 border-[#4facfe] p-4 sm:p-6 text-center w-full rounded-lg shadow-2xl">
                <h2 className="text-xl sm:text-2xl text-[#4facfe] font-bold mb-3 tracking-wide">Speed Test Result</h2>
                
                <div className="grid grid-cols-2 gap-2 sm:gap-3 mb-3">
                    <div className="bg-[#222] p-2.5 rounded">
                        <div className="text-[10px] text-[#888] font-bold">WPM</div>
                        <div className="text-xl sm:text-2xl text-white font-bold">{wpm}</div>
                    </div>
                    <div className="bg-[#222] p-2.5 rounded">
                        <div className="text-[10px] text-[#888] font-bold">ACCURACY</div>
                        <div className={`text-xl sm:text-2xl font-bold ${accuracy >= 95 ? 'text-green-500' : accuracy >= 80 ? 'text-yellow-500' : 'text-red-500'}`}>
                            {accuracy}%
                        </div>
                    </div>
                    <div className="bg-[#222] p-2 rounded col-span-2">
                         <div className="text-[10px] text-[#888] font-bold">RAW CPM</div>
                         <div className="text-base sm:text-lg text-[#ccc] font-bold">{cpm}</div>
                    </div>
                </div>

                <div className="bg-[#1a1a1a] p-3 rounded border-l-4 border-[#f4b400] mb-4 text-left">
                    <div className="text-[10px] text-[#f4b400] font-bold mb-1 tracking-wider uppercase">Chef's Feedback:</div>
                    <p className="text-xs sm:text-sm text-gray-200 italic leading-snug">"{comment}"</p>
                </div>

                <div className="flex gap-2 sm:gap-3">
                    {onHome && (
                        <button 
                            onClick={onHome} 
                            style={{ fontFamily: '"Press Start 2P", cursive' }}
                            className="flex-1 text-xs py-3 px-3 bg-[#2a2a2a] hover:bg-[#383838] border-2 border-[#555] text-white cursor-pointer transition-all hover:scale-105 active:scale-95"
                        >
                            HOME
                        </button>
                    )}
                    <button 
                        onClick={onRestart} 
                        style={{ fontFamily: '"Press Start 2P", cursive' }}
                        className="flex-1 text-xs py-3 px-3 bg-[#4facfe] hover:bg-[#3597f0] border-2 border-[#2c7bb6] text-white cursor-pointer transition-all hover:scale-105 active:scale-95"
                    >
                        TRY AGAIN
                    </button>
                </div>
            </RandomReveal>
        </div>
    </Overlay>
);

export const GeneratingModal: React.FC<GeneratingModalProps> = ({ message }) => (
    <Overlay>
        <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-4 border-[#f4b400] border-t-transparent rounded-full animate-spin"></div>
            <div className="text-[#f4b400] text-sm animate-pulse">{message}</div>
        </div>
    </Overlay>
);