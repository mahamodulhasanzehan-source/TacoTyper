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

  // Sky base fill
  ctx.fillStyle = isNight ? '#0d3b4c' : '#4ec0ca';
  ctx.fillRect(0, 0, worldW, SKY_H);

  // Subtle stars in night mode
  if (isNight) {
    ctx.fillStyle = 'rgba(255, 255, 224, 0.72)';
    const starStep = 72;
    for (let sx = 18; sx < worldW; sx += starStep) {
      const sy1 = 36 + ((sx * 17) % 130);
      const sy2 = 74 + ((sx * 29) % 140);
      ctx.fillRect(sx, sy1, 2, 2);
      ctx.fillRect((sx + 34) % worldW, sy2, 2, 2);
    }
  }

  const tileW = 144;
  const startX = -(bgOffset % tileW);

  // Clouds band
  ctx.fillStyle = isNight ? '#1b5063' : '#e8f9fa';
  for (let x = startX; x < worldW + tileW; x += tileW) {
    ctx.beginPath();
    ctx.arc(x + 24, SKY_H - 96, 22, 0, Math.PI * 2);
    ctx.arc(x + 50, SKY_H - 104, 28, 0, Math.PI * 2);
    ctx.arc(x + 82, SKY_H - 98, 24, 0, Math.PI * 2);
    ctx.arc(x + 114, SKY_H - 94, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x, SKY_H - 94, tileW + 2, 94);
  }

  // Distant city skyline silhouettes
  const buildings = [
    { dx: 4, w: 26, h: 66 },
    { dx: 34, w: 20, h: 48 },
    { dx: 58, w: 30, h: 78 },
    { dx: 92, w: 22, h: 54 },
    { dx: 118, w: 22, h: 62 },
  ];

  const bldgColor = isNight ? '#154354' : '#9be0e6';
  const bldgShade = isNight ? '#113745' : '#85d2d9';
  const winColor = isNight ? '#fbbf24' : '#c6f1f5';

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

  // Scalloped horizon bushes
  ctx.fillStyle = isNight ? '#1d6938' : '#74cf56';
  for (let x = startX; x < worldW + tileW; x += 48) {
    ctx.beginPath();
    ctx.arc(x + 12, SKY_H - 12, 16, Math.PI, 0);
    ctx.arc(x + 34, SKY_H - 14, 18, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(x, SKY_H - 14, 49, 14);
  }
}

function drawSinglePipeSegment(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
) {
  if (h <= 0) return;

  ctx.fillStyle = '#73bf2e';
  ctx.fillRect(x, y, w, h);

  // Classic cylindrical vertical pixel shading bands
  ctx.fillStyle = '#9ce659';
  ctx.fillRect(x + 4, y, 8, h);
  ctx.fillRect(x + 15, y, 3, h);

  ctx.fillStyle = '#558022';
  ctx.fillRect(x + w - 12, y, 8, h);
  ctx.fillRect(x + w - 16, y, 2, h);

  ctx.strokeStyle = '#2c1e16';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(x, y, w, h);
}

function drawPipePair(ctx: CanvasRenderingContext2D, pipe: PipePair) {
  const topLipBottom = pipe.gapY - PIPE_GAP / 2;
  const bottomLipTop = pipe.gapY + PIPE_GAP / 2;

  // Top pipe shaft + lip
  const topShaftH = Math.max(0, topLipBottom - PIPE_CAP_H);
  drawSinglePipeSegment(ctx, pipe.x, -4, PIPE_W, topShaftH + 4);
  drawSinglePipeSegment(
    ctx,
    pipe.x - 3,
    topLipBottom - PIPE_CAP_H,
    PIPE_W + 6,
    PIPE_CAP_H
  );

  // Bottom pipe shaft + lip
  const bottomShaftY = bottomLipTop + PIPE_CAP_H;
  const bottomShaftH = Math.max(0, SKY_H - bottomShaftY);
  drawSinglePipeSegment(ctx, pipe.x, bottomShaftY, PIPE_W, bottomShaftH + 2);
  drawSinglePipeSegment(ctx, pipe.x - 3, bottomLipTop, PIPE_W + 6, PIPE_CAP_H);
}

function drawGround(ctx: CanvasRenderingContext2D, world: FlappyWorld) {
  const { worldW, groundOffset, skyTheme } = world;
  const isNight = skyTheme === 'night';
  const y = SKY_H;

  // Dirt base
  ctx.fillStyle = isNight ? '#b5ad6d' : '#ded895';
  ctx.fillRect(0, y, worldW, GROUND_H);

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

  // Crisp top & bottom borders on grass strip
  ctx.fillStyle = '#2c1e16';
  ctx.fillRect(0, y, worldW, 2.5);
  ctx.fillStyle = isNight ? '#44701d' : '#548024';
  ctx.fillRect(0, y + 18, worldW, 2.5);
}

function drawBird(ctx: CanvasRenderingContext2D, bird: BirdState, birdColor: BirdColor) {
  const pal = BIRD_PALETTE[birdColor];
  const cx = bird.x + BIRD_W / 2;
  const cy = bird.y + BIRD_H / 2;
  const ink = '#2c1e16';

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bird.rotation);

  // Main plump oval body
  ctx.fillStyle = pal.body;
  ctx.strokeStyle = ink;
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

  // Re-stroke body outline over shading
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 12, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Classic large white eye + pupil
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(6.5, -3.5, 6, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(8.5, -3.5, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Iconic two-part thick orange/red lips beak
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.roundRect(8, 0.5, 11, 4.5, 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ea580c';
  ctx.beginPath();
  ctx.roundRect(8, 5, 10, 4, 2);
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
  ctx.ellipse(0, 0, 7.5, 5, 0, 0, Math.PI * 2);
  ctx.fill();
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

  // Crisp pixel drop shadow & outline
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#2c1e16';
  ctx.strokeText(text, world.worldW / 2, 34);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, world.worldW / 2, 34);
  ctx.restore();
}

export function renderFlappyWorld(ctx: CanvasRenderingContext2D, world: FlappyWorld) {
  ctx.save();

  // Impact micro-shake
  if (world.shakeTimer > 0) {
    const mag = 4 * (world.shakeTimer / 0.16);
    ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
  }

  drawBackdrop(ctx, world);

  for (const pipe of world.pipes) {
    drawPipePair(ctx, pipe);
  }

  drawGround(ctx, world);
  drawBird(ctx, world.bird, world.birdColor);
  drawScoreHUD(ctx, world);

  // Classic white impact flash
  if (world.flashAlpha > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${world.flashAlpha})`;
    ctx.fillRect(-10, -10, world.worldW + 20, WORLD_H + 20);
  }

  ctx.restore();
}
