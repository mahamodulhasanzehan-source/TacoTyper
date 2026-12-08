import React from 'react';

interface OverlayProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

export const Overlay: React.FC<OverlayProps> = ({ children, className = '', style }) => (
  <div
    className={`absolute top-0 left-0 w-full h-full bg-black/90 text-white flex flex-col justify-center items-center z-[100] animate-fade-in p-4 overflow-y-auto transition-all duration-300 ${className}`}
    style={{ animation: 'fadeIn 0.5s ease-out forwards', ...style }}
  >
    {children}
  </div>
);
