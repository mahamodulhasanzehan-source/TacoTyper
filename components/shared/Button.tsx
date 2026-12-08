import React from 'react';
import { COLORS } from '../../constants';

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'accent' | 'pro' }
> = ({ children, variant = 'primary', className = '', ...props }) => {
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
        color: 'var(--color-text)',
      }}
      className={`text-xs md:text-sm py-2.5 px-4 md:py-3 md:px-5 border-2 md:border-[3px] border-white cursor-pointer inline-flex items-center justify-center text-center transition-all duration-150 hover:brightness-110 hover:scale-[1.02] active:scale-[0.98] box-border ${className}`}
    >
      {children}
    </button>
  );
};
