import React from 'react';
import { GameArtwork } from './GameArtwork';
import { AppId } from '../../types';

export interface GameCardItem {
  id: string;
  title: string;
  description: string;
  icon: string;
  color: string;
  accentGlow: string;
  tag: string;
  plays: number;
  action: () => void;
}

interface MiniGameCardProps {
  game: GameCardItem;
  featured?: boolean;
}

export const MiniGameCard: React.FC<MiniGameCardProps> = ({ game, featured = false }) => {
  return (
    <div
      onClick={game.action}
      className={`group relative w-full mx-auto cursor-pointer select-none rounded-2xl border-2 transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0.5 overflow-hidden flex flex-col justify-between ${
        featured
          ? 'h-[138px] sm:h-[168px] max-w-[138px] sm:max-w-[168px] p-2 sm:p-3'
          : 'h-[140px] sm:h-[165px] max-w-[140px] sm:max-w-[165px] p-2 sm:p-2.5'
      }`}
      style={{
        borderColor: game.color,
        background: game.id === 'dead-trigger'
          ? `linear-gradient(180deg, #220808 0%, #0d0303 60%, #040101 100%)`
          : `linear-gradient(180deg, #181c28 0%, #0c0e14 100%)`,
        boxShadow: game.id === 'dead-trigger'
          ? `0 5px 0 0 ${game.color}99, 0 10px 22px -4px rgba(255, 37, 37, 0.28), inset 0 1px 0 0 rgba(255, 100, 100, 0.35)`
          : `0 5px 0 0 ${game.color}66, 0 10px 20px -4px rgba(0,0,0,0.85), inset 0 1px 0 0 rgba(255,255,255,0.2)`,
      }}
    >
      {/* Top Banner: Game Name & Live Plays Counter */}
      <div className="flex items-center justify-between gap-1 z-10 w-full mb-1.5 shrink-0">
        <span
          className="text-[8px] sm:text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border shadow-sm font-sans flex items-center gap-1 truncate max-w-[68%]"
          style={{
            backgroundColor: `${game.color}28`,
            borderColor: `${game.color}88`,
            color: game.color,
          }}
        >
          {featured ? `👑 ${game.title}` : game.title}
        </span>

        <div
          className="flex items-center gap-1 text-[8px] sm:text-[9px] font-bold font-mono px-1.5 py-0.5 rounded-full bg-black/60 border border-neutral-800 shrink-0"
          style={{ color: game.color }}
        >
          <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ backgroundColor: game.color }} />
          <span>{game.plays.toLocaleString()}</span>
        </div>
      </div>

      {/* Center Artwork: Large Arcade Icon Stage */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center z-10 relative">
        <div
          className="w-full h-full rounded-xl border flex items-center justify-center overflow-hidden transition-transform duration-200 group-hover:scale-[1.03] group-active:scale-95"
          style={{
            backgroundColor: '#07090e',
            borderColor: `${game.color}99`,
            boxShadow: `0 0 14px ${game.color}28, inset 0 0 10px ${game.color}18`
          }}
        >
          <GameArtwork id={game.id as AppId} color={game.color} />
        </div>
      </div>
    </div>
  );
};
