import React from 'react';

export interface FruitDef {
  id: number;
  name: string;
  emoji: string;
  radius: number;
  score: number;
  color: string;
  lightColor: string;
  darkColor: string;
  accentColor: string;
}

export const FRUIT_TYPES: FruitDef[] = [
  { id: 0, name: 'Cherry', emoji: '🍒', radius: 18, score: 2, color: '#e11d48', lightColor: '#fb7185', darkColor: '#881337', accentColor: '#9f1239' },
  { id: 1, name: 'Strawberry', emoji: '🍓', radius: 25, score: 4, color: '#f43f5e', lightColor: '#fda4af', darkColor: '#9f1239', accentColor: '#be123c' },
  { id: 2, name: 'Grape', emoji: '🍇', radius: 33, score: 6, color: '#9333ea', lightColor: '#d8b4fe', darkColor: '#4c1d95', accentColor: '#6b21a8' },
  { id: 3, name: 'Dekopon', emoji: '🍊', radius: 42, score: 10, color: '#f97316', lightColor: '#fdba74', darkColor: '#9a3412', accentColor: '#c2410c' },
  { id: 4, name: 'Persimmon', emoji: '🍅', radius: 52, score: 15, color: '#ea580c', lightColor: '#fb923c', darkColor: '#7c2d12', accentColor: '#9a3412' },
  { id: 5, name: 'Apple', emoji: '🍎', radius: 63, score: 21, color: '#dc2626', lightColor: '#f87171', darkColor: '#7f1d1d', accentColor: '#991b1b' },
  { id: 6, name: 'Pear', emoji: '🍐', radius: 75, score: 28, color: '#84cc16', lightColor: '#d9f99d', darkColor: '#3f6212', accentColor: '#4d7c0f' },
  { id: 7, name: 'Peach', emoji: '🍑', radius: 88, score: 36, color: '#fb7185', lightColor: '#fecdd3', darkColor: '#be123c', accentColor: '#e11d48' },
  { id: 8, name: 'Pineapple', emoji: '🍍', radius: 102, score: 45, color: '#eab308', lightColor: '#fef08a', darkColor: '#854d0e', accentColor: '#a16207' },
  { id: 9, name: 'Melon', emoji: '🍈', radius: 118, score: 55, color: '#22c55e', lightColor: '#bbf7d0', darkColor: '#14532d', accentColor: '#15803d' },
  { id: 10, name: 'Watermelon', emoji: '🍉', radius: 136, score: 70, color: '#16a34a', lightColor: '#4ade80', darkColor: '#052e16', accentColor: '#14532d' },
];

export const FruitSVG: React.FC<{ tier: number; size?: number; className?: string }> = ({
  tier,
  size,
  className = ''
}) => {
  const fruit = FRUIT_TYPES[Math.min(tier, FRUIT_TYPES.length - 1)];
  const s = size || fruit.radius * 2;
  const hasLeaf = tier === 0 || tier === 1 || tier === 3 || tier === 4 || tier === 5 || tier === 6 || tier === 8;

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: `${s}px`, height: `${s}px` }}
      title={fruit.name}
    >
      <svg width={s} height={s} viewBox="0 0 32 32" className="drop-shadow-sm">
        <defs>
          <radialGradient id={`fg-${tier}`} cx="36%" cy="32%" r="68%">
            <stop offset="0%" stopColor={fruit.lightColor} />
            <stop offset="52%" stopColor={fruit.color} />
            <stop offset="100%" stopColor={fruit.darkColor} />
          </radialGradient>
        </defs>
        <circle cx="16" cy="17" r="12" fill={`url(#fg-${tier})`} stroke="rgba(0,0,0,0.35)" strokeWidth="0.8" />
        {tier === 10 && (
          <>
            <path d="M9 8 Q12 17 9 26" stroke="#052e16" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.6" />
            <path d="M16 5.5 Q18 17 16 28.5" stroke="#052e16" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.6" />
            <path d="M23 8 Q20 17 23 26" stroke="#052e16" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.6" />
          </>
        )}
        {hasLeaf && (
          <path d="M16 5.5 Q20 2 22 6 Q18.5 8 16 5.5Z" fill="#22c55e" stroke="#14532d" strokeWidth="0.6" />
        )}
        <ellipse cx="12" cy="12" rx="3.8" ry="2" fill="rgba(255,255,255,0.36)" transform="rotate(-32 12 12)" />
      </svg>
    </div>
  );
};

export function drawFruit(ctx: CanvasRenderingContext2D, tier: number, r: number, angle: number, scale = 1, alpha = 1) {
  const def = FRUIT_TYPES[Math.min(tier, FRUIT_TYPES.length - 1)];
  if (!def) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.scale(scale, scale);
  ctx.rotate(angle);

  const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.1, 0, 0, r);
  grad.addColorStop(0, def.lightColor);
  grad.addColorStop(0.55, def.color);
  grad.addColorStop(1, def.darkColor);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  if (tier === 1) {
    ctx.fillStyle = 'rgba(254, 240, 138, 0.72)';
    const seeds = [
      [-0.45, -0.15], [0, -0.05], [0.45, -0.15],
      [-0.32, 0.3], [0.32, 0.3], [0, 0.52], [-0.55, 0.32], [0.55, 0.32]
    ];
    for (const [sx, sy] of seeds) {
      ctx.beginPath();
      ctx.ellipse(sx * r, sy * r, r * 0.055, r * 0.085, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tier === 6) {
    ctx.fillStyle = 'rgba(63, 98, 18, 0.38)';
    for (let i = 0; i < 12; i++) {
      const a = i * 2.1;
      const d = r * (0.28 + (i % 3) * 0.22);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d, Math.max(1.2, r * 0.025), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tier === 7) {
    ctx.strokeStyle = 'rgba(190, 18, 60, 0.32)';
    ctx.lineWidth = Math.max(2, r * 0.038);
    ctx.beginPath();
    ctx.arc(r * 0.22, -r * 0.05, r * 0.78, Math.PI * 0.72, Math.PI * 1.28);
    ctx.stroke();
  } else if (tier === 8) {
    ctx.strokeStyle = 'rgba(133, 77, 14, 0.36)';
    ctx.lineWidth = Math.max(1.8, r * 0.028);
    const step = r * 0.42;
    for (let x = -r * 1.5; x <= r * 1.5; x += step) {
      ctx.beginPath();
      ctx.moveTo(x - r, -r);
      ctx.lineTo(x + r, r);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + r, -r);
      ctx.lineTo(x - r, r);
      ctx.stroke();
    }
  } else if (tier === 9) {
    ctx.strokeStyle = 'rgba(220, 252, 231, 0.28)';
    ctx.lineWidth = Math.max(1.5, r * 0.022);
    const step = r * 0.46;
    for (let x = -r * 1.4; x <= r * 1.4; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, -r);
      ctx.quadraticCurveTo(x + r * 0.25, 0, x, r);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r, x);
      ctx.quadraticCurveTo(0, x + r * 0.25, r, x);
      ctx.stroke();
    }
  } else if (tier === 10) {
    ctx.strokeStyle = 'rgba(5, 46, 22, 0.72)';
    ctx.lineWidth = Math.max(5, r * 0.095);
    ctx.lineCap = 'round';
    [-0.65, -0.32, 0, 0.32, 0.65].forEach(frac => {
      ctx.beginPath();
      ctx.moveTo(frac * r, -r * 1.05);
      ctx.quadraticCurveTo(frac * r * 1.38, 0, frac * r, r * 1.05);
      ctx.stroke();
    });
  }

  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = Math.max(2, r * 0.08);
  ctx.beginPath();
  ctx.arc(0, 0, r - ctx.lineWidth * 0.25, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();

  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.5, 0, Math.PI * 2);
  ctx.stroke();

  if (tier === 0 || tier === 5 || tier === 6) {
    ctx.strokeStyle = '#5c3a21';
    ctx.lineWidth = Math.max(1.8, r * 0.07);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.85);
    ctx.quadraticCurveTo(r * 0.14, -r * 1.02, r * 0.24, -r * 0.94);
    ctx.stroke();
  }
  if (tier === 1 || tier === 3 || tier === 4 || tier === 5 || tier === 8) {
    const leafW = tier === 8 ? r * 0.36 : r * 0.28;
    const leafH = tier === 8 ? r * 0.18 : r * 0.14;
    ctx.fillStyle = tier === 8 ? '#15803d' : '#22c55e';
    ctx.beginPath();
    ctx.ellipse(leafW * 0.55, -r * 0.88, leafW, leafH, -0.35, 0, Math.PI * 2);
    ctx.fill();
    if (tier === 1 || tier === 4 || tier === 8) {
      ctx.beginPath();
      ctx.ellipse(-leafW * 0.55, -r * 0.88, leafW * 0.9, leafH, 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.32, -r * 0.34, r * 0.28, r * 0.14, -0.58, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
