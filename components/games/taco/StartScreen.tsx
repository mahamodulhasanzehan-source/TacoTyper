import React from 'react';
import type { User } from '../../../services/firebase';
import { Overlay } from '../../shared/Overlay';
import { Button } from '../../shared/Button';
import { RandomReveal, RandomText } from '../../shared/Visuals';

export interface StartScreenProps {
  onRunner: () => void;
  onSpeedTest: () => void;
  onTypewriter: () => void;
  onBackToHub: () => void;
  user: User;
  isGenerating: boolean;
  username: string | null;
  onUpdateUsername: (name: string) => void;
  onLogout: () => void;
  leaderboardOffset?: number;
  isMobile?: boolean;
}

export const StartScreen: React.FC<StartScreenProps> = ({
  onRunner,
  onSpeedTest,
  onTypewriter,
  onBackToHub,
  isGenerating,
  leaderboardOffset = 0,
  isMobile = false,
}) => {
  return (
    <Overlay style={{ paddingRight: !isMobile && leaderboardOffset > 0 ? `${leaderboardOffset}px` : undefined }}>
      <RandomReveal className="bg-[#111] border-2 sm:border-4 border-white p-5 sm:p-8 rounded-none max-w-lg w-full text-center shadow-[6px_6px_0px_#f4b400] sm:shadow-[10px_10px_0px_#f4b400] relative mx-2">
        <h1 className="text-2xl sm:text-3xl md:text-4xl text-[#f4b400] mb-2 font-['Press_Start_2P'] tracking-tight">
          <RandomText text="TACO TYPER" />
        </h1>
        <p className="text-xs text-[#aaa] mb-6 sm:mb-8">Test your typing speed or outlast the word rush!</p>

        <div className="flex flex-col gap-3 sm:gap-4 mb-5 sm:mb-6 items-center">
          <Button
            onClick={onSpeedTest}
            variant="pro"
            className="w-full hover:scale-105 text-base sm:text-lg py-3.5 sm:py-4 shadow-[0_0_20px_rgba(79,172,254,0.35)]"
            disabled={isGenerating}
          >
            {isGenerating ? 'Generating...' : 'Speed Test'}
          </Button>

          <Button
            onClick={onTypewriter}
            variant="secondary"
            className="w-full hover:scale-105 text-sm sm:text-base py-2.5 sm:py-3 !bg-[#12151a] !border-emerald-500 !text-emerald-300 hover:!bg-[#182026]"
          >
            3D Typewriter
          </Button>

          <Button onClick={onRunner} variant="secondary" className="w-full hover:scale-105 text-sm sm:text-base py-2.5 sm:py-3">
            Runner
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
