import React, { useState } from 'react';
import { Overlay } from '../../shared/Overlay';
import { Button } from '../../shared/Button';
import { RandomReveal, RandomText } from '../../shared/Visuals';

export const ExitConfirmScreen: React.FC<{ onConfirm: () => void; onCancel: () => void }> = ({
  onConfirm,
  onCancel,
}) => (
  <Overlay>
    <RandomReveal className="bg-[#111] border-4 border-red-500 p-8 text-center max-w-sm w-full">
      <h2 className="text-xl text-red-500 mb-4 font-bold">ABANDON KITCHEN?</h2>
      <p className="text-xs text-[#aaa] mb-8">Progress will be lost!</p>
      <div className="flex gap-4">
        <Button onClick={onConfirm} className="flex-1 bg-red-600 border-red-800 hover:bg-red-700">
          QUIT
        </Button>
        <Button onClick={onCancel} className="flex-1">
          STAY
        </Button>
      </div>
    </RandomReveal>
  </Overlay>
);

export const UsernameScreen: React.FC<{ onSubmit: (name: string) => void }> = ({ onSubmit }) => {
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

export const PauseScreen: React.FC<{ onResume: () => void; onQuit: () => void; onHome?: () => void }> = ({
  onResume,
  onQuit,
  onHome,
}) => (
  <Overlay>
    <RandomReveal className="bg-[#111] border-4 border-white p-8 text-center max-w-sm w-full">
      <h2 className="text-2xl text-[#f4b400] mb-8">
        <RandomText text="PAUSED" />
      </h2>
      <div className="flex flex-col gap-4">
        <Button onClick={onResume} className="w-full">
          RESUME
        </Button>
        {onHome && (
          <Button onClick={onHome} className="w-full bg-[#333] border-[#555] text-white hover:bg-[#444]">
            HOME
          </Button>
        )}
        <Button onClick={onQuit} variant="secondary" className="w-full">
          QUIT
        </Button>
      </div>
    </RandomReveal>
  </Overlay>
);

export const InfoModal: React.FC<{ text: string; onClose: () => void }> = ({ text, onClose }) => (
  <Overlay>
    <RandomReveal className="bg-[#111] border-4 border-[#f4b400] p-6 text-center max-w-sm w-full">
      <p className="text-sm text-white mb-6 leading-relaxed">{text}</p>
      <Button onClick={onClose} className="w-full">
        OK
      </Button>
    </RandomReveal>
  </Overlay>
);

export const GeneratingModal: React.FC<{ message: string }> = ({ message }) => (
  <Overlay>
    <div className="flex flex-col items-center gap-4">
      <div className="w-12 h-12 border-4 border-[#f4b400] border-t-transparent rounded-full animate-spin"></div>
      <div className="text-[#f4b400] text-sm animate-pulse">{message}</div>
    </div>
  </Overlay>
);
