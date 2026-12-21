import React, { useState, useEffect } from 'react';
import ChatWidget from '../shared/ChatWidget';
import { User, getGlobalGameStats, subscribeToGlobalUnread } from '../../services/firebase';
import { RandomReveal, RandomText } from '../shared/Visuals';
import { SettingsModal as SharedSettingsModal } from '../shared/SettingsModal';
import { FriendsModal } from '../shared/FriendsModal';
import { isMobileDevice } from '../../utils/device';
import { GlobalGameStats, AppId } from '../../types';
import { GAMES_REGISTRY } from './games.config';
import { MiniGameCard, GameCardItem } from './MiniGameCard';

interface HubScreenProps {
    user: User;
    onLaunchGame: (appId: AppId) => void;
    onLogout: () => void;
    username?: string | null;
    onUpdateUsername: (name: string) => void;
    onGoogleSignIn?: () => Promise<void>;
}

const HUB_ORDER_KEY = 'taco_hub_layout_order_v2';
const HUB_TIME_KEY = 'taco_hub_layout_time_v2';
const TEN_MINUTES_MS = 10 * 60 * 1000;

const HubScreen: React.FC<HubScreenProps> = ({
    user,
    onLaunchGame,
    onLogout,
    username,
    onUpdateUsername,
    onGoogleSignIn
}) => {
    const [showSettings, setShowSettings] = useState(false);
    const [showFriends, setShowFriends] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [stats, setStats] = useState<GlobalGameStats | null>(null);
    const [sortedGames, setSortedGames] = useState<GameCardItem[]>([]);
    const [isChatCollapsed, setIsChatCollapsed] = useState(() => {
        return localStorage.getItem('hub_chat_collapsed') !== 'false';
    });
    const [hasUnreadChat, setHasUnreadChat] = useState(false);

    const handleToggleChatCollapse = (collapsed: boolean) => {
        setIsChatCollapsed(collapsed);
        localStorage.setItem('hub_chat_collapsed', collapsed ? 'true' : 'false');
    };

    const displayableName = username || user.displayName || 'Chef';

    useEffect(() => {
        if (!user || user.isAnonymous || user.uid.startsWith('guest_')) return;
        const unsub = subscribeToGlobalUnread(user.uid, null, (unread) => {
            setHasUnreadChat(unread);
        });
        return () => {
            if (typeof unsub === 'function') unsub();
        };
    }, [user]);

    useEffect(() => {
        setIsMobile(isMobileDevice());
        const onResize = () => setIsMobile(isMobileDevice());
        window.addEventListener('resize', onResize);

        const loadStats = async () => {
            const s = await getGlobalGameStats();
            setStats(s);
        };
        loadStats();

        return () => window.removeEventListener('resize', onResize);
    }, []);

    useEffect(() => {
        if (!stats) return;

        const games: GameCardItem[] = GAMES_REGISTRY.map(game => ({
            id: game.id,
            title: game.title,
            description: game.description,
            icon: game.icon,
            color: game.color,
            accentGlow: game.accentGlow,
            tag: game.tag,
            plays: stats[game.statsKey] || 0,
            action: () => onLaunchGame(game.id)
        }));

        const sortedByPlays = [...games].sort((a, b) => b.plays - a.plays);
        const savedTimeStr = localStorage.getItem(HUB_TIME_KEY);
        const savedTime = savedTimeStr ? parseInt(savedTimeStr, 10) : 0;
        const now = Date.now();
        const isCacheValid = savedTime > 0 && now - savedTime < TEN_MINUTES_MS;

        let orderedList: GameCardItem[];

        if (isCacheValid) {
            try {
                const cachedOrder: string[] = JSON.parse(localStorage.getItem(HUB_ORDER_KEY) || '[]');
                const gameMap = new Map<string, GameCardItem>(games.map(g => [g.id, g]));

                const ordered: GameCardItem[] = [];
                cachedOrder.forEach(id => {
                    const g = gameMap.get(id);
                    if (g) {
                        ordered.push(g);
                        gameMap.delete(id);
                    }
                });
                gameMap.forEach(g => ordered.push(g));

                const totalPlaysInOrder = ordered.reduce((sum, g) => sum + g.plays, 0);
                if (ordered.length === games.length && totalPlaysInOrder > 0) {
                    orderedList = ordered;
                } else {
                    orderedList = sortedByPlays;
                    localStorage.setItem(HUB_ORDER_KEY, JSON.stringify(sortedByPlays.map(g => g.id)));
                    localStorage.setItem(HUB_TIME_KEY, now.toString());
                }
            } catch {
                orderedList = sortedByPlays;
                localStorage.setItem(HUB_ORDER_KEY, JSON.stringify(sortedByPlays.map(g => g.id)));
                localStorage.setItem(HUB_TIME_KEY, now.toString());
            }
        } else {
            orderedList = sortedByPlays;
            localStorage.setItem(HUB_ORDER_KEY, JSON.stringify(sortedByPlays.map(g => g.id)));
            localStorage.setItem(HUB_TIME_KEY, now.toString());
        }

        setSortedGames(orderedList);
    }, [stats, onLaunchGame]);

    return (
        <div className="flex h-full w-full bg-[#000] text-white overflow-hidden relative font-['Press_Start_2P']">
            <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 40% 60%, #fff 2px, transparent 2px), radial-gradient(circle at 60% 40%, #fff 2px, transparent 2px)', backgroundSize: '150px 150px' }}></div>

            <div className="flex-1 flex flex-col p-3 sm:p-4 md:p-5 relative z-10 overflow-y-auto custom-scrollbar min-w-0">

                <div className="flex justify-between items-center mb-3 sm:mb-4 gap-3">
                    <RandomReveal distance={200} className="flex flex-col gap-0.5 min-w-0">
                        <h1 className="text-lg sm:text-2xl text-[#f4b400] truncate">
                            <RandomText text="Taco Hub" />
                        </h1>
                        <span className="text-[9px] sm:text-[11px] text-[#aaa] truncate">Welcome back, {displayableName}</span>
                    </RandomReveal>

                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                        {onGoogleSignIn && (user.isAnonymous || user.uid.startsWith('guest_')) && (
                            <RandomReveal delay={0.05} distance={200}>
                                <button
                                    onClick={async () => {
                                        try {
                                            await onGoogleSignIn();
                                        } catch (err) {
                                            console.warn("Sign in error:", err);
                                        }
                                    }}
                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1a1a1a] hover:bg-[#252525] border-2 border-amber-400/70 hover:border-amber-400 rounded text-[10px] text-amber-300 font-bold transition-all hover:scale-105 shadow-sm cursor-pointer"
                                    title="Sign in with Google to save your high scores"
                                >
                                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                                        <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.3 9 5 12 5z"/>
                                        <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"/>
                                        <path fill="#FBBC05" d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.3 0-.8.2-1.6.4-2.3L1.9 7.3C.7 9.7 0 12.3 0 15.1c0 2.8.7 5.4 1.9 7.8l3.7-2.9z"/>
                                        <path fill="#34A853" d="M12 23.5c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.3-6.4-5.2L1.9 16.5C3.7 20.2 7.5 23.5 12 23.5z"/>
                                    </svg>
                                    <span>Sign In</span>
                                </button>
                            </RandomReveal>
                        )}
                        {!isMobile && (
                            <RandomReveal delay={0.1} distance={200}>
                                <button
                                    onClick={() => setShowFriends(true)}
                                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700/80 hover:border-neutral-500 text-neutral-300 hover:text-white flex items-center justify-center transition-all shadow-sm active:scale-95 cursor-pointer"
                                    title="Friends & Social"
                                >
                                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                                        <circle cx="9" cy="7" r="4"></circle>
                                        <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                                        <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                                    </svg>
                                </button>
                            </RandomReveal>
                        )}
                        <RandomReveal delay={0.2} distance={200}>
                            <button
                                onClick={() => setShowSettings(true)}
                                className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700/80 hover:border-neutral-500 text-neutral-300 hover:text-white flex items-center justify-center transition-all shadow-sm active:scale-95 cursor-pointer"
                                title="Settings & Profile"
                            >
                                {user.photoURL ? (
                                    <img
                                        src={user.photoURL}
                                        alt={user.displayName || "Profile"}
                                        className="w-7 h-7 rounded-lg object-cover shadow-sm"
                                        referrerPolicy="no-referrer"
                                    />
                                ) : (
                                    <svg className="w-4 h-4 hover:rotate-90 transition-transform duration-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                        <circle cx="12" cy="12" r="3"></circle>
                                        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
                                    </svg>
                                )}
                            </button>
                        </RandomReveal>
                    </div>
                </div>

                {/* Featured Games Row (Strictly 3 games, compact height) */}
                {sortedGames.length > 0 && (
                    <div className="mb-4 sm:mb-5 p-2.5 sm:p-3.5 rounded-2xl bg-neutral-900/90 border-2 border-amber-500/40 shadow-xl backdrop-blur-md">
                        <div className="flex items-center justify-between mb-2 px-1">
                            <div className="flex items-center gap-2 text-[10px] sm:text-xs font-black tracking-wider text-amber-400">
                                <span>⭐</span>
                                <span>Featured Games</span>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-4 items-stretch">
                            {['taco', 'dead-trigger', 'chess'].map((gameId, index) => {
                                const foundGame = sortedGames.find(g => g.id === gameId);
                                if (!foundGame) return null;
                                return (
                                    <div key={`perm-${gameId}`} className="w-full min-w-0">
                                        <RandomReveal delay={0.1 + index * 0.05} distance={200}>
                                            <MiniGameCard game={foundGame} featured />
                                        </RandomReveal>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Dense Mini Games Collection Grid */}
                {sortedGames.length > 0 && (
                    <div className="flex flex-col gap-2.5 pb-10">
                        <div className="flex items-center justify-between text-[#aaa] text-[10px] md:text-xs px-1">
                            <div className="flex items-center gap-2">
                                <span>🎮</span>
                                <span className="font-bold text-neutral-300">MINI GAMES COLLECTION</span>
                            </div>
                            <span className="font-mono text-[10px] text-neutral-500">{sortedGames.length} GAMES</span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 min-[980px]:grid-cols-4 min-[1280px]:grid-cols-5 min-[1600px]:grid-cols-6 gap-2.5 sm:gap-4">
                            {sortedGames.map((game, index) => (
                                <RandomReveal
                                    key={`collection-${game.id}`}
                                    delay={0.2 + (Math.min(index, 8) * 0.03)}
                                    distance={200}
                                >
                                    <MiniGameCard game={game} />
                                </RandomReveal>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Sidebar Chef List & Chat - Desktop Only (Collapsible) */}
            {!isMobile && (
                <div
                    className={`h-full relative z-20 hidden md:flex transition-all duration-300 ease-in-out shrink-0 ${
                        isChatCollapsed
                            ? 'w-[42px] border-l-2 border-white bg-[#0a0a0a] flex-col items-center py-3 cursor-pointer hover:bg-neutral-900 group select-none shadow-[-5px_0_15px_rgba(0,0,0,0.5)]'
                            : 'w-[300px] border-l-4 border-white bg-[#0a0a0a] shadow-[-10px_0_30px_rgba(0,0,0,0.8)]'
                    }`}
                    onClick={isChatCollapsed ? () => handleToggleChatCollapse(false) : undefined}
                    title={isChatCollapsed ? 'Click anywhere on the bar to expand Chef List' : undefined}
                >
                    {isChatCollapsed ? (
                        <div className="w-full h-full flex flex-col items-center justify-center py-4 gap-4 relative">
                            <span className="text-amber-400 group-hover:scale-125 transition-transform drop-shadow-[0_0_8px_rgba(245,158,11,0.5)] relative">
                                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                                </svg>
                                {hasUnreadChat && (
                                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-600 rounded-full border border-white animate-pulse" />
                                )}
                            </span>
                            <span
                                className="text-[10px] tracking-widest text-[#f4b400] font-black uppercase select-none group-hover:text-amber-300 transition-colors font-sans"
                                style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                            >
                                CHEF LIST
                            </span>
                        </div>
                    ) : (
                        <div className="h-full w-full relative">
                            <ChatWidget
                                user={user}
                                className="h-full border-none"
                                onCollapse={() => handleToggleChatCollapse(true)}
                            />
                        </div>
                    )}
                </div>
            )}

            {/* Modals */}
            {showSettings && (
                <SharedSettingsModal
                    onClose={() => setShowSettings(false)}
                    username={displayableName}
                    onUpdateUsername={onUpdateUsername}
                    onLogout={onLogout}
                />
            )}

            {showFriends && !isMobile && (
                <FriendsModal
                    onClose={() => setShowFriends(false)}
                    currentUser={user}
                />
            )}
        </div>
    );
};

export default HubScreen;
