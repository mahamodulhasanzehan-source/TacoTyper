import React, { useState, useEffect, useRef, useCallback } from 'react';
import { audioService } from '../../services/audioService';
import { incrementGamePlays, saveLeaderboardScore } from '../../services/firebase';
import { isMobileDevice } from '../../utils/device';
import { GameLeaderboardSidebar, MobileLeaderboardButton } from '../shared/GameLeaderboardSidebar';
import { FRUIT_TYPES, FruitSVG, drawFruit } from './fruitMergeDraw';

export type { FruitDef } from './fruitMergeDraw';
export { FRUIT_TYPES, FruitSVG } from './fruitMergeDraw';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  radius: number;
  alpha: number;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  alpha: number;
}

interface FloatingScore {
  x: number;
  y: number;
  text: string;
  color: string;
  alpha: number;
}

interface PhysicsFruit {
  id: number;
  tier: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  mass: number;
  angle: number;
  omega: number;
  age: number;
  popScale: number;
}

interface FruitMergeGameProps {
  onBackToHub: () => void;
  user?: any;
  username?: string | null;
}

const LOGICAL_WIDTH = 440;
const LOGICAL_HEIGHT = 640;
const DANGER_Y = 120;
const SPAWN_Y = 58;
const WALL_PAD = 4;

export default function FruitMergeGame({ onBackToHub, user, username }: FruitMergeGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => parseInt(localStorage.getItem('suika_high_score') || '0', 10));
  const [currentTier, setCurrentTier] = useState(0);
  const [nextTier, setNextTier] = useState(1);
  const [gameOver, setGameOver] = useState(false);
  const [dangerTimer, setDangerTimer] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const [showMobileLeaderboard, setShowMobileLeaderboard] = useState(false);

  const fruitsRef = useRef<PhysicsFruit[]>([]);
  const nextFruitIdRef = useRef(1);
  const particlesRef = useRef<Particle[]>([]);
  const wavesRef = useRef<Shockwave[]>([]);
  const popupsRef = useRef<FloatingScore[]>([]);
  const scoreRef = useRef(0);
  const gameOverRef = useRef(false);
  const dangerTimeRef = useRef(0);
  const canDropRef = useRef(true);
  const dropCooldownRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPointerDownRef = useRef(false);

  const dropXRef = useRef(LOGICAL_WIDTH / 2);
  const currentTierRef = useRef(0);
  const nextTierRef = useRef(1);

  currentTierRef.current = currentTier;
  nextTierRef.current = nextTier;

  const getRandomInitialTier = () => Math.floor(Math.random() * 4);

  useEffect(() => {
    setIsMobile(isMobileDevice());
    const handleResize = () => setIsMobile(isMobileDevice());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    incrementGamePlays('fruit_merge');
    const first = getRandomInitialTier();
    const second = getRandomInitialTier();
    currentTierRef.current = first;
    nextTierRef.current = second;
    setCurrentTier(first);
    setNextTier(second);
    return () => {
      if (dropCooldownRef.current) clearTimeout(dropCooldownRef.current);
    };
  }, []);

  useEffect(() => {
    if (!gameOver || scoreRef.current <= 0) return;
    saveLeaderboardScore(
      user,
      username || user?.displayName || 'Fruit Master',
      scoreRef.current,
      'Suika Legend',
      { mistakes: 0, timeTaken: 0, ingredientsMissed: 0, rottenWordsTyped: 0, totalScore: scoreRef.current, levelReached: 1 },
      'fruit_merge'
    );
  }, [gameOver, user, username]);

  const updateCanvasScale = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(LOGICAL_WIDTH * dpr);
    canvas.height = Math.round(LOGICAL_HEIGHT * dpr);
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }, []);

  useEffect(() => {
    updateCanvasScale();
    window.addEventListener('resize', updateCanvasScale);
    return () => window.removeEventListener('resize', updateCanvasScale);
  }, [updateCanvasScale]);

  const spawnMergeEffects = (x: number, y: number, color: string, maxR: number, pts: number, count = 16) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.8 + Math.random() * 5.2;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.6,
        color,
        radius: 2.5 + Math.random() * 4.5,
        alpha: 1
      });
    }
    wavesRef.current.push({ x, y, r: maxR * 0.3, maxR: maxR * 1.45, color, alpha: 0.9 });
    popupsRef.current.push({ x, y: y - 8, text: `+${pts}`, color: '#ffffff', alpha: 1 });
  };

  const handleDrop = useCallback(() => {
    if (!canDropRef.current || gameOverRef.current) return;

    canDropRef.current = false;
    const tier = currentTierRef.current;
    const def = FRUIT_TYPES[tier];
    const clampedX = Math.max(WALL_PAD + def.radius + 2, Math.min(LOGICAL_WIDTH - WALL_PAD - def.radius - 2, dropXRef.current));

    fruitsRef.current.push({
      id: nextFruitIdRef.current++,
      tier,
      x: clampedX,
      y: SPAWN_Y,
      vx: (Math.random() - 0.5) * 0.25,
      vy: 2.5,
      r: def.radius,
      mass: def.radius * def.radius,
      angle: (Math.random() - 0.5) * 0.2,
      omega: (Math.random() - 0.5) * 0.02,
      age: 0,
      popScale: 0.85
    });

    audioService.playSound('piece_drop');

    const incoming = nextTierRef.current;
    const upcoming = getRandomInitialTier();
    currentTierRef.current = incoming;
    nextTierRef.current = upcoming;
    setCurrentTier(incoming);
    setNextTier(upcoming);

    // Clamp preview position for incoming fruit radius
    const nextR = FRUIT_TYPES[incoming].radius;
    dropXRef.current = Math.max(WALL_PAD + nextR + 2, Math.min(LOGICAL_WIDTH - WALL_PAD - nextR - 2, dropXRef.current));

    if (dropCooldownRef.current) clearTimeout(dropCooldownRef.current);
    dropCooldownRef.current = setTimeout(() => {
      if (!gameOverRef.current) canDropRef.current = true;
    }, 500);
  }, []);

  const resetGame = () => {
    if (dropCooldownRef.current) clearTimeout(dropCooldownRef.current);
    fruitsRef.current = [];
    particlesRef.current = [];
    wavesRef.current = [];
    popupsRef.current = [];
    scoreRef.current = 0;
    dangerTimeRef.current = 0;
    gameOverRef.current = false;
    canDropRef.current = true;
    dropXRef.current = LOGICAL_WIDTH / 2;

    const first = getRandomInitialTier();
    const second = getRandomInitialTier();
    currentTierRef.current = first;
    nextTierRef.current = second;
    setCurrentTier(first);
    setNextTier(second);
    setScore(0);
    setDangerTimer(0);
    setGameOver(false);
  };

  useEffect(() => {
    let animationFrameId: number;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const GRAVITY = 0.34;
    const RESTITUTION = 0.2;
    const WALL_DAMP = 0.96;
    const FLOOR_DAMP = 0.93;
    const SUB_STEPS = 8;

    let lastTimestamp = performance.now();
    let lastReportedDanger = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTimestamp) / 1000, 0.04);
      lastTimestamp = now;
      const frameScale = dt * 60;

      if (!gameOverRef.current) {
        const fruits = fruitsRef.current;
        const stepScale = frameScale / SUB_STEPS;

        for (let i = 0; i < fruits.length; i++) {
          const f = fruits[i];
          f.age += dt;
          if (f.popScale !== 1) {
            f.popScale += (1 - f.popScale) * Math.min(1, dt * 14);
            if (Math.abs(1 - f.popScale) < 0.005) f.popScale = 1;
          }
        }

        for (let step = 0; step < SUB_STEPS; step++) {
          for (let i = 0; i < fruits.length; i++) {
            const f = fruits[i];
            f.vy += GRAVITY * stepScale;
            f.x += f.vx * stepScale;
            f.y += f.vy * stepScale;
            f.angle += f.omega * stepScale;
            f.omega *= 0.996;

            if (f.x - f.r < WALL_PAD) {
              f.x = WALL_PAD + f.r;
              f.vx = Math.abs(f.vx) * RESTITUTION;
              f.vy *= WALL_DAMP;
              f.omega = -f.vy / Math.max(12, f.r) * 0.45;
            } else if (f.x + f.r > LOGICAL_WIDTH - WALL_PAD) {
              f.x = LOGICAL_WIDTH - WALL_PAD - f.r;
              f.vx = -Math.abs(f.vx) * RESTITUTION;
              f.vy *= WALL_DAMP;
              f.omega = f.vy / Math.max(12, f.r) * 0.45;
            }

            if (f.y + f.r > LOGICAL_HEIGHT - WALL_PAD) {
              f.y = LOGICAL_HEIGHT - WALL_PAD - f.r;
              if (Math.abs(f.vy) < 0.6) f.vy = 0;
              else f.vy = -f.vy * RESTITUTION;
              f.vx *= FLOOR_DAMP;
              f.omega = f.vx / Math.max(12, f.r);
            }
          }

          const toRemove = new Set<number>();
          const toAdd: PhysicsFruit[] = [];

          for (let i = 0; i < fruits.length; i++) {
            for (let j = i + 1; j < fruits.length; j++) {
              const f1 = fruits[i];
              const f2 = fruits[j];
              if (toRemove.has(f1.id) || toRemove.has(f2.id)) continue;

              const dx = f2.x - f1.x;
              const dy = f2.y - f1.y;
              const dist = Math.hypot(dx, dy);
              const minDist = f1.r + f2.r;

              if (dist < minDist && dist > 0.001) {
                if (f1.tier === f2.tier) {
                  toRemove.add(f1.id);
                  toRemove.add(f2.id);

                  const midX = (f1.x + f2.x) / 2;
                  const midY = (f1.y + f2.y) / 2;

                  if (f1.tier === FRUIT_TYPES.length - 1) {
                    const bonus = 140;
                    spawnMergeEffects(midX, midY, '#22c55e', f1.r * 1.15, bonus, 34);
                    audioService.playSound('success');
                    scoreRef.current += bonus;
                    setScore(scoreRef.current);
                    setHighScore(prev => {
                      const nextHigh = Math.max(prev, scoreRef.current);
                      localStorage.setItem('suika_high_score', String(nextHigh));
                      return nextHigh;
                    });
                  } else {
                    const nextTierIdx = f1.tier + 1;
                    const nextDef = FRUIT_TYPES[nextTierIdx];
                    const clampedMidX = Math.max(WALL_PAD + nextDef.radius, Math.min(LOGICAL_WIDTH - WALL_PAD - nextDef.radius, midX));
                    const clampedMidY = Math.min(LOGICAL_HEIGHT - WALL_PAD - nextDef.radius, midY);

                    toAdd.push({
                      id: nextFruitIdRef.current++,
                      tier: nextTierIdx,
                      x: clampedMidX,
                      y: clampedMidY,
                      vx: (f1.vx + f2.vx) * 0.35,
                      vy: (f1.vy + f2.vy) * 0.35 - 1.3,
                      r: nextDef.radius,
                      mass: nextDef.radius * nextDef.radius,
                      angle: (f1.angle + f2.angle) * 0.5,
                      omega: (f1.omega + f2.omega) * 0.4,
                      age: 0.4,
                      popScale: 1.24
                    });

                    spawnMergeEffects(clampedMidX, clampedMidY, nextDef.color, nextDef.radius, nextDef.score);
                    if (nextTierIdx >= 9) audioService.playSound('success');
                    else if (nextTierIdx >= 5) audioService.playSound('powerup');
                    else audioService.playSound('piece_land');

                    scoreRef.current += nextDef.score;
                    setScore(scoreRef.current);
                    setHighScore(prev => {
                      const nextHigh = Math.max(prev, scoreRef.current);
                      localStorage.setItem('suika_high_score', String(nextHigh));
                      return nextHigh;
                    });
                  }
                } else {
                  const nx = dx / dist;
                  const ny = dy / dist;
                  const overlap = minDist - dist;
                  const invM1 = 1 / f1.mass;
                  const invM2 = 1 / f2.mass;
                  const invSum = invM1 + invM2;

                  const push = overlap * 0.72;
                  f1.x -= nx * push * (invM1 / invSum);
                  f1.y -= ny * push * (invM1 / invSum);
                  f2.x += nx * push * (invM2 / invSum);
                  f2.y += ny * push * (invM2 / invSum);

                  const rvx = f2.vx - f1.vx;
                  const rvy = f2.vy - f1.vy;
                  const velAlongNormal = rvx * nx + rvy * ny;

                  if (velAlongNormal < 0) {
                    const impulse = (-(1 + RESTITUTION) * velAlongNormal) / invSum;
                    f1.vx -= impulse * invM1 * nx;
                    f1.vy -= impulse * invM1 * ny;
                    f2.vx += impulse * invM2 * nx;
                    f2.vy += impulse * invM2 * ny;

                    // Tangential rolling torque
                    const tx = -ny;
                    const ty = nx;
                    const velTangent = rvx * tx + rvy * ty;
                    const spinImpulse = velTangent * 0.008;
                    f1.omega -= spinImpulse * (f2.r / Math.max(18, f1.r));
                    f2.omega += spinImpulse * (f1.r / Math.max(18, f2.r));
                  }
                }
              }
            }
          }

          if (toRemove.size > 0) {
            fruitsRef.current = fruits.filter(f => !toRemove.has(f.id)).concat(toAdd);
          }
        }

        let isAboveDanger = false;
        for (const f of fruitsRef.current) {
          if (f.age > 1.2 && f.y - f.r < DANGER_Y && Math.abs(f.vy) < 0.45) {
            isAboveDanger = true;
            break;
          }
        }

        if (isAboveDanger) {
          dangerTimeRef.current += dt * 1000;
          if (dangerTimeRef.current >= 3000) {
            gameOverRef.current = true;
            setGameOver(true);
            audioService.playSound('failure');
          }
        } else if (dangerTimeRef.current > 0) {
          dangerTimeRef.current = Math.max(0, dangerTimeRef.current - dt * 2000);
        }

        if (Math.abs(dangerTimeRef.current - lastReportedDanger) > 80 || (dangerTimeRef.current === 0 && lastReportedDanger > 0)) {
          lastReportedDanger = dangerTimeRef.current;
          setDangerTimer(dangerTimeRef.current);
        }
      }

      // Render Jar Interior
      ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
      bgGrad.addColorStop(0, '#0f1014');
      bgGrad.addColorStop(1, '#09090b');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      // Subtle inner jar vertical glass shading
      const leftGlass = ctx.createLinearGradient(0, 0, 22, 0);
      leftGlass.addColorStop(0, 'rgba(255,255,255,0.06)');
      leftGlass.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = leftGlass;
      ctx.fillRect(WALL_PAD, 0, 22, LOGICAL_HEIGHT);

      const rightGlass = ctx.createLinearGradient(LOGICAL_WIDTH, 0, LOGICAL_WIDTH - 22, 0);
      rightGlass.addColorStop(0, 'rgba(255,255,255,0.06)');
      rightGlass.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rightGlass;
      ctx.fillRect(LOGICAL_WIDTH - WALL_PAD - 22, 0, 22, LOGICAL_HEIGHT);

      // Jar Walls
      ctx.fillStyle = '#27272a';
      ctx.fillRect(0, 0, WALL_PAD, LOGICAL_HEIGHT);
      ctx.fillRect(LOGICAL_WIDTH - WALL_PAD, 0, WALL_PAD, LOGICAL_HEIGHT);
      ctx.fillRect(0, LOGICAL_HEIGHT - WALL_PAD, LOGICAL_WIDTH, WALL_PAD);

      // Danger Deadline
      ctx.save();
      const dangerActive = dangerTimeRef.current > 0;
      ctx.setLineDash([8, 7]);
      ctx.strokeStyle = dangerActive ? '#ef4444' : 'rgba(113,113,122,0.55)';
      ctx.lineWidth = dangerActive ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(WALL_PAD, DANGER_Y);
      ctx.lineTo(LOGICAL_WIDTH - WALL_PAD, DANGER_Y);
      ctx.stroke();

      ctx.fillStyle = dangerActive ? '#f87171' : '#71717a';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(
        dangerActive ? `OVERFLOW ${(Math.max(0, 3 - dangerTimeRef.current / 1000)).toFixed(1)}s` : 'DEADLINE',
        12,
        DANGER_Y - 7
      );
      ctx.restore();

      // Aiming guide & active dropper preview
      if (canDropRef.current && !gameOverRef.current) {
        const tier = currentTierRef.current;
        const activeDef = FRUIT_TYPES[tier];
        const aimX = dropXRef.current;

        ctx.save();
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(aimX, SPAWN_Y);
        ctx.lineTo(aimX, LOGICAL_HEIGHT - WALL_PAD);
        ctx.stroke();
        ctx.restore();

        // Subtle landing ring at bottom-most unobstructed spot
        ctx.save();
        ctx.translate(aimX, SPAWN_Y);
        drawFruit(ctx, tier, activeDef.radius, 0, 1, 0.96);
        ctx.restore();
      }

      // Draw Fruits
      for (const f of fruitsRef.current) {
        ctx.save();
        ctx.translate(f.x, f.y);
        drawFruit(ctx, f.tier, f.r, f.angle, f.popScale, 1);
        ctx.restore();
      }

      // Draw Shockwaves
      const aliveWaves: Shockwave[] = [];
      for (const w of wavesRef.current) {
        w.r += (w.maxR - w.r) * Math.min(1, dt * 11);
        w.alpha -= dt * 2.6;
        if (w.alpha > 0) {
          ctx.save();
          ctx.globalAlpha = w.alpha;
          ctx.strokeStyle = w.color;
          ctx.lineWidth = 3 * w.alpha;
          ctx.beginPath();
          ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          aliveWaves.push(w);
        }
      }
      wavesRef.current = aliveWaves;

      // Draw Juice Particles
      const aliveParticles: Particle[] = [];
      for (const p of particlesRef.current) {
        p.x += p.vx * frameScale;
        p.y += p.vy * frameScale;
        p.vy += 0.22 * frameScale;
        p.alpha -= dt * 1.9;
        if (p.alpha > 0) {
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          aliveParticles.push(p);
        }
      }
      particlesRef.current = aliveParticles;

      // Floating Score Popups
      const alivePopups: FloatingScore[] = [];
      for (const pop of popupsRef.current) {
        pop.y -= dt * 48;
        pop.alpha -= dt * 1.5;
        if (pop.alpha > 0) {
          ctx.save();
          ctx.globalAlpha = pop.alpha;
          ctx.font = '900 16px monospace';
          ctx.textAlign = 'center';
          ctx.strokeStyle = 'rgba(0,0,0,0.75)';
          ctx.lineWidth = 3;
          ctx.strokeText(pop.text, pop.x, pop.y);
          ctx.fillStyle = pop.color;
          ctx.fillText(pop.text, pop.x, pop.y);
          ctx.restore();
          alivePopups.push(pop);
        }
      }
      popupsRef.current = alivePopups;

      animationFrameId = requestAnimationFrame(tick);
    };

    animationFrameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  const updatePointerX = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = LOGICAL_WIDTH / rect.width;
    const relativeX = (clientX - rect.left) * scaleX;
    const activeRadius = FRUIT_TYPES[currentTierRef.current].radius;
    dropXRef.current = Math.max(WALL_PAD + activeRadius + 2, Math.min(LOGICAL_WIDTH - WALL_PAD - activeRadius - 2, relativeX));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    isPointerDownRef.current = true;
    updatePointerX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (isPointerDownRef.current || e.pointerType === 'mouse') {
      updatePointerX(e.clientX);
    }
  };

  const handlePointerUp = () => {
    if (isPointerDownRef.current) {
      isPointerDownRef.current = false;
      handleDrop();
    }
  };

  return (
    <div className="flex flex-col h-full w-full bg-[#09090b] text-white font-sans select-none overflow-hidden relative">
      <header className="flex justify-between items-center w-full px-3 sm:px-5 py-2 border-b border-neutral-800 bg-[#111113] shrink-0 z-20 overflow-hidden gap-2">
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onBackToHub}
            className="flex items-center gap-1 px-2.5 py-1 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 rounded-lg text-xs font-bold text-neutral-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>←</span>
            <span className="hidden min-[380px]:inline">Hub</span>
          </button>
          <h1 className="text-xs sm:text-sm font-black tracking-[0.16em] text-emerald-400 uppercase hidden sm:block">Fruit Merge</h1>
        </div>

        <div className="flex items-center gap-3 sm:gap-5 shrink-0 whitespace-nowrap">
          <div className="text-center">
            <div className="text-[9px] uppercase tracking-wider text-neutral-500 font-mono leading-none">Score</div>
            <div className="text-sm sm:text-lg font-black text-sky-400 font-mono leading-tight">{score}</div>
          </div>
          <div className="text-center border-l border-neutral-800 pl-3 sm:pl-4">
            <div className="text-[9px] uppercase tracking-wider text-neutral-500 font-mono leading-none">Best</div>
            <div className="text-sm sm:text-lg font-black text-emerald-400 font-mono leading-tight">{highScore}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 bg-neutral-900 border border-neutral-800 px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
            <span className="text-[10px] text-neutral-400 font-mono uppercase">Next</span>
            <FruitSVG tier={nextTier} size={22} />
          </div>
          {isMobile && (
            <MobileLeaderboardButton
              hidden={!gameOver}
              onClick={() => setShowMobileLeaderboard(true)}
            />
          )}
        </div>
      </header>

      <div className="flex-1 w-full relative overflow-hidden flex flex-row min-h-0">
        <div className="flex-1 flex flex-col md:flex-row items-center justify-center p-2 sm:p-4 gap-3 md:gap-6 overflow-hidden min-h-0 min-w-0">
          <div
            ref={containerRef}
            className="relative flex items-center justify-center max-h-full aspect-[440/640] h-full max-w-[440px] rounded-xl overflow-hidden shadow-2xl border border-neutral-800 bg-black cursor-crosshair touch-none"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => { isPointerDownRef.current = false; }}
          >
            <canvas ref={canvasRef} className="w-full h-full block" />

            {dangerTimer > 500 && !gameOver && (
              <div className="absolute top-20 left-1/2 -translate-x-1/2 px-3 py-1 bg-red-600/95 text-white font-mono text-[11px] font-black rounded-md uppercase tracking-wider shadow-lg pointer-events-none z-10 border border-red-400/70">
                Overflow Warning
              </div>
            )}

            {gameOver && (
              <div className="absolute inset-0 bg-black/82 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center z-30">
                <h2 className="text-2xl sm:text-3xl font-black text-red-400 tracking-wide uppercase mb-1 font-mono">Game Over</h2>
                <p className="text-sm text-neutral-400 mb-5">Fruit crossed the deadline.</p>

                <div className="bg-[#121215] border border-neutral-800 rounded-xl p-4 w-full max-w-xs mb-6 flex justify-around font-mono">
                  <div>
                    <div className="text-[10px] text-neutral-500 uppercase">Score</div>
                    <div className="text-2xl font-black text-sky-400">{score}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-neutral-500 uppercase">Best</div>
                    <div className="text-2xl font-black text-emerald-400">{highScore}</div>
                  </div>
                </div>

                <button
                  onClick={resetGame}
                  className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm uppercase tracking-wider rounded-lg shadow-lg transition-colors active:scale-95 cursor-pointer"
                >
                  Play Again
                </button>
              </div>
            )}
          </div>

          <div className="flex md:flex-col items-center justify-center gap-1.5 md:gap-2 p-2.5 bg-[#111113] border border-neutral-800 rounded-xl shrink-0 overflow-x-auto max-w-full custom-scrollbar">
            <div className="text-[10px] text-neutral-500 font-mono uppercase tracking-[0.18em] hidden md:block text-center mb-0.5">
              Merge
            </div>
            {FRUIT_TYPES.map((fruit, idx) => (
              <div key={fruit.id} className="flex md:flex-row items-center gap-1 shrink-0" title={`${fruit.name} (+${fruit.score} pts)`}>
                <FruitSVG tier={idx} size={22} />
                {idx < FRUIT_TYPES.length - 1 && (
                  <span className="text-[9px] text-neutral-600 select-none">
                    <span className="hidden md:inline">↓</span>
                    <span className="md:hidden">→</span>
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        <GameLeaderboardSidebar
          mode="fruit_merge"
          title="Juice Masters"
          scoreLabel="SCORE"
          storageKey="fruit_merge_leaderboard_collapsed"
          isMobile={isMobile}
          showMobileLeaderboard={showMobileLeaderboard}
          onCloseMobileLeaderboard={() => setShowMobileLeaderboard(false)}
          isPlaying={!gameOver}
        />
      </div>
    </div>
  );
}
