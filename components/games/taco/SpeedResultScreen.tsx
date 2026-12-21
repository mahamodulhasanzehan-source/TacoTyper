import React from 'react';
import { Overlay } from '../../shared/Overlay';
import { RandomReveal } from '../../shared/Visuals';

export interface SpeedResultProps {
  wpm: number;
  cpm: number;
  accuracy: number;
  comment: string;
  title?: string;
  onRestart: () => void;
  onHome?: () => void;
}

export const SpeedResultScreen: React.FC<SpeedResultProps> = ({
  wpm,
  cpm,
  accuracy,
  comment,
  title = 'Speed Test Result',
  onRestart,
  onHome,
}) => (
  <Overlay>
    <div className="w-full max-w-md my-auto py-2">
      <RandomReveal className="bg-[#111] border-2 sm:border-4 border-[#4facfe] p-4 sm:p-6 text-center w-full rounded-lg shadow-2xl">
        <h2 className="text-xl sm:text-2xl text-[#4facfe] font-bold mb-3 tracking-wide">{title}</h2>

        <div className="grid grid-cols-2 gap-2 sm:gap-3 mb-3">
          <div className="bg-[#222] p-2.5 rounded">
            <div className="text-[10px] text-[#888] font-bold">WPM</div>
            <div className="text-xl sm:text-2xl text-white font-bold">{wpm}</div>
          </div>
          <div className="bg-[#222] p-2.5 rounded">
            <div className="text-[10px] text-[#888] font-bold">ACCURACY</div>
            <div
              className={`text-xl sm:text-2xl font-bold ${
                accuracy >= 95 ? 'text-green-500' : accuracy >= 80 ? 'text-yellow-500' : 'text-red-500'
              }`}
            >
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
