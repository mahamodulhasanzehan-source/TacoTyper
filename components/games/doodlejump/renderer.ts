import {
  BrokenHalf,
  CANVAS_H,
  CANVAS_W,
  Enemy,
  Platform,
  PlayerState,
  PowerUp,
  WorldState,
} from './types';

function drawNotebookBackground(ctx: CanvasRenderingContext2D, cameraY: number) {
  ctx.fillStyle = '#fbf7ec';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const pitch = 18;
  const offsetY = ((-cameraY % pitch) + pitch) % pitch;

  ctx.strokeStyle = '#d9e6ee';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= CANVAS_W; x += pitch) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, CANVAS_H);
  }
  for (let y = offsetY; y <= CANVAS_H; y += pitch) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(CANVAS_W, y + 0.5);
  }
  ctx.stroke();

  // Subtle vertical double pink/red notebook margin rule
  ctx.strokeStyle = 'rgba(235, 130, 130, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(32.5, 0);
  ctx.lineTo(32.5, CANVAS_H);
  ctx.moveTo(36.5, 0);
  ctx.lineTo(36.5, CANVAS_H);
  ctx.stroke();

  // Notebook binding punch holes along left spine
  for (let hy = offsetY + 9; hy <= CANVAS_H; hy += pitch * 3) {
    ctx.fillStyle = '#e2dcd0';
    ctx.beginPath();
    ctx.arc(15, hy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Subtle warm page edge vignette
  const edgeGrad = ctx.createRadialGradient(
    CANVAS_W / 2,
    CANVAS_H / 2,
    CANVAS_W * 0.42,
    CANVAS_W / 2,
    CANVAS_H / 2,
    CANVAS_H * 0.72
  );
  edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
  edgeGrad.addColorStop(1, 'rgba(120, 96, 56, 0.08)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

function drawPowerUp(ctx: CanvasRenderingContext2D, plat: Platform, pu: PowerUp) {
  if (pu.used && (pu.kind === 'propeller' || pu.kind === 'jetpack')) return;

  const x = plat.x + pu.offsetX;
  const y = plat.y;

  if (pu.kind === 'spring') {
    const height = 8 + pu.springStretch * 12;
    const w = 18;
    ctx.save();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const coils = 3;
    for (let i = 0; i <= coils; i++) {
      const cy = y - (height * i) / coils;
      const cx = i % 2 === 0 ? x + 2 : x + w - 2;
      if (i === 0) ctx.moveTo(x + 2, y);
      else ctx.lineTo(cx, cy);
    }
    ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y - height - 4, w, 5, 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (pu.kind === 'trampoline') {
    const w = 30;
    const bounceOffset = pu.springStretch * 4;
    ctx.save();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 4, y);
    ctx.lineTo(x + 2, y - 6 + bounceOffset);
    ctx.moveTo(x + w - 4, y);
    ctx.lineTo(x + w - 2, y - 6 + bounceOffset);
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x, y - 10 + bounceOffset, w, 6, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2563eb';
    ctx.fillRect(x + 5, y - 9 + bounceOffset, w - 10, 4);
    ctx.restore();
    return;
  }

  if (pu.kind === 'propeller') {
    const cx = x + 11;
    const cy = y - 1;
    ctx.save();
    // Striped dome cap
    ctx.fillStyle = '#2563eb';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(cx, cy, 10, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy);
    ctx.arc(cx, cy, 10, Math.PI * 1.25, Math.PI * 1.75);
    ctx.lineTo(cx + 4, cy);
    ctx.closePath();
    ctx.fill();

    // Stem + rotor blade
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 10);
    ctx.lineTo(cx, cy - 15);
    ctx.stroke();

    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.roundRect(cx - 11, cy - 17, 22, 4, 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (pu.kind === 'jetpack') {
    ctx.save();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    // Left and right twin thrusters
    for (const dx of [0, 10]) {
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.roundRect(x + dx, y - 22, 9, 20, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.fillRect(x + dx + 1, y - 15, 7, 4);

      ctx.fillStyle = '#475569';
      ctx.fillRect(x + dx + 1.5, y - 3, 6, 3);
    }
    ctx.restore();
  }
}

function drawPlatform(ctx: CanvasRenderingContext2D, plat: Platform, cameraY: number) {
  if (plat.vanished || plat.broken) return;
  const py = plat.y - cameraY;
  if (py < -40 || py > CANVAS_H + 40) return;

  ctx.save();
  ctx.translate(0, -cameraY);

  let fill = '#67c225';
  let highlight = '#96e649';
  let border = '#222222';

  if (plat.kind === 'moving') {
    fill = '#25b6e8';
    highlight = '#75dbff';
  } else if (plat.kind === 'breakable') {
    fill = '#a5672c';
    highlight = '#c98542';
  } else if (plat.kind === 'vanish') {
    fill = '#f3f4f6';
    highlight = '#ffffff';
    border = '#64748b';
  }

  // Soft notebook cast shadow under platform
  ctx.fillStyle = 'rgba(30, 41, 59, 0.14)';
  ctx.beginPath();
  ctx.roundRect(plat.x + 2, plat.y + 3.5, plat.w, plat.h, 7);
  ctx.fill();

  ctx.fillStyle = fill;
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (plat.kind === 'vanish') ctx.setLineDash([6, 4]);
  ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 7);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  // Top highlight strip
  ctx.fillStyle = highlight;
  ctx.beginPath();
  ctx.roundRect(plat.x + 4, plat.y + 2.2, plat.w - 8, 4, 3);
  ctx.fill();

  if (plat.kind === 'moving') {
    const dir = plat.vx >= 0 ? 1 : -1;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(plat.x + plat.w / 2 - dir * 5, plat.y + 7);
    ctx.lineTo(plat.x + plat.w / 2 + dir * 2, plat.y + 7);
    ctx.moveTo(plat.x + plat.w / 2 - dir * 1, plat.y + 4.5);
    ctx.lineTo(plat.x + plat.w / 2 + dir * 2.5, plat.y + 7);
    ctx.lineTo(plat.x + plat.w / 2 - dir * 1, plat.y + 9.5);
    ctx.stroke();
  }

  if (plat.kind === 'breakable') {
    ctx.strokeStyle = '#3b200a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(plat.x + plat.w * 0.48, plat.y + 1);
    ctx.lineTo(plat.x + plat.w * 0.43, plat.y + 6);
    ctx.lineTo(plat.x + plat.w * 0.54, plat.y + 9);
    ctx.lineTo(plat.x + plat.w * 0.48, plat.y + plat.h - 1);
    ctx.stroke();
  }

  if (plat.powerUp) {
    drawPowerUp(ctx, plat, plat.powerUp);
  }

  ctx.restore();
}

function drawBrokenHalf(ctx: CanvasRenderingContext2D, half: BrokenHalf, cameraY: number) {
  const sy = half.y - cameraY;
  if (sy > CANVAS_H + 60) return;

  ctx.save();
  ctx.translate(half.x + half.w / 2, sy + half.h / 2);
  ctx.rotate(half.angle);
  ctx.fillStyle = '#a5672c';
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-half.w / 2, -half.h / 2, half.w, half.h, 4);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, cameraY: number, nowSec: number) {
  const sy = e.y - cameraY;
  if (sy < -90 || sy > CANVAS_H + 90) return;

  const cx = e.x + e.w / 2;
  const cy = sy + e.h / 2;

  ctx.save();

  if (e.kind === 'black_hole') {
    // Swirling black hole vortex
    const outerGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, e.w * 0.65);
    outerGrad.addColorStop(0, '#050509');
    outerGrad.addColorStop(0.55, '#1e1b4b');
    outerGrad.addColorStop(0.82, '#6d28d9');
    outerGrad.addColorStop(1, 'rgba(109, 40, 217, 0)');
    ctx.fillStyle = outerGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, e.w * 0.65, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(nowSec * 3.5);
    ctx.strokeStyle = 'rgba(196, 181, 253, 0.7)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.arc(4, 0, 14, 0.2, 2.2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = '#030306';
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const flash = e.hitFlash > 0;

  if (e.kind === 'ufo') {
    // Translucent tractor beam under saucer
    const beamGrad = ctx.createLinearGradient(cx, cy + 4, cx, cy + 52);
    beamGrad.addColorStop(0, 'rgba(74, 222, 128, 0.42)');
    beamGrad.addColorStop(1, 'rgba(74, 222, 128, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy + 6);
    ctx.lineTo(cx + 14, cy + 6);
    ctx.lineTo(cx + 28, cy + 52);
    ctx.lineTo(cx - 28, cy + 52);
    ctx.closePath();
    ctx.fill();

    // Glass dome
    ctx.fillStyle = flash ? '#fef08a' : '#bae6fd';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy - 2, 14, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tiny green pilot inside dome
    ctx.fillStyle = '#65a30d';
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 5, 0, Math.PI * 2);
    ctx.fill();

    // Metallic saucer body
    ctx.fillStyle = flash ? '#fde047' : '#94a3b8';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, e.w / 2, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Blinking rim lights
    const blink = Math.floor(nowSec * 6) % 2 === 0;
    for (let i = -2; i <= 2; i++) {
      ctx.fillStyle = (i + (blink ? 1 : 0)) % 2 === 0 ? '#facc15' : '#ef4444';
      ctx.beginPath();
      ctx.arc(cx + i * 10, cy + 4, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (e.kind === 'alien_purple') {
    const flap = Math.sin(nowSec * 14) * 5;
    // Little fluttering wings
    ctx.fillStyle = '#e9d5ff';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx - 20, cy - 2 + flap, 7, 4, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx + 20, cy - 2 + flap, 7, 4, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Purple body
    ctx.fillStyle = flash ? '#fde047' : '#9333ea';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(e.x + 3, sy + 2, e.w - 6, e.h - 6, 14);
    ctx.fill();
    ctx.stroke();

    // 3 classic alien eyes
    for (const ex of [-9, 0, 9]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + ex, cy - 4, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(cx + ex, cy - 4, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Little smile/fangs
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy + 6, 7, 0.15, Math.PI - 0.15);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Green or Red horned monsters
  const isRed = e.kind === 'monster_red';
  const bodyColor = flash ? '#fef08a' : isRed ? '#ef4444' : '#4d9b1e';
  const hornColor = isRed ? '#f59e0b' : '#a3e635';

  // Horns
  ctx.fillStyle = hornColor;
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.8;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + dir * 8, sy + 6);
    ctx.lineTo(cx + dir * 15, sy - 6);
    ctx.lineTo(cx + dir * 16, sy + 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Main bumpy monster body
  ctx.fillStyle = bodyColor;
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.roundRect(e.x + 2, sy + 4, e.w - 4, e.h - 8, 12);
  ctx.fill();
  ctx.stroke();

  // Stubby monster feet
  ctx.beginPath();
  ctx.moveTo(cx - 10, sy + e.h - 4);
  ctx.lineTo(cx - 10, sy + e.h);
  ctx.moveTo(cx + 10, sy + e.h - 4);
  ctx.lineTo(cx + 10, sy + e.h);
  ctx.stroke();

  // Angry eyes
  for (const ex of [-7, 7]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + ex, cy - 2, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(cx + ex, cy - 2, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Jagged mouth
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx - 10, cy + 7);
  ctx.lineTo(cx - 5, cy + 4);
  ctx.lineTo(cx, cy + 8);
  ctx.lineTo(cx + 5, cy + 4);
  ctx.lineTo(cx + 10, cy + 7);
  ctx.stroke();

  // HP pips for multi-hit monsters
  if (e.maxHp > 1) {
    for (let i = 0; i < e.maxHp; i++) {
      ctx.fillStyle = i < e.hp ? '#ef4444' : 'rgba(15, 23, 42, 0.3)';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx + (i - (e.maxHp - 1) / 2) * 10, sy - 10, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function drawDoodler(
  ctx: CanvasRenderingContext2D,
  p: PlayerState,
  drawX: number,
  drawY: number,
  nowSec: number
) {
  ctx.save();
  const cx = drawX + p.w / 2;
  const cy = drawY + p.h / 2;

  ctx.translate(cx, cy);
  if (p.flipping) {
    ctx.rotate(p.flipAngle);
  }

  // Subtle squash on platform bounce
  const scaleY = 1 - p.squish * 0.14;
  const scaleX = 1 + p.squish * 0.1;
  ctx.scale(scaleX, scaleY);

  const ink = '#222222';
  const isShooting = p.shootTimer > 0;
  const dir = p.facing;

  // Jetpack worn on back
  if (p.activePower === 'jetpack') {
    const backX = -dir * 16;
    ctx.save();
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(backX - 5, -9, 10, 22, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(backX - 4, -2, 8, 4);

    // Roaring twin flame cone
    const flameH = 14 + Math.sin(nowSec * 45) * 5;
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(backX - 4, 13);
    ctx.lineTo(backX + 4, 13);
    ctx.lineTo(backX, 13 + flameH);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(backX - 2, 13);
    ctx.lineTo(backX + 2, 13);
    ctx.lineTo(backX, 13 + flameH * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 4 classic stubby doodle legs
  const legSpread = p.vy < 0 ? -1.5 : 2.5;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const lx of [-10, -3.5, 3.5, 10]) {
    ctx.beginPath();
    ctx.moveTo(lx, 10);
    ctx.lineTo(lx, 16 + legSpread * 0.4);
    ctx.lineTo(lx + dir * 3.5, 16 + legSpread * 0.4);
    ctx.stroke();
  }

  // Main rounded-dome chartreuse-green Doodler body
  ctx.fillStyle = '#a2d92c';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-14, 11);
  ctx.lineTo(-14, -4);
  ctx.arc(0, -4, 14, Math.PI, 0, false);
  ctx.lineTo(14, 11);
  ctx.quadraticCurveTo(0, 13, -14, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Soft upper highlight
  ctx.fillStyle = 'rgba(217, 249, 157, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-3 * dir, -10, 6, 3.2, -0.3 * dir, 0, Math.PI * 2);
  ctx.fill();

  // 3 classic horizontal dark-green torso stripes
  ctx.fillStyle = '#4f7d12';
  for (const sy of [1.5, 5, 8.5]) {
    ctx.fillRect(-12.5, sy, 25, 2.1);
  }
  // Re-stroke body outline cleanly over stripes
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-14, 11);
  ctx.lineTo(-14, -4);
  ctx.arc(0, -4, 14, Math.PI, 0, false);
  ctx.lineTo(14, 11);
  ctx.quadraticCurveTo(0, 13, -14, 11);
  ctx.stroke();

  // Protruding tubular snout/trunk (tilts straight up when shooting!)
  if (isShooting) {
    ctx.save();
    ctx.rotate(p.shootAngle + Math.PI / 2);
    ctx.fillStyle = '#a2d92c';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(-4, -14);
    ctx.lineTo(-5, -26);
    ctx.lineTo(5, -26);
    ctx.lineTo(4, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dark oval nostril tip pointing up
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(0, -26, 4.8, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = '#a2d92c';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(dir * 12, -9);
    ctx.lineTo(dir * 23, -8);
    ctx.lineTo(dir * 23, -1);
    ctx.lineTo(dir * 12, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Oval nostril tip at snout end
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(dir * 23, -4.5, 2.2, 4.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expressive round eyes
  ctx.fillStyle = ink;
  if (isShooting) {
    ctx.beginPath();
    ctx.arc(-4.5, -10, 2.2, 0, Math.PI * 2);
    ctx.arc(4.5, -10, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(dir * 2, -8, 2.1, 0, Math.PI * 2);
    ctx.arc(dir * 8, -8, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Propeller hat worn on head
  if (p.activePower === 'propeller') {
    ctx.save();
    ctx.fillStyle = '#2563eb';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(0, -16, 10, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(-4, -16);
    ctx.arc(0, -16, 10, Math.PI * 1.25, Math.PI * 1.75);
    ctx.lineTo(4, -16);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.lineTo(0, -31);
    ctx.stroke();

    const bladeSpan = 4 + Math.abs(Math.cos(nowSec * 28)) * 11;
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.roundRect(-bladeSpan, -33, bladeSpan * 2, 4, 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Flight duration arc gauge around Doodler during jetpack/propeller
  if (p.activePower !== 'none') {
    const maxDur = p.activePower === 'jetpack' ? 2.85 : 2.6;
    const ratio = Math.max(0, Math.min(1, p.powerTimer / maxDur));
    ctx.strokeStyle = p.activePower === 'jetpack' ? 'rgba(249, 115, 22, 0.85)' : 'rgba(37, 99, 235, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
  }

  ctx.restore();
}

export function renderWorld(ctx: CanvasRenderingContext2D, world: WorldState) {
  const nowSec = performance.now() / 1000;

  drawNotebookBackground(ctx, world.cameraY);

  // Platforms
  for (const plat of world.platforms) {
    drawPlatform(ctx, plat, world.cameraY);
  }

  // Snapped brown platform halves
  for (const half of world.brokenHalves) {
    drawBrokenHalf(ctx, half, world.cameraY);
  }

  // Enemies & black holes
  for (const enemy of world.enemies) {
    drawEnemy(ctx, enemy, world.cameraY, nowSec);
  }

  // Projectiles
  for (const b of world.bullets) {
    const sy = b.y - world.cameraY;
    ctx.save();
    ctx.fillStyle = '#84cc16';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(b.x, sy, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Doodler + seamless wrap-around clone near edges
  const playerScreenY = world.player.y - world.cameraY;
  drawDoodler(ctx, world.player, world.player.x, playerScreenY, nowSec);
  if (world.player.x < 12) {
    drawDoodler(ctx, world.player, world.player.x + CANVAS_W, playerScreenY, nowSec);
  } else if (world.player.x + world.player.w > CANVAS_W - 12) {
    drawDoodler(ctx, world.player, world.player.x - CANVAS_W, playerScreenY, nowSec);
  }

  // Particles
  for (const pt of world.particles) {
    const sy = pt.y - world.cameraY;
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, sy, pt.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Floating enemy kill / power-up popups
  for (const pop of world.popups) {
    const sy = pop.y - world.cameraY;
    ctx.save();
    ctx.globalAlpha = Math.min(1, pop.life * 1.4);
    ctx.font = 'bold 16px "Comic Neue", "Comic Sans MS", cursive, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#fbf7ec';
    ctx.lineWidth = 3.5;
    ctx.strokeText(pop.text, pop.x, sy);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, sy);
    ctx.restore();
  }

  // Classic translucent notebook top HUD bar inside the canvas
  if (world.phase === 'PLAYING' || world.phase === 'PAUSED') {
    ctx.save();
    ctx.fillStyle = 'rgba(222, 214, 190, 0.84)';
    ctx.fillRect(0, 0, CANVAS_W, 42);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 42.5);
    ctx.lineTo(CANVAS_W, 42.5);
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 24px "Comic Neue", "Comic Sans MS", cursive, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(world.totalScore), 14, 22);

    if (world.kills > 0) {
      ctx.fillStyle = '#4d7c0f';
      ctx.font = 'bold 13px "Comic Neue", "Comic Sans MS", cursive, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`ALIENS: ${world.kills} (+${world.killScore})`, CANVAS_W - 14, 22);
    }
    ctx.restore();
  }
}
