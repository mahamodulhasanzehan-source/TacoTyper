import React, { useState, useEffect, useRef, useCallback } from 'react';
import { incrementGamePlays, saveLeaderboardScore } from '../../services/firebase';
import { audioService } from '../../services/audioService';
import { GameLeaderboardSidebar, MobileLeaderboardButton } from '../shared/GameLeaderboardSidebar';
import { isMobileDevice } from '../../utils/device';
import {
  KNIFE,
  TOTAL_KNIFE_LENGTH,
  getCollisionAngleDeg,
  drawKnifeShape,
  drawLogTarget,
  getStageTargetSpeed
} from './knifeRender';

interface KnifeThrowProps {
  onBackToHub: () => void;
  user?: any;
  username?: string | null;
}

interface EmbeddedKnife {
  id: number;
  angle: number;
}

interface FlyingKnife {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  rotSpeed: number;
  isDeflecting: boolean;
}

interface ImpactRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  len: number;
  life: number;
  maxLife: number;
}

const KnifeIcon: React.FC<{ active: boolean }> = ({ active }) => (
  <svg
    width="10"
    height="22"
    viewBox="0 0 10 22"
    className={`transition-all duration-150 ${active ? 'opacity-100 scale-100' : 'opacity-20 scale-90'}`}
  >
    <polygon points="5,0 8.5,11 1.5,11" fill={active ? '#e2e8f0' : '#52525b'} />
    <rect x="0.8" y="11" width="8.4" height="2" rx="0.8" fill={active ? '#64748b' : '#3f3f46'} />
    <rect x="3" y="13" width="4" height="7" rx="1" fill={active ? '#ef4444' : '#3f3f46'} />
    <circle cx="5" cy="21" r="1.2" fill={active ? '#cbd5e1' : '#3f3f46'} />
  </svg>
);

export default function KnifeFlipGame({ onBackToHub, user, username }: KnifeThrowProps) {
  const [stage, setStage] = useState(1);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() =>
    parseInt(localStorage.getItem('knife_throw_high') || localStorage.getItem('knife_flip_high') || '0', 10)
  );
  const [stageQuota, setStageQuota] = useState(7);
  const [knivesLeft, setKnivesLeft] = useState(7);
  const [isGameOver, setIsGameOver] = useState(false);
  const [stageCleared, setStageCleared] = useState(false);

  const [isMobile, setIsMobile] = useState(false);
  const [isLeaderboardCollapsed, setIsLeaderboardCollapsed] = useState(
    () => localStorage.getItem('knife_leaderboard_collapsed') !== 'false'
  );
  const [showMobileLeaderboard, setShowMobileLeaderboard] = useState(false);

  useEffect(() => {
    setIsMobile(isMobileDevice());
  }, []);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef<number | null>(null);

  const targetAngle = useRef(0);
  const currentSpeed = useRef(1.4);
  const stageTimeRef = useRef(0);
  const stageRef = useRef(stage);
  const embeddedKnives = useRef<EmbeddedKnife[]>([]);
  const logPunch = useRef(0);
  const hitFreezeRef = useRef(0);
  const shakeRef = useRef(0);

  const flyingKnife = useRef<FlyingKnife | null>(null);
  const throwBuffered = useRef(false);
  const lastThrowTime = useRef(0);
  const isTouchingRef = useRef(false);
  const lastTouchEndTimeRef = useRef(0);
  const deflectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stageClearTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const knivesLeftRef = useRef(knivesLeft);
  const isGameOverRef = useRef(isGameOver);
  const stageClearedRef = useRef(stageCleared);
  stageRef.current = stage;
  knivesLeftRef.current = knivesLeft;
  isGameOverRef.current = isGameOver;
  stageClearedRef.current = stageCleared;

  const particles = useRef<Particle[]>([]);
  const rings = useRef<ImpactRing[]>([]);

  const clearPendingTimers = useCallback(() => {
    if (deflectTimeoutRef.current) {
      clearTimeout(deflectTimeoutRef.current);
      deflectTimeoutRef.current = null;
    }
    if (stageClearTimeoutRef.current) {
      clearTimeout(stageClearTimeoutRef.current);
      stageClearTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    incrementGamePlays('knife_flip');
    return () => clearPendingTimers();
  }, [clearPendingTimers]);

  useEffect(() => {
    if (!isGameOver || score <= 0) return;
    const guestUid = localStorage.getItem('taco_guest_uid') || localStorage.getItem('guest_uid') || 'guest_' + Math.random().toString(36).substring(2, 9);
    const guestName = localStorage.getItem('taco_guest_name') || 'Blade Master';
    const currentUser = user || { uid: guestUid, displayName: guestName, isAnonymous: true };
    saveLeaderboardScore(
      currentUser,
      username || user?.displayName || guestName,
      score,
      `Stage ${stage} Ninja`,
      { mistakes: 0, timeTaken: 0, ingredientsMissed: 0, rottenWordsTyped: 0, totalScore: score, levelReached: stage },
      'knife_flip'
    );
  }, [isGameOver, score, stage, user, username]);

  const initStage = useCallback((stg: number) => {
    clearPendingTimers();
    const quota = Math.min(10, 6 + Math.floor(stg * 0.7));
    setStageQuota(quota);
    setKnivesLeft(quota);
    knivesLeftRef.current = quota;
    setStageCleared(false);
    stageClearedRef.current = false;
    setIsGameOver(false);
    isGameOverRef.current = false;
    flyingKnife.current = null;
    throwBuffered.current = false;
    particles.current = [];
    rings.current = [];
    logPunch.current = 0;
    hitFreezeRef.current = 0;
    shakeRef.current = 0;
    stageTimeRef.current = 0;

    const obstacles: EmbeddedKnife[] = [];
    const obstacleCount = Math.min(4, Math.floor((stg - 1) / 2));
    for (let i = 0; i < obstacleCount; i++) {
      let ang = (360 / Math.max(1, obstacleCount)) * i + (Math.random() * 16 - 8);
      ang = ((ang % 360) + 360) % 360;
      if (Math.min(ang, 360 - ang) < 28) {
        ang = (ang + 38) % 360;
      }
      obstacles.push({ id: i + Math.random(), angle: ang });
    }
    embeddedKnives.current = obstacles;
    currentSpeed.current = getStageTargetSpeed(stg, 0);
  }, [clearPendingTimers]);

  useEffect(() => {
    initStage(stage);
  }, [stage, initStage]);

  const resetGame = () => {
    clearPendingTimers();
    setScore(0);
    setStage(1);
    initStage(1);
  };

  const launchKnife = useCallback(() => {
    if (isGameOverRef.current || stageClearedRef.current || knivesLeftRef.current <= 0) return;

    const canvas = canvasRef.current;
    const w = canvas ? canvas.width : 400;
    const h = canvas ? canvas.height : 600;

    knivesLeftRef.current = Math.max(0, knivesLeftRef.current - 1);
    setKnivesLeft(knivesLeftRef.current);

    const targetRadius = Math.min(68, w * 0.18);
    const playDistance = Math.min(300, Math.max(220, h * 0.46));
    const targetCenterY = Math.max(120, (h - playDistance) * 0.42);
    const readyY = targetCenterY + playDistance;
    const woodSurfaceY = targetCenterY + targetRadius - KNIFE.embedDepth;
    const travelDist = readyY - woodSurfaceY;

    const FLIGHT_TIME = 0.095;
    flyingKnife.current = {
      x: w / 2,
      y: readyY,
      vx: 0,
      vy: -travelDist / FLIGHT_TIME,
      rotation: 0,
      rotSpeed: 0,
      isDeflecting: false
    };

    audioService.playSound('piece_drop');
  }, []);

  const handleThrow = useCallback(() => {
    const now = performance.now();
    if (now - lastThrowTime.current < 35) return;
    lastThrowTime.current = now;

    if (isGameOverRef.current || stageClearedRef.current || knivesLeftRef.current <= 0) return;

    if (flyingKnife.current !== null && !flyingKnife.current.isDeflecting) {
      throwBuffered.current = true;
      return;
    }
    launchKnife();
  }, [launchKnife]);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (e.pointerType === 'touch') {
      isTouchingRef.current = true;
      e.preventDefault();
      handleThrow();
      return;
    }
    if (e.pointerType === 'mouse') {
      if (isTouchingRef.current || performance.now() - lastTouchEndTimeRef.current < 600) return;
      if (e.button === 0) {
        e.preventDefault();
        handleThrow();
      }
      return;
    }
    if (e.button === 0) {
      e.preventDefault();
      handleThrow();
    }
  }, [handleThrow]);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (e.pointerType === 'touch') {
      isTouchingRef.current = false;
      lastTouchEndTimeRef.current = performance.now();
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let lastNow = performance.now();

    const render = (now: number) => {
      const rawDt = Math.min((now - lastNow) / 1000, 0.04);
      lastNow = now;

      let dt = rawDt;
      if (hitFreezeRef.current > 0) {
        hitFreezeRef.current = Math.max(0, hitFreezeRef.current - rawDt);
        dt = rawDt * 0.2;
      }

      const w = canvas.width;
      const h = canvas.height;
      const targetRadius = Math.min(68, w * 0.18);
      const collisionAngle = getCollisionAngleDeg(targetRadius);

      const playDistance = Math.min(300, Math.max(220, h * 0.46));
      const baseY = Math.max(120, (h - playDistance) * 0.42);
      if (logPunch.current > 0) logPunch.current = Math.max(0, logPunch.current - rawDt * 30);
      if (shakeRef.current > 0) shakeRef.current = Math.max(0, shakeRef.current - rawDt * 24);

      const shakeX = shakeRef.current > 0 ? (Math.random() - 0.5) * shakeRef.current * 2 : 0;
      const shakeY = shakeRef.current > 0 ? (Math.random() - 0.5) * shakeRef.current * 2 : 0;

      const targetCenter = { x: w / 2 + shakeX, y: baseY - logPunch.current + shakeY };
      const readyY = baseY + playDistance;

      if (!isGameOverRef.current && !stageClearedRef.current) {
        stageTimeRef.current += dt;
        const desiredSpeed = getStageTargetSpeed(stageRef.current, stageTimeRef.current);
        currentSpeed.current += (desiredSpeed - currentSpeed.current) * Math.min(1, dt * 4.5);
        targetAngle.current = (targetAngle.current + currentSpeed.current * (dt * 60)) % 360;
      }

      if (flyingKnife.current) {
        const k = flyingKnife.current;
        if (!k.isDeflecting) {
          k.y += k.vy * dt;

          const pommelContactY = targetCenter.y + targetRadius + (TOTAL_KNIFE_LENGTH - KNIFE.embedDepth - 14);
          const woodSurfaceY = targetCenter.y + targetRadius - KNIFE.embedDepth;

          if (k.y <= pommelContactY) {
            let hitObstacle = false;
            let obstacleDiff = 0;

            for (const ek of embeddedKnives.current) {
              const worldAngle = (((targetAngle.current + ek.angle) % 360) + 360) % 360;
              const diff = Math.min(worldAngle, 360 - worldAngle);
              if (diff < collisionAngle) {
                hitObstacle = true;
                obstacleDiff = worldAngle > 180 ? -(360 - worldAngle) : worldAngle;
                break;
              }
            }

            if (hitObstacle) {
              k.isDeflecting = true;
              throwBuffered.current = false;
              k.y = pommelContactY;
              const bounceDir = obstacleDiff >= 0 ? 1 : -1;
              k.vx = bounceDir * (230 + Math.random() * 110);
              k.vy = 380 + Math.random() * 90;
              k.rotSpeed = bounceDir * (14 + Math.random() * 6);
              shakeRef.current = 7;
              hitFreezeRef.current = 0.04;

              audioService.playSound('knife_deflect');
              isGameOverRef.current = true;

              rings.current.push({
                x: k.x,
                y: pommelContactY,
                r: 6,
                maxR: 54,
                color: '#ef4444',
                life: 0.35,
                maxLife: 0.35
              });

              for (let i = 0; i < 20; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = 130 + Math.random() * 320;
                particles.current.push({
                  x: k.x,
                  y: pommelContactY,
                  vx: Math.cos(angle) * speed,
                  vy: Math.sin(angle) * speed + 40,
                  color: i % 3 === 0 ? '#ffffff' : '#f87171',
                  size: 1.8 + Math.random() * 1.8,
                  len: 6 + Math.random() * 6,
                  life: 0.5,
                  maxLife: 0.5
                });
              }

              deflectTimeoutRef.current = setTimeout(() => {
                deflectTimeoutRef.current = null;
                setIsGameOver(true);
              }, 680);
            } else if (k.y <= woodSurfaceY) {
              k.y = woodSurfaceY;
              const impactAngle = ((360 - (targetAngle.current % 360)) % 360 + 360) % 360;
              embeddedKnives.current.push({ id: Math.random(), angle: impactAngle });
              flyingKnife.current = null;

              audioService.playSound('knife_hit');
              logPunch.current = 4.5;
              hitFreezeRef.current = 0.025;

              rings.current.push({
                x: targetCenter.x,
                y: targetCenter.y + targetRadius - 4,
                r: 4,
                maxR: 32,
                color: '#f8fafc',
                life: 0.24,
                maxLife: 0.24
              });

              for (let i = 0; i < 12; i++) {
                particles.current.push({
                  x: targetCenter.x,
                  y: targetCenter.y + targetRadius - 2,
                  vx: (Math.random() - 0.5) * 210,
                  vy: Math.random() * 140 + 40,
                  color: i % 2 === 0 ? '#c88240' : '#eab372',
                  size: 2 + Math.random() * 1.8,
                  len: 5 + Math.random() * 5,
                  life: 0.42,
                  maxLife: 0.42
                });
              }

              setScore(prev => {
                const nextScore = prev + 1;
                setHighScore(hs => {
                  if (nextScore > hs) {
                    localStorage.setItem('knife_throw_high', String(nextScore));
                    return nextScore;
                  }
                  return hs;
                });
                return nextScore;
              });

              if (knivesLeftRef.current <= 0) {
                setStageCleared(true);
                stageClearedRef.current = true;
                throwBuffered.current = false;
                audioService.playSound('success');
                stageClearTimeoutRef.current = setTimeout(() => {
                  stageClearTimeoutRef.current = null;
                  setStage(s => s + 1);
                }, 900);
              } else if (throwBuffered.current) {
                throwBuffered.current = false;
                launchKnife();
              }
            }
          }
        } else {
          k.vy += 980 * rawDt;
          k.x += k.vx * rawDt;
          k.y += k.vy * rawDt;
          k.rotation += k.rotSpeed * rawDt;
        }
      }

      for (let i = particles.current.length - 1; i >= 0; i--) {
        const p = particles.current[i];
        p.x += p.vx * rawDt;
        p.y += p.vy * rawDt;
        p.vy += 420 * rawDt;
        p.life -= rawDt;
        if (p.life <= 0) particles.current.splice(i, 1);
      }

      for (let i = rings.current.length - 1; i >= 0; i--) {
        const ring = rings.current[i];
        ring.life -= rawDt;
        const progress = 1 - Math.max(0, ring.life / ring.maxLife);
        ring.r = ring.maxR * (0.2 + 0.8 * progress);
        if (ring.life <= 0) rings.current.splice(i, 1);
      }

      ctx.clearRect(0, 0, w, h);

      const bgGrad = ctx.createRadialGradient(w / 2, baseY, 16, w / 2, baseY, h * 0.85);
      bgGrad.addColorStop(0, '#18181c');
      bgGrad.addColorStop(1, '#09090b');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(targetCenter.x, targetCenter.y);
      ctx.rotate((targetAngle.current * Math.PI) / 180);

      embeddedKnives.current.forEach(knife => {
        ctx.save();
        ctx.rotate((knife.angle * Math.PI) / 180);
        ctx.translate(0, targetRadius - KNIFE.embedDepth);
        drawKnifeShape(ctx, 1, true);
        ctx.restore();
      });

      drawLogTarget(ctx, targetRadius);
      ctx.restore();

      if (flyingKnife.current) {
        const k = flyingKnife.current;
        ctx.save();
        ctx.translate(k.x, k.y);
        ctx.rotate(k.rotation);
        if (k.isDeflecting) ctx.translate(0, -TOTAL_KNIFE_LENGTH / 2);
        drawKnifeShape(ctx, 1, true);
        ctx.restore();
      } else if (knivesLeft > 0 && !isGameOver && !stageCleared) {
        ctx.save();
        ctx.translate(w / 2, readyY);
        drawKnifeShape(ctx, 1, true);
        ctx.restore();
      }

      rings.current.forEach(ring => {
        const alpha = Math.max(0, ring.life / ring.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha * 0.7;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 2.5 * alpha;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      particles.current.forEach(p => {
        const alpha = Math.max(0, p.life / p.maxLife);
        const angle = Math.atan2(p.vy, p.vx);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(angle) * p.len, p.y - Math.sin(angle) * p.len);
        ctx.stroke();
        ctx.restore();
      });

      animRef.current = requestAnimationFrame(render);
    };

    animRef.current = requestAnimationFrame(render);
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [launchKnife, knivesLeft, isGameOver, stageCleared]);

  useEffect(() => {
    const container = containerRef.current;
    const syncCanvas = () => {
      setIsMobile(isMobileDevice());
      const canvas = canvasRef.current;
      if (!canvas || !container) return;
      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
    };
    syncCanvas();
    const ro = container ? new ResizeObserver(syncCanvas) : null;
    if (ro && container) ro.observe(container);
    window.addEventListener('resize', syncCanvas);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncCanvas);
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;
      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
    }, 320);
    return () => clearTimeout(timer);
  }, [isLeaderboardCollapsed]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const onTouchStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, [role="button"], a')) return;
      if (e.cancelable) e.preventDefault();
    };
    container.addEventListener('touchstart', onTouchStart, { passive: false });
    return () => container.removeEventListener('touchstart', onTouchStart);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleThrow();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleThrow]);

  return (
    <div className="w-full h-screen flex flex-col bg-[#09090b] text-white select-none overflow-hidden font-sans touch-none">
      <header
        className="flex items-center justify-between px-3 sm:px-4 py-2 bg-[#111113] border-b border-neutral-800 z-20 shrink-0 w-full overflow-hidden gap-2"
        onPointerDown={e => e.stopPropagation()}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 min-w-0 shrink">
          <button
            onClick={onBackToHub}
            className="px-2.5 py-1 bg-neutral-900 hover:bg-neutral-800 text-xs font-bold rounded-lg border border-neutral-700 text-neutral-300 hover:text-white whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
          >
            <span>←</span>
            <span className="hidden min-[380px]:inline">Hub</span>
          </button>
          <h1 className="text-xs sm:text-sm font-black tracking-[0.16em] text-red-400 uppercase whitespace-nowrap truncate">Knife Throw</h1>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="text-right font-mono whitespace-nowrap shrink-0">
            <span className="text-[9px] text-neutral-500 uppercase font-semibold block leading-tight">Stage</span>
            <span className="text-xs sm:text-sm font-black text-sky-400 leading-tight">{stage}</span>
          </div>
          <div className="text-right font-mono whitespace-nowrap shrink-0">
            <span className="text-[9px] text-neutral-500 uppercase font-semibold block leading-tight">Score</span>
            <span className="text-xs sm:text-sm font-black text-white leading-tight">{score}</span>
          </div>
          <div className="text-right font-mono hidden min-[480px]:block whitespace-nowrap shrink-0">
            <span className="text-[9px] text-neutral-500 uppercase font-semibold block leading-tight">Best</span>
            <span className="text-xs sm:text-sm font-black text-emerald-400 leading-tight">{highScore}</span>
          </div>
          <button
            onClick={resetGame}
            className="px-2.5 py-1 bg-neutral-900 hover:bg-neutral-800 text-xs font-bold rounded-lg border border-neutral-700 text-neutral-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            Reset
          </button>
          {isMobile && (
            <MobileLeaderboardButton
              hidden={!isGameOver}
              onClick={() => setShowMobileLeaderboard(true)}
            />
          )}
        </div>
      </header>

      <div className="flex-1 w-full relative overflow-hidden flex flex-row min-h-0">
        <div
          ref={containerRef}
          className="flex-1 h-full relative overflow-hidden flex items-center justify-center cursor-pointer touch-none min-w-0"
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <canvas ref={canvasRef} className="w-full h-full block cursor-pointer touch-none pointer-events-none" />

          <div className="absolute left-4 bottom-6 flex flex-col-reverse gap-1.5 z-10 pointer-events-none">
            {Array.from({ length: stageQuota }).map((_, i) => (
              <KnifeIcon key={i} active={i < knivesLeft} />
            ))}
          </div>

          {stageCleared && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/55 backdrop-blur-xs z-20 pointer-events-none">
              <div className="text-center">
                <span className="text-3xl sm:text-4xl font-black text-emerald-400 tracking-[0.14em] uppercase block">
                  Stage Clear
                </span>
                <span className="text-xs sm:text-sm text-neutral-300 font-mono">Next: Stage {stage + 1}</span>
              </div>
            </div>
          )}

          {isGameOver && (
            <div
              className="absolute inset-0 flex items-center justify-center bg-black/80 backdrop-blur-sm z-30 p-4"
              onPointerDown={e => e.stopPropagation()}
              onClick={e => e.stopPropagation()}
            >
              <div className="bg-[#121215] border border-neutral-800 p-6 sm:p-8 rounded-xl max-w-sm w-full text-center shadow-2xl">
                <h2 className="text-2xl font-black text-red-400 tracking-wide uppercase mb-1">Deflected</h2>
                <p className="text-sm text-neutral-400 mb-5">
                  Blade struck an embedded knife.
                </p>
                <div className="bg-[#09090b] p-4 rounded-lg border border-neutral-800 mb-6 flex justify-around font-mono">
                  <div>
                    <span className="text-[10px] text-neutral-500 uppercase font-semibold block">Score</span>
                    <span className="text-2xl font-black text-red-400">{score}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-500 uppercase font-semibold block">Stage</span>
                    <span className="text-2xl font-black text-sky-400">{stage}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-500 uppercase font-semibold block">Best</span>
                    <span className="text-2xl font-black text-emerald-400">{highScore}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={resetGame}
                    className="flex-1 py-3 bg-red-600 hover:bg-red-500 text-white font-black text-sm tracking-wider uppercase rounded-lg transition-colors active:scale-95 cursor-pointer"
                  >
                    Try Again
                  </button>
                  {isMobile && (
                    <MobileLeaderboardButton
                      onClick={() => setShowMobileLeaderboard(true)}
                      className="px-4 py-3"
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <GameLeaderboardSidebar
          mode="knife_flip"
          allowedModes={['knife_flip']}
          title="Top Throwers"
          scoreLabel="KNIVES"
          storageKey="knife_leaderboard_collapsed"
          isMobile={isMobile}
          showMobileLeaderboard={showMobileLeaderboard}
          onCloseMobileLeaderboard={() => setShowMobileLeaderboard(false)}
          onCollapseChange={setIsLeaderboardCollapsed}
          isPlaying={!isGameOver}
        />
      </div>

      <footer className="py-1 px-2 text-center text-[10px] text-neutral-500 border-t border-neutral-900 bg-[#09090b] shrink-0 font-mono">
        Click, tap, or press Space to throw
      </footer>
    </div>
  );
}
