import {
  BIRD_H,
  BIRD_W,
  BirdColor,
  BirdState,
  FlappyWorld,
  GROUND_H,
  PIPE_CAP_H,
  PIPE_GAP,
  PIPE_W,
  PipePair,
  SKY_H,
  WORLD_H,
} from './types';

const BIRD_PALETTE: Record<
  BirdColor,
  { body: string; highlight: string; belly: string; wing: string }
> = {
  yellow: {
    body: '#f7d51d',
    highlight: '#fff394',
    belly: '#e69f14',
    wing: '#fffbeb',
  },
  blue: {
    body: '#38bdf8',
    highlight: '#bae6fd',
    belly: '#0284c7',
    wing: '#f0f9ff',
  },
  red: {
    body: '#ef4444',
    highlight: '#fca5a5',
    belly: '#b91c1c',
    wing: '#fef2f2',
  },
};

function drawBackdrop(ctx: CanvasRenderingContext2D, world: FlappyWorld) {
  const { worldW, skyTheme, bgOffset } = world;
  const isNight = skyTheme === 'night';
  const nowSec = performance.now() / 1000;

  // Vertical atmospheric sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, SKY_H);
  if (isNight) {
    skyGrad.addColorStop(0, '#091f2e');
    skyGrad.addColorStop(0.55, '#0f384c');
    skyGrad.addColorStop(1, '#1b5a69');
  } else {
    skyGrad.addColorStop(0, '#38b2c4');
    skyGrad.addColorStop(0.62, '#5ccbd6');
    skyGrad.addColorStop(1, '#a9ebea');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, worldW, SKY_H);

  // Sun (day) or crescent moon & twinkling stars (night)
  if (isNight) {
    ctx.fillStyle = 'rgba(255, 251, 214, 0.85)';
    for (let sx = 16; sx < worldW; sx += 58) {
      const sy1 = 26 + ((sx * 17) % 120);
      const sy2 = 64 + ((sx * 29) % 135);
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 2.5 + sx);
      ctx.globalAlpha = 0.45 + pulse * 0.55;
      ctx.fillRect(sx, sy1, 2, 2);
      ctx.fillRect((sx + 28) % worldW, sy2, 2, 2);
    }
    ctx.globalAlpha = 1;

    const mx = worldW - 72;
    const my = 68;
    ctx.fillStyle = 'rgba(254, 243, 199, 0.14)';
    ctx.beginPath();
    ctx.arc(mx, my, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(mx, my, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0c2b3c';
    ctx.beginPath();
    ctx.arc(mx + 8, my - 5, 17, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const sx = worldW - 78;
    const sy = 72;
    const sunHalo = ctx.createRadialGradient(sx, sy, 8, sx, sy, 52);
    sunHalo.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
    sunHalo.addColorStop(0.45, 'rgba(254, 240, 138, 0.32)');
    sunHalo.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sx, sy, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(sx, sy, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far parallax clouds
  const cloudTileW = 160;
  const cloudStartX = -((bgOffset * 0.55) % cloudTileW);
  ctx.fillStyle = isNight ? 'rgba(28, 78, 96, 0.85)' : 'rgba(240, 253, 255, 0.88)';
  for (let x = cloudStartX; x < worldW + cloudTileW; x += cloudTileW) {
    ctx.beginPath();
    ctx.arc(x + 26, SKY_H - 96, 22, 0, Math.PI * 2);
    ctx.arc(x + 56, SKY_H - 108, 30, 0, Math.PI * 2);
    ctx.arc(x + 90, SKY_H - 100, 24, 0, Math.PI * 2);
    ctx.arc(x + 124, SKY_H - 94, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x, SKY_H - 94, cloudTileW + 2, 94);
  }

  // Distant faded skyline (depth layer 1)
  const tileW = 144;
  const farStartX = -((bgOffset * 0.72) % tileW);
  const farBuildings = [
    { dx: 0, w: 30, h: 92 },
    { dx: 38, w: 26, h: 74 },
    { dx: 72, w: 34, h: 102 },
    { dx: 112, w: 28, h: 80 },
  ];
  ctx.fillStyle = isNight ? 'rgba(18, 56, 70, 0.85)' : 'rgba(143, 219, 227, 0.8)';
  for (let x = farStartX; x < worldW + tileW; x += tileW) {
    for (const b of farBuildings) {
      ctx.fillRect(x + b.dx, SKY_H - 20 - b.h, b.w, b.h + 20);
    }
  }

  // Foreground city skyline silhouettes (depth layer 2)
  const startX = -(bgOffset % tileW);
  const buildings = [
    { dx: 4, w: 26, h: 66 },
    { dx: 34, w: 20, h: 48 },
    { dx: 58, w: 30, h: 78 },
    { dx: 92, w: 22, h: 54 },
    { dx: 118, w: 22, h: 62 },
  ];

  const bldgColor = isNight ? '#154354' : '#8ed6de';
  const bldgShade = isNight ? '#0e303e' : '#73c2cb';
  const winColor = isNight ? '#fbbf24' : '#d2f7fa';

  for (let x = startX; x < worldW + tileW; x += tileW) {
    for (const b of buildings) {
      const bx = x + b.dx;
      const by = SKY_H - 22 - b.h;
      ctx.fillStyle = bldgColor;
      ctx.fillRect(bx, by, b.w, b.h + 22);
      ctx.fillStyle = bldgShade;
      ctx.fillRect(bx + b.w - 4, by, 4, b.h + 22);

      ctx.fillStyle = winColor;
      for (let wy = by + 8; wy < SKY_H - 34; wy += 12) {
        for (let wx = bx + 4; wx < bx + b.w - 7; wx += 7) {
          ctx.fillRect(wx, wy, 3, 6);
        }
      }
    }
  }

  // Layered horizon bushes
  const bushStartX = -((bgOffset * 1.45) % 48);
  ctx.fillStyle = isNight ? '#175730' : '#65c447';
  for (let x = bushStartX; x < worldW + 48; x += 48) {
    ctx.beginPath();
    ctx.arc(x + 12, SKY_H - 12, 16, Math.PI, 0);
    ctx.arc(x + 34, SKY_H - 15, 19, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(x, SKY_H - 14, 49, 14);
  }
  ctx.fillStyle = isNight ? '#216e3c' : '#80da5d';
  for (let x = bushStartX; x < worldW + 48; x += 48) {
    ctx.beginPath();
    ctx.arc(x + 10, SKY_H - 12, 11, Math.PI, 0);
    ctx.arc(x + 32, SKY_H - 15, 12, Math.PI, 0);
    ctx.fill();
  }
}

function drawSinglePipeSegment(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  isCap = false
) {
  if (h <= 0) return;

  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#5a9c22');
  grad.addColorStop(0.16, '#9ce659');
  grad.addColorStop(0.34, '#7cc934');
  grad.addColorStop(0.76, '#5f9e24');
  grad.addColorStop(1, '#3e6e15');

  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Specular vertical highlight band
  ctx.fillStyle = 'rgba(235, 255, 200, 0.42)';
  ctx.fillRect(x + 6, y + (isCap ? 2 : 0), 5, Math.max(0, h - (isCap ? 4 : 0)));

  if (isCap) {
    // Crisp top bevel rim sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(x + 2, y + 2, w - 4, 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.fillRect(x + 2, y + h - 4, w - 4, 3);
  }

  ctx.strokeStyle = '#241a12';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(x, y, w, h);
}

function drawPipePair(ctx: CanvasRenderingContext2D, pipe: PipePair) {
  const topLipBottom = pipe.gapY - PIPE_GAP / 2;
  const bottomLipTop = pipe.gapY + PIPE_GAP / 2;

  // Top pipe shaft + lip + under-cap shadow
  const topShaftH = Math.max(0, topLipBottom - PIPE_CAP_H);
  drawSinglePipeSegment(ctx, pipe.x, -4, PIPE_W, topShaftH + 4, false);
  ctx.fillStyle = 'rgba(20, 32, 10, 0.28)';
  ctx.fillRect(pipe.x + 1, topShaftH - 6, PIPE_W - 2, 6);
  drawSinglePipeSegment(ctx, pipe.x - 3, topLipBottom - PIPE_CAP_H, PIPE_W + 6, PIPE_CAP_H, true);

  // Bottom pipe shaft + under-cap shadow + lip
  const bottomShaftY = bottomLipTop + PIPE_CAP_H;
  const bottomShaftH = Math.max(0, SKY_H - bottomShaftY);
  drawSinglePipeSegment(ctx, pipe.x, bottomShaftY, PIPE_W, bottomShaftH + 2, false);
  ctx.fillStyle = 'rgba(20, 32, 10, 0.32)';
  ctx.fillRect(pipe.x + 1, bottomShaftY, PIPE_W - 2, 7);
  drawSinglePipeSegment(ctx, pipe.x - 3, bottomLipTop, PIPE_W + 6, PIPE_CAP_H, true);
}

function drawGround(ctx: CanvasRenderingContext2D, world: FlappyWorld) {
  const { worldW, groundOffset, skyTheme } = world;
  const isNight = skyTheme === 'night';
  const y = SKY_H;

  // Dirt base gradient
  const dirtGrad = ctx.createLinearGradient(0, y + 18, 0, WORLD_H);
  dirtGrad.addColorStop(0, isNight ? '#b5ab68' : '#e2da96');
  dirtGrad.addColorStop(1, isNight ? '#877f48' : '#c8bc72');
  ctx.fillStyle = dirtGrad;
  ctx.fillRect(0, y, worldW, GROUND_H);

  // Subtle scrolling dirt pebbles
  ctx.fillStyle = isNight ? 'rgba(60, 56, 30, 0.28)' : 'rgba(130, 118, 62, 0.24)';
  const pStep = 48;
  for (let x = -pStep - (groundOffset % pStep); x < worldW + pStep; x += pStep) {
    ctx.fillRect(x + 8, y + 36, 7, 4);
    ctx.fillRect(x + 28, y + 54, 9, 4);
    ctx.fillRect(x + 16, y + 74, 6, 4);
  }

  // Grass top strip
  ctx.fillStyle = isNight ? '#589624' : '#73bf2e';
  ctx.fillRect(0, y, worldW, 18);

  // Classic diagonal scrolling chevrons
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, worldW, 18);
  ctx.clip();
  ctx.fillStyle = isNight ? '#3d6e17' : '#558c22';
  const step = 24;
  for (let x = -step - (groundOffset % step); x < worldW + step; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, y + 18);
    ctx.lineTo(x + 12, y);
    ctx.lineTo(x + 22, y);
    ctx.lineTo(x + 10, y + 18);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Crisp bevel borders
  ctx.fillStyle = '#241a12';
  ctx.fillRect(0, y, worldW, 2.5);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.fillRect(0, y + 2.5, worldW, 2);
  ctx.fillStyle = isNight ? '#44701d' : '#548024';
  ctx.fillRect(0, y + 18, worldW, 2.5);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.fillRect(0, y + 20.5, worldW, 5);
}

function drawBird(ctx: CanvasRenderingContext2D, bird: BirdState, birdColor: BirdColor) {
  const pal = BIRD_PALETTE[birdColor];
  const cx = bird.x + BIRD_W / 2;
  const cy = bird.y + BIRD_H / 2;
  const ink = '#241a12';

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bird.rotation);

  // Small tail feather silhouette
  ctx.fillStyle = pal.belly;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-13, 0);
  ctx.lineTo(-20, -4);
  ctx.lineTo(-19, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Main plump oval body
  ctx.fillStyle = pal.body;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Warm upper highlight + lower belly shade
  ctx.fillStyle = pal.highlight;
  ctx.beginPath();
  ctx.ellipse(-2, -6, 9, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pal.belly;
  ctx.beginPath();
  ctx.ellipse(-1, 7.5, 11, 3.5, 0, 0, Math.PI);
  ctx.fill();

  // Soft rosy cheek
  ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
  ctx.beginPath();
  ctx.ellipse(2, 4.5, 3.5, 2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Re-stroke body outline over shading
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 12, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Classic large white eye + specular glint
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(6.5, -3.5, 6, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(8.5, -3.5, 2.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(7.6, -4.6, 0.9, 0, Math.PI * 2);
  ctx.fill();

  // Iconic two-part thick orange/red lips beak
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.roundRect(8, 0.5, 11.5, 4.5, 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ea580c';
  ctx.beginPath();
  ctx.roundRect(8, 5, 10.5, 4, 2);
  ctx.fill();
  ctx.stroke();

  // 3-state wing flap position (up / mid / down)
  const wingFrame = Math.floor(bird.wingPhase) % 3;
  const wingOffsetY = wingFrame === 0 ? -3.5 : wingFrame === 1 ? 0.5 : 4;
  const wingTilt = wingFrame === 0 ? -0.35 : wingFrame === 1 ? 0 : 0.3;

  ctx.save();
  ctx.translate(-5.5, wingOffsetY);
  ctx.rotate(wingTilt);
  ctx.fillStyle = pal.wing;
  ctx.beginPath();
  ctx.ellipse(0, 0, 7.8, 5.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-4, 0.5);
  ctx.lineTo(3, 0.5);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawScoreHUD(ctx: CanvasRenderingContext2D, world: FlappyWorld) {
  if (world.phase !== 'PLAYING' && world.phase !== 'CRASHING' && world.phase !== 'PAUSED') return;

  const text = String(world.score);
  ctx.save();
  ctx.font = '900 34px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillText(text, world.worldW / 2 + 2, 37);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#241a12';
  ctx.strokeText(text, world.worldW / 2, 34);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, world.worldW / 2, 34);
  ctx.restore();
}

export function renderFlappyWorld(ctx: CanvasRenderingContext2D, world: FlappyWorld) {
  ctx.save();

  if (world.shakeTimer > 0) {
    const mag = 4.5 * (world.shakeTimer / 0.16);
    ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
  }

  drawBackdrop(ctx, world);

  for (const pipe of world.pipes) {
    drawPipePair(ctx, pipe);
  }

  drawGround(ctx, world);
  drawBird(ctx, world.bird, world.birdColor);
  drawScoreHUD(ctx, world);

  if (world.flashAlpha > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${world.flashAlpha})`;
    ctx.fillRect(-10, -10, world.worldW + 20, WORLD_H + 20);
  }

  ctx.restore();
}
