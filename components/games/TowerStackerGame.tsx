import React, { useState, useEffect, useRef, useCallback } from 'react';
import { incrementGamePlays, saveLeaderboardScore } from '../../services/firebase';
import { audioService } from '../../services/audioService';
import { isMobileDevice } from '../../utils/device';
import { GameLeaderboardSidebar, MobileLeaderboardButton } from '../shared/GameLeaderboardSidebar';

interface TowerStackerProps {
  onBackToHub: () => void;
  user?: any;
  username?: string | null;
}

interface Block {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

interface Debris {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  vy: number;
  vx: number;
  rotation: number;
  vRot: number;
}

const COLORS = [
  '#06b6d4', '#0ea5e9', '#3b82f6', '#6366f1',
  '#8b5cf6', '#a855f7', '#d946ef', '#ec4899',
  '#f43f5e', '#ef4444', '#f97316', '#f59e0b',
  '#10b981', '#14b8a6'
];

export default function TowerStackerGame({ onBackToHub, user, username }: TowerStackerProps) {
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => {
    return parseInt(localStorage.getItem('tower_stacker_high') || '0', 10);
  });
  const [thinnestTile, setThinnestTile] = useState<number>(100);
  const minTileWidthRef = useRef<number>(100);
  const [isGameOver, setIsGameOver] = useState(false);
  const [combo, setCombo] = useState(0);
  const [comboText, setComboText] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [showMobileLeaderboard, setShowMobileLeaderboard] = useState(false);

  useEffect(() => {
    setIsMobile(isMobileDevice());
    const handleResize = () => setIsMobile(isMobileDevice());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef<number | null>(null);

  // Tower state
  const stack = useRef<Block[]>([]);
  const debrisList = useRef<Debris[]>([]);
  const currentBlock = useRef<{
    x: number;
    width: number;
    speed: number;
    direction: number;
  } | null>(null);
  const cameraY = useRef(0);
  const consecutivePerfects = useRef(0);
  const isPlaying = useRef(true);

  useEffect(() => {
    incrementGamePlays('tower_stacker');
  }, []);

  useEffect(() => {
    if (isGameOver && score > 0) {
      saveLeaderboardScore(
        user,
        username || user?.displayName || 'Tower Architect',
        score,
        'Master Architect',
        { mistakes: 0, timeTaken: 0, ingredientsMissed: 0, rottenWordsTyped: 0, totalScore: score, levelReached: score },
        'tower_stacker'
      );

      if (minTileWidthRef.current < 100) {
        saveLeaderboardScore(
          user,
          username || user?.displayName || 'Tower Architect',
          minTileWidthRef.current,
          'Thinnest Slicer',
          { mistakes: 0, timeTaken: 0, ingredientsMissed: 0, rottenWordsTyped: 0, totalScore: minTileWidthRef.current, levelReached: score },
          'tower_stacker-thinnest'
        );
      }
    }
  }, [isGameOver, score, user, username]);

  const initGame = useCallback(() => {
    const baseW = 160;
    const blockH = 24;
    const courtW = 400;
    const startY = 480;

    stack.current = [
      {
        x: (courtW - baseW) / 2,
        y: startY,
        width: baseW,
        height: blockH,
        color: COLORS[0]
      }
    ];

    debrisList.current = [];
    currentBlock.current = {
      x: 0,
      width: baseW,
      speed: 3.2,
      direction: 1
    };
    cameraY.current = 0;
    consecutivePerfects.current = 0;
    isPlaying.current = true;

    setScore(0);
    setCombo(0);
    setComboText(null);
    minTileWidthRef.current = 100;
    setThinnestTile(100);
    setIsGameOver(false);
  }, []);

  const handleDrop = useCallback(() => {
    if (!isPlaying.current || !currentBlock.current) return;

    const blockH = 24;
    const courtW = 400;
    const topBlock = stack.current[stack.current.length - 1];
    const active = currentBlock.current;
    const targetY = topBlock.y - blockH;
    const floorIndex = stack.current.length;
    const blockColor = COLORS[floorIndex % COLORS.length];

    const diff = active.x - topBlock.x;
    const tolerance = 1.0; // Minimal snap tolerance

    if (Math.abs(diff) <= tolerance) {
      // --- PERFECT PLACEMENT BONUS ---
      consecutivePerfects.current += 1;
      setCombo(consecutivePerfects.current);
      setComboText(`PERFECT! x${consecutivePerfects.current}`);
      audioService.playSound('success');

      // Expand block if 3 or more consecutive perfect drops
      let newW = topBlock.width;
      if (consecutivePerfects.current >= 3) {
        newW = Math.min(180, topBlock.width + 4);
      }

      const placed: Block = {
        x: topBlock.x,
        y: targetY,
        width: newW,
        height: blockH,
        color: blockColor
      };
      stack.current.push(placed);
    } else if (active.x + active.width > topBlock.x && active.x < topBlock.x + topBlock.width) {
      // --- OVERHANG SLICE ---
      consecutivePerfects.current = 0;
      setCombo(0);
      setComboText(null);
      audioService.playSound('piece_drop');

      let newX = active.x;
      let newW = active.width;

      if (diff > 0) {
        // Overhang to the right
        newX = active.x;
        newW = (topBlock.x + topBlock.width) - active.x;

        // Debris falling on right
        const debrisW = active.x + active.width - (topBlock.x + topBlock.width);
        debrisList.current.push({
          x: topBlock.x + topBlock.width,
          y: targetY,
          width: debrisW,
          height: blockH,
          color: blockColor,
          vy: 0,
          vx: 1.5,
          rotation: 0,
          vRot: 0.08
        });
      } else {
        // Overhang to the left
        newX = topBlock.x;
        newW = active.x + active.width - topBlock.x;

        // Debris falling on left
        const debrisW = topBlock.x - active.x;
        debrisList.current.push({
          x: active.x,
          y: targetY,
          width: debrisW,
          height: blockH,
          color: blockColor,
          vy: 0,
          vx: -1.5,
          rotation: 0,
          vRot: -0.08
        });
      }

      // Check if surviving slice is essentially zero
      if (newW < 0.05) {
        isPlaying.current = false;
        setIsGameOver(true);
        audioService.playSound('failure');
        currentBlock.current = null;
        return;
      }

      stack.current.push({
        x: newX,
        y: targetY,
        width: newW,
        height: blockH,
        color: blockColor
      });
    } else {
      // --- COMPLETE MISS -> GAME OVER ---
      isPlaying.current = false;
      setIsGameOver(true);
      audioService.playSound('failure');

      // Drop entire block as debris
      debrisList.current.push({
        x: active.x,
        y: targetY,
        width: active.width,
        height: blockH,
        color: blockColor,
        vy: 0,
        vx: active.direction * 2,
        rotation: 0,
        vRot: active.direction * 0.1
      });
      currentBlock.current = null;
      return;
    }

    const currentScore = stack.current.length - 1;
    setScore(currentScore);

    // Track thinnest tile (original base tile = 100, allowing lower than 1/100 like 0.25, 0.1)
    const placedWidth = stack.current[stack.current.length - 1].width;
    const rawNormalized = (placedWidth / 160) * 100;
    const normalizedW = Number(Math.max(0.01, rawNormalized).toFixed(rawNormalized < 1 ? 2 : 1));
    if (normalizedW < minTileWidthRef.current) {
      minTileWidthRef.current = normalizedW;
      setThinnestTile(normalizedW);
    }

    setHighScore(prev => {
      if (currentScore > prev) {
        localStorage.setItem('tower_stacker_high', String(currentScore));
        return currentScore;
      }
      return prev;
    });

    // Spawn next active block with increased speed
    const lastPlaced = stack.current[stack.current.length - 1];
    const newSpeed = 3.2 + Math.min(stack.current.length * 0.12, 5.5);
    const startDirection = stack.current.length % 2 === 0 ? 1 : -1;
    const startX = startDirection === 1 ? -lastPlaced.width : courtW;

    currentBlock.current = {
      x: startX,
      width: lastPlaced.width,
      speed: newSpeed,
      direction: startDirection
    };
  }, []);

  // Main Canvas Rendering Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    initGame();

    const courtW = 400;
    const courtH = 550;

    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      // Update sliding active block
      if (currentBlock.current && isPlaying.current) {
        currentBlock.current.x += currentBlock.current.direction * currentBlock.current.speed * (dt * 60);

        if (currentBlock.current.x + currentBlock.current.width >= courtW) {
          currentBlock.current.direction = -1;
        } else if (currentBlock.current.x <= 0) {
          currentBlock.current.direction = 1;
        }
      }

      // Smooth camera follow as tower ascends
      if (stack.current.length > 4) {
        const topY = stack.current[stack.current.length - 1].y;
        const targetCamY = (courtH - 220) - topY;
        cameraY.current += (targetCamY - cameraY.current) * 0.1;
      }

      // Update falling debris physics
      debrisList.current.forEach(d => {
        d.vy += 650 * dt; // gravity
        d.y += d.vy * dt;
        d.x += d.vx;
        d.rotation += d.vRot;
      });
      debrisList.current = debrisList.current.filter(d => d.y < courtH + 300);

      // --- Draw Canvas ---
      ctx.clearRect(0, 0, courtW, courtH);

      // Deep dark city night background
      const grad = ctx.createLinearGradient(0, 0, 0, courtH);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(1, '#020617');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, courtW, courtH);

      ctx.save();
      ctx.translate(0, cameraY.current);

      // Draw Tower Stack
      stack.current.forEach((b, idx) => {
        ctx.fillStyle = b.color;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        ctx.shadowBlur = 2;

        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.width, b.height, 1);
        ctx.fill();

        // Floor bevel highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.fillRect(b.x, b.y, b.width, 2);
      });

      // Draw Debris
      debrisList.current.forEach(d => {
        ctx.save();
        ctx.translate(d.x + d.width / 2, d.y + d.height / 2);
        ctx.rotate(d.rotation);
        ctx.fillStyle = d.color;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(-d.width / 2, -d.height / 2, d.width, d.height);
        ctx.restore();
      });

      // Draw Active Sliding Block
      if (currentBlock.current && isPlaying.current) {
        const top = stack.current[stack.current.length - 1];
        const nextY = top.y - 24;
        const color = COLORS[stack.current.length % COLORS.length];

        ctx.fillStyle = color;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
        ctx.shadowBlur = 3;
        ctx.beginPath();
        ctx.roundRect(currentBlock.current.x, nextY, currentBlock.current.width, 24, 1);
        ctx.fill();

        // Highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fillRect(currentBlock.current.x, nextY, currentBlock.current.width, 2);
      }

      ctx.restore();

      animRef.current = requestAnimationFrame(loop);
    };

    animRef.current = requestAnimationFrame(loop);
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [initGame]);

  // Spacebar binding
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleDrop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleDrop]);

  return (
    <div
      className="w-full h-screen flex flex-col bg-[#07090e] text-white select-none overflow-hidden font-sans"
      onPointerDown={handleDrop}
    >
      <header className="flex items-center justify-between px-2 sm:px-4 py-1.5 sm:py-2 bg-neutral-900/90 border-b border-neutral-800 z-20 shrink-0 w-full overflow-hidden gap-1.5 sm:gap-3" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink">
          <button
            onClick={onBackToHub}
            className="px-2 sm:px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-xs font-bold rounded-lg border border-neutral-700 text-neutral-300 whitespace-nowrap shrink-0"
          >
            ← <span className="hidden sm:inline">Hub</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-xs sm:text-base font-black tracking-wide text-cyan-400 truncate">TOWER STACKER</h1>
            <span className="text-[9px] text-neutral-400 font-mono hidden md:inline">TIMING & OVERHANG TRUNCATION</span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="text-right">
            <span className="text-[8px] sm:text-[10px] text-neutral-400 uppercase font-semibold block leading-none">FLOORS</span>
            <span className="text-sm sm:text-lg font-black text-cyan-400 font-mono leading-tight">{score}</span>
          </div>
          <div className="text-right border-l border-neutral-800 pl-2 sm:pl-3">
            <span className="text-[8px] sm:text-[10px] text-neutral-400 uppercase font-semibold block leading-none">RECORD</span>
            <span className="text-sm sm:text-lg font-black text-amber-400 font-mono leading-tight">{highScore}</span>
          </div>
          {isMobile && (
            <MobileLeaderboardButton
              hidden={!isGameOver}
              onClick={() => setShowMobileLeaderboard(true)}
            />
          )}
        </div>
      </header>

      {/* Main Container with Sidebar */}
      <div className="flex-1 w-full relative overflow-hidden flex flex-row min-h-0">
        {/* Main Canvas Area */}
        <div className="flex-1 flex flex-col items-center justify-center p-2 relative min-w-0">
          <canvas
            ref={canvasRef}
            width={400}
            height={550}
            className="h-full w-auto max-w-full max-h-full aspect-[400/550] rounded-2xl shadow-[0_10px_40px_rgba(0,0,0,0.8)] border border-neutral-800 touch-none cursor-pointer"
          />

          {/* Combo / Perfect Announcement */}
          {comboText && !isGameOver && (
            <div className="absolute top-1/4 px-6 py-2 rounded-full bg-amber-500/20 border border-amber-400 text-amber-300 font-black text-sm tracking-widest uppercase animate-bounce shadow-2xl">
              {comboText}
            </div>
          )}

          {/* Game Over Modal */}
          {isGameOver && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/80 backdrop-blur-sm z-30 p-4" onClick={e => e.stopPropagation()}>
              <div className="bg-neutral-900 border border-neutral-800 p-8 rounded-2xl max-w-sm w-full text-center shadow-2xl">
                <div className="text-5xl mb-2">🏢💥</div>
                <h2 className="text-2xl font-black text-rose-400 mb-1">TOWER COLLAPSED!</h2>
                <p className="text-sm text-neutral-400 mb-4">
                  The active floor completely missed the base.
                </p>
                <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 mb-6 flex justify-around">
                  <div>
                    <span className="text-[10px] text-neutral-400 uppercase font-semibold block">Floors Built</span>
                    <span className="text-2xl font-black text-cyan-400">{score}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-400 uppercase font-semibold block">Thinnest Tile</span>
                    <span className="text-2xl font-black text-rose-400">{thinnestTile}<span className="text-xs text-neutral-400">/100</span></span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-400 uppercase font-semibold block">Record Height</span>
                    <span className="text-2xl font-black text-amber-400">{highScore}</span>
                  </div>
                </div>
                <button
                  onClick={initGame}
                  className="w-full py-3 bg-cyan-500 hover:bg-cyan-400 text-black font-black text-sm tracking-wider uppercase rounded-xl transition-all shadow-lg active:scale-95"
                >
                  Build Again
                </button>
              </div>
            </div>
          )}
        </div>

        <GameLeaderboardSidebar
          mode="tower_stacker"
          allowedModes={['tower_stacker', 'tower_stacker-thinnest']}
          tabLabels={{
            tower_stacker: 'Max Floors',
            'tower_stacker-thinnest': 'Thinnest Tile'
          }}
          title="Tower Architects"
          scoreLabel="FLOORS"
          storageKey="tower_stacker_leaderboard_collapsed"
          isMobile={isMobile}
          showMobileLeaderboard={showMobileLeaderboard}
          onCloseMobileLeaderboard={() => setShowMobileLeaderboard(false)}
          isPlaying={!isGameOver}
        />
      </div>

      <footer className="p-3 text-center text-xs text-neutral-500 border-t border-neutral-900 bg-neutral-950/40">
        Controls: Spacebar, Left Click, or Screen Tap anywhere to drop active floor • Perfect drops (±3.5px) expand block width!
      </footer>
    </div>
  );
}
