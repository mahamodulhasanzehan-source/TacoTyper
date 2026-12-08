import {
  BIRD_H,
  BIRD_W,
  BirdColor,
  FLAP_VY,
  FlappyWorld,
  GRAVITY,
  MAX_FALL_VY,
  PIPE_CAP_H,
  PIPE_GAP,
  PIPE_SPACING,
  PIPE_SPEED,
  PIPE_W,
  SKY_H,
  SkyTheme,
} from './types';
import { flappyAudio } from './audio';

export interface FlappyCallbacks {
  onScoreChange: (score: number) => void;
  onPhaseChange: (phase: FlappyWorld['phase']) => void;
  onGameOver: (score: number) => void;
}

const BIRD_COLORS: BirdColor[] = ['yellow', 'blue', 'red'];
const SKY_THEMES: SkyTheme[] = ['day', 'night'];

export function computeBirdX(worldW: number): number {
  return Math.max(66, Math.min(190, Math.round(worldW * 0.28)));
}

function randomBirdColor(): BirdColor {
  return BIRD_COLORS[Math.floor(Math.random() * BIRD_COLORS.length)];
}

function randomSkyTheme(): SkyTheme {
  return SKY_THEMES[Math.floor(Math.random() * SKY_THEMES.length)];
}

function randomGapY(prevGapY?: number): number {
  const minGapY = 86;
  const maxGapY = SKY_H - 86;
  if (prevGapY === undefined) {
    return minGapY + Math.random() * (maxGapY - minGapY);
  }
  const maxDelta = 155;
  const lo = Math.max(minGapY, prevGapY - maxDelta);
  const hi = Math.min(maxGapY, prevGapY + maxDelta);
  return lo + Math.random() * (hi - lo);
}

export function createFlappyWorld(
  worldW: number,
  phase: 'TITLE_MENU' | 'GET_READY' = 'TITLE_MENU',
  forcedBirdColor?: BirdColor,
  forcedSkyTheme?: SkyTheme
): FlappyWorld {
  const birdX = computeBirdX(worldW);
  return {
    phase,
    worldW,
    bird: {
      x: birdX,
      y: SKY_H * 0.46 - BIRD_H / 2,
      vy: 0,
      rotation: 0,
      wingPhase: 0,
      flapHoldTimer: 0,
      alive: true,
    },
    birdColor: forcedBirdColor || randomBirdColor(),
    skyTheme: forcedSkyTheme || randomSkyTheme(),
    pipes: [],
    groundOffset: 0,
    bgOffset: 0,
    score: 0,
    flashAlpha: 0,
    shakeTimer: 0,
    crashTimer: 0,
    bobTime: 0,
    nextPipeId: 1,
  };
}

export function resizeFlappyWorld(world: FlappyWorld, newWorldW: number) {
  const oldBirdX = world.bird.x;
  const newBirdX = computeBirdX(newWorldW);
  const dx = newBirdX - oldBirdX;
  world.worldW = newWorldW;
  world.bird.x = newBirdX;
  if (Math.abs(dx) > 0.5) {
    for (const p of world.pipes) {
      p.x += dx;
    }
  }
}

export function triggerFlap(world: FlappyWorld, callbacks: FlappyCallbacks) {
  if (world.phase === 'GET_READY') {
    world.phase = 'PLAYING';
    callbacks.onPhaseChange('PLAYING');
    // Spawn first pipe with comfortable initial runway
    const firstPipeX = Math.max(world.worldW + 60, world.bird.x + 330);
    world.pipes = [
      {
        id: world.nextPipeId++,
        x: firstPipeX,
        gapY: randomGapY(),
        passed: false,
      },
    ];
  }

  if (world.phase !== 'PLAYING' || !world.bird.alive) return;

  world.bird.vy = FLAP_VY;
  world.bird.rotation = -0.44; // Instant snappy -25 deg tilt on flap
  world.bird.flapHoldTimer = 0.2;
  world.bird.wingPhase = 0;
  flappyAudio.playFlap();
}

function triggerCrash(world: FlappyWorld, hitGroundImmediately: boolean, callbacks: FlappyCallbacks) {
  if (!world.bird.alive) return;
  world.bird.alive = false;
  world.flashAlpha = 0.85;
  world.shakeTimer = 0.16;
  flappyAudio.playHit();

  if (hitGroundImmediately) {
    world.bird.y = SKY_H - BIRD_H;
    world.bird.vy = 0;
    world.phase = 'GAME_OVER';
    flappyAudio.playSwoosh();
    callbacks.onPhaseChange('GAME_OVER');
    callbacks.onGameOver(world.score);
  } else {
    world.bird.vy = Math.max(0, world.bird.vy);
    world.phase = 'CRASHING';
    world.crashTimer = 0;
    flappyAudio.playDie();
    callbacks.onPhaseChange('CRASHING');
  }
}

function checkPipeCollision(world: FlappyWorld): boolean {
  const b = world.bird;
  // Slightly forgiving ellipse/box inset matching original Flappy Bird feel
  const hitLeft = b.x + 4;
  const hitRight = b.x + BIRD_W - 4;
  const hitTop = b.y + 3;
  const hitBottom = b.y + BIRD_H - 3;

  for (const pipe of world.pipes) {
    const capLeft = pipe.x - 2;
    const capRight = pipe.x + PIPE_W + 2;
    if (hitRight <= pipe.x && hitRight <= capLeft) continue;
    if (hitLeft >= pipe.x + PIPE_W && hitLeft >= capRight) continue;

    const topPipeBottom = pipe.gapY - PIPE_GAP / 2;
    const bottomPipeTop = pipe.gapY + PIPE_GAP / 2;

    // Top pipe shaft + lip (extends above y=0 so bird cannot fly over)
    if (hitTop < topPipeBottom) {
      const overlapsShaft = hitRight > pipe.x && hitLeft < pipe.x + PIPE_W;
      const overlapsLip =
        hitTop < topPipeBottom &&
        hitBottom > topPipeBottom - PIPE_CAP_H &&
        hitRight > capLeft &&
        hitLeft < capRight;
      if (overlapsShaft || overlapsLip) return true;
    }

    // Bottom pipe shaft + lip
    if (hitBottom > bottomPipeTop) {
      const overlapsShaft = hitRight > pipe.x && hitLeft < pipe.x + PIPE_W;
      const overlapsLip =
        hitBottom > bottomPipeTop &&
        hitTop < bottomPipeTop + PIPE_CAP_H &&
        hitRight > capLeft &&
        hitLeft < capRight;
      if (overlapsShaft || overlapsLip) return true;
    }
  }
  return false;
}

export function stepFlappyWorld(world: FlappyWorld, dt: number, callbacks: FlappyCallbacks) {
  world.flashAlpha = Math.max(0, world.flashAlpha - dt * 4.2);
  world.shakeTimer = Math.max(0, world.shakeTimer - dt);

  if (world.phase === 'PAUSED' || world.phase === 'GAME_OVER') {
    return;
  }

  // Idle bobbing on Title Menu & Get Ready
  if (world.phase === 'TITLE_MENU' || world.phase === 'GET_READY') {
    world.bobTime += dt;
    world.groundOffset = (world.groundOffset + PIPE_SPEED * dt) % 24;
    world.bgOffset = (world.bgOffset + PIPE_SPEED * 0.16 * dt) % 288;
    const baseY = SKY_H * (world.phase === 'TITLE_MENU' ? 0.39 : 0.46) - BIRD_H / 2;
    world.bird.y = baseY + Math.sin(world.bobTime * 5.2) * 6;
    world.bird.rotation = 0;
    world.bird.wingPhase += dt * 11;
    return;
  }

  // Plummets straight down after pipe collision until hitting grass
  if (world.phase === 'CRASHING') {
    world.crashTimer += dt;
    world.bird.vy = Math.min(MAX_FALL_VY * 1.15, world.bird.vy + GRAVITY * dt);
    world.bird.y += world.bird.vy * dt;
    world.bird.rotation = Math.min(Math.PI / 2, world.bird.rotation + dt * 6.5);

    if (world.bird.y + BIRD_H >= SKY_H) {
      world.bird.y = SKY_H - BIRD_H;
      world.bird.vy = 0;
      world.bird.rotation = Math.PI / 2;
      world.phase = 'GAME_OVER';
      flappyAudio.playSwoosh();
      callbacks.onPhaseChange('GAME_OVER');
      callbacks.onGameOver(world.score);
    }
    return;
  }

  // Active PLAYING state
  world.groundOffset = (world.groundOffset + PIPE_SPEED * dt) % 24;
  world.bgOffset = (world.bgOffset + PIPE_SPEED * 0.16 * dt) % 288;

  const b = world.bird;
  b.vy = Math.min(MAX_FALL_VY, b.vy + GRAVITY * dt);
  b.y += b.vy * dt;

  // Soft ceiling clamp like original Flappy Bird
  if (b.y < 0) {
    b.y = 0;
    if (b.vy < 0) b.vy = 0;
  }

  // Authentic rotation curve: hold upward tilt briefly after flap, then pitch nose-down smoothly
  b.flapHoldTimer = Math.max(0, b.flapHoldTimer - dt);
  if (b.vy < 140 || b.flapHoldTimer > 0) {
    b.rotation += (-0.44 - b.rotation) * Math.min(1, dt * 18);
    b.wingPhase += dt * 16;
  } else {
    const fallFactor = Math.min(1, (b.vy - 140) / (MAX_FALL_VY - 140));
    const targetAngle = -0.44 + (Math.PI / 2 + 0.44) * Math.pow(fallFactor, 1.15);
    b.rotation = Math.min(Math.PI / 2, Math.max(b.rotation, targetAngle));
    // Wings stop flapping mid-dive
    b.wingPhase = 1;
  }

  // Move pipes & check pass score
  for (const pipe of world.pipes) {
    pipe.x -= PIPE_SPEED * dt;
    if (!pipe.passed && pipe.x + PIPE_W / 2 < b.x + BIRD_W / 2) {
      pipe.passed = true;
      world.score += 1;
      flappyAudio.playScore();
      callbacks.onScoreChange(world.score);
    }
  }

  // Spawn new pipes dynamically to cover any screen aspect ratio
  const spawnHorizon = world.worldW + PIPE_W + 60;
  let rightMostX = world.pipes.length > 0 ? world.pipes[world.pipes.length - 1].x : world.worldW;
  while (rightMostX < spawnHorizon) {
    const prevGapY = world.pipes.length > 0 ? world.pipes[world.pipes.length - 1].gapY : undefined;
    const nextX = rightMostX + PIPE_SPACING;
    world.pipes.push({
      id: world.nextPipeId++,
      x: nextX,
      gapY: randomGapY(prevGapY),
      passed: false,
    });
    rightMostX = nextX;
  }

  // Remove pipes off left edge
  while (world.pipes.length > 0 && world.pipes[0].x + PIPE_W < -20) {
    world.pipes.shift();
  }

  // Ground collision
  if (b.y + BIRD_H >= SKY_H) {
    triggerCrash(world, true, callbacks);
    return;
  }

  // Pipe collision
  if (checkPipeCollision(world)) {
    triggerCrash(world, false, callbacks);
  }
}
