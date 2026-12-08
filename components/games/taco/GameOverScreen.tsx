import React from 'react';
import { Overlay } from '../../shared/Overlay';
import { Button } from '../../shared/Button';
import { RandomReveal, RandomText } from '../../shared/Visuals';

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
  isMobile = false,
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

        <h2 className="text-2xl sm:text-3xl text-red-500 mt-2 sm:mt-4 mb-1 sm:mb-2">
          <RandomText text="GAME OVER" />
        </h2>
        <div className="text-xs sm:text-sm text-[#aaa] mb-2 sm:mb-4 min-h-[32px] flex items-center justify-center">
          {message}
        </div>

        <div className="flex flex-col gap-1.5 sm:gap-2 bg-[#222] p-3 sm:p-4 rounded border border-[#333]">
          <div className="text-[10px] sm:text-xs text-[#888] uppercase">
            {isTimeScore ? 'Final Time' : 'Final Score'}
          </div>
          <div className="text-3xl sm:text-4xl text-white font-bold">
            {isCalculating ? (
              <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : isTimeScore ? (
              <span>
                {Math.floor(score / 60)}:{(score % 60).toString().padStart(2, '0')}
              </span>
            ) : (
              <RandomText text={aiScore !== undefined ? aiScore.toString() : score.toString()} />
            )}
          </div>
          {stats && <div className="text-[11px] sm:text-xs text-[#f4b400] mt-1">{stats}</div>}
        </div>

        <div className="flex gap-2 sm:gap-3 mt-3 sm:mt-4">
          {onHome && (
            <Button onClick={onHome} variant="secondary" className="flex-1 text-xs py-2 sm:py-2.5">
              HOME
            </Button>
          )}
          <Button onClick={onRestart} className="flex-1 text-xs py-2 sm:py-2.5">
            PLAY AGAIN
          </Button>
        </div>
      </RandomReveal>
    </div>
  </Overlay>
);
