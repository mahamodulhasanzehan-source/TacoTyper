import {
  CANVAS_H,
  CANVAS_W,
  Enemy,
  EnemyKind,
  GRAVITY,
  InputState,
  JETPACK_VY,
  JUMP_VY,
  PLATFORM_H,
  PLATFORM_W,
  PLAYER_H,
  PLAYER_W,
  Platform,
  PlatformKind,
  PowerUp,
  PowerUpKind,
  PROPELLER_VY,
  SPRING_VY,
  STOMP_VY,
  TRAMPOLINE_VY,
  WorldState,
} from './types';
import { doodleAudio } from './audio';

export interface StepCallbacks {
  onScoreChange: (totalScore: number, heightScore: number, killScore: number, kills: number) => void;
  onGameOver: (world: WorldState) => void;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));

function spawnParticles(
  world: WorldState,
  x: number,
  y: number,
  color: string,
  count: number,
  speed = 160
) {
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2);
    const s = rand(speed * 0.3, speed);
    world.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 40,
      r: rand(2.2, 4.8),
      color,
      life: rand(0.28, 0.55),
      maxLife: 0.55,
    });
  }
}

function addPopup(world: WorldState, x: number, y: number, text: string, color = '#16a34a') {
  world.popups.push({
    x: Math.max(36, Math.min(CANVAS_W - 36, x)),
    y,
    text,
    color,
    life: 0.95,
    maxLife: 0.95,
  });
}

function maybeAttachPowerUp(kind: PlatformKind, altitude: number): PowerUp | null {
  if (kind !== 'normal' && kind !== 'moving') return null;
  const r = Math.random();
  let power: PowerUpKind | null = null;
  if (r < 0.085) power = 'spring';
  else if (r < 0.115) power = 'trampoline';
  else if (r < 0.134) power = 'propeller';
  else if (altitude > 600 && r < 0.148) power = 'jetpack';
  if (!power) return null;
  return {
    kind: power,
    offsetX: rand(12, PLATFORM_W - 28),
    used: false,
    springStretch: 0,
  };
}

function createPlatform(world: WorldState, y: number, forcedKind?: PlatformKind): Platform {
  const altitude = Math.max(0, world.startY - y);
  const diff = Math.min(1, altitude / 14000);

  let kind: PlatformKind = forcedKind || 'normal';
  if (!forcedKind) {
    const r = Math.random();
    const movingChance = 0.1 + diff * 0.32;
    const vanishChance = altitude > 850 ? 0.06 + diff * 0.14 : 0;
    if (r < movingChance) kind = 'moving';
    else if (r < movingChance + vanishChance) kind = 'vanish';
    else kind = 'normal';
  }

  const x = rand(10, CANVAS_W - PLATFORM_W - 10);
  const speedBase = 58 + diff * 85;
  return {
    id: world.nextId++,
    x,
    y,
    w: PLATFORM_W,
    h: PLATFORM_H,
    kind,
    vx: kind === 'moving' ? (Math.random() < 0.5 ? -1 : 1) * rand(speedBase * 0.85, speedBase * 1.15) : 0,
    broken: false,
    vanished: false,
    powerUp: forcedKind ? null : maybeAttachPowerUp(kind, altitude),
  };
}

function maybeSpawnEnemy(world: WorldState, rowY: number, safePlat?: Platform) {
  const altitude = Math.max(0, world.startY - rowY);
  if (altitude < 750) return;

  const recentEnemy = world.enemies.some((e) => Math.abs(e.y - rowY) < 270);
  if (recentEnemy) return;

  const diff = Math.min(1, altitude / 16000);
  const spawnChance = 0.055 + diff * 0.085;
  if (Math.random() > spawnChance) return;

  const r = Math.random();
  let kind: EnemyKind = 'monster_green';
  if (altitude > 3200 && r > 0.88) kind = 'black_hole';
  else if (altitude > 2200 && r > 0.72) kind = 'ufo';
  else if (altitude > 1600 && r > 0.52) kind = 'monster_red';
  else if (altitude > 1000 && r > 0.3) kind = 'alien_purple';

  const specs: Record<EnemyKind, { w: number; h: number; hp: number; pts: number; vx: number }> = {
    monster_green: { w: 42, h: 36, hp: 1, pts: 150, vx: 38 },
    alien_purple: { w: 44, h: 38, hp: 1, pts: 200, vx: 62 },
    monster_red: { w: 48, h: 40, hp: 2, pts: 300, vx: 46 },
    ufo: { w: 58, h: 32, hp: 2, pts: 350, vx: 78 },
    black_hole: { w: 56, h: 56, hp: 999, pts: 0, vx: 0 },
  };

  const s = specs[kind];
  let baseX = rand(28, CANVAS_W - s.w - 28);
  if (safePlat) {
    const platCenter = safePlat.x + safePlat.w / 2;
    if (Math.abs(baseX + s.w / 2 - platCenter) < 62) {
      baseX = platCenter > CANVAS_W / 2 ? rand(24, Math.max(30, platCenter - 95 - s.w)) : rand(Math.min(CANVAS_W - s.w - 24, platCenter + 65), CANVAS_W - s.w - 24);
    }
  }
  const baseY = rowY - rand(28, 46);

  world.enemies.push({
    id: world.nextId++,
    kind,
    x: baseX,
    y: baseY,
    w: s.w,
    h: s.h,
    baseX,
    baseY,
    vx: (Math.random() < 0.5 ? -1 : 1) * s.vx,
    phase: rand(0, Math.PI * 2),
    hp: s.hp,
    maxHp: s.hp,
    points: s.pts,
    hitFlash: 0,
  });
}

function generateUpTo(world: WorldState, targetTopY: number) {
  while (world.highestGeneratedY > targetTopY) {
    const altitude = Math.max(0, world.startY - world.highestGeneratedY);
    const diff = Math.min(1, altitude / 14000);
    const minGap = 46 + diff * 18;
    const maxGap = 86 + diff * 18; // Always <= 104px (well within ~131px max jump)
    const nextY = world.highestGeneratedY - rand(minGap, maxGap);

    const safePlat = createPlatform(world, nextY);
    world.platforms.push(safePlat);

    // Optional brown breakable decoy platform offset vertically
    if (altitude > 260 && Math.random() < 0.22 + diff * 0.12) {
      const decoyY = nextY - rand(-16, 18);
      const decoy = createPlatform(world, decoyY, 'breakable');
      if (Math.abs(decoy.x - safePlat.x) > 68) {
        world.platforms.push(decoy);
      }
    }

    maybeSpawnEnemy(world, nextY, safePlat);
    world.highestGeneratedY = nextY;
  }
}

export function createInitialWorld(phase: 'TITLE_MENU' | 'PLAYING' = 'TITLE_MENU'): WorldState {
  const startY = CANVAS_H - 64;
  const world: WorldState = {
    phase,
    player: {
      x: CANVAS_W / 2 - PLAYER_W / 2,
      y: startY - PLAYER_H,
      vx: 0,
      vy: JUMP_VY,
      w: PLAYER_W,
      h: PLAYER_H,
      facing: 1,
      shootTimer: 0,
      shootAngle: -Math.PI / 2,
      flipAngle: 0,
      flipping: false,
      activePower: 'none',
      powerTimer: 0,
      squish: 0,
    },
    cameraY: 0,
    highestGeneratedY: startY,
    startY,
    maxAltitudePx: 0,
    heightScore: 0,
    killScore: 0,
    totalScore: 0,
    kills: 0,
    platforms: [],
    brokenHalves: [],
    enemies: [],
    bullets: [],
    particles: [],
    popups: [],
    nextId: 1,
    deathReason: null,
    jetpackFlameTick: 0,
    gameOverFallTimer: 0,
  };

  // Guaranteed starting base platform under the Doodler
  world.platforms.push({
    id: world.nextId++,
    x: CANVAS_W / 2 - PLATFORM_W / 2,
    y: startY,
    w: PLATFORM_W,
    h: PLATFORM_H,
    kind: 'normal',
    vx: 0,
    broken: false,
    vanished: false,
    powerUp: null,
  });

  // Extra starter green platforms along the bottom
  for (let i = 0; i < 4; i++) {
    const px = i < 2 ? rand(16, 115) : rand(255, CANVAS_W - PLATFORM_W - 16);
    world.platforms.push({
      id: world.nextId++,
      x: px,
      y: startY - rand(18, 92),
      w: PLATFORM_W,
      h: PLATFORM_H,
      kind: 'normal',
      vx: 0,
      broken: false,
      vanished: false,
      powerUp: null,
    });
  }

  generateUpTo(world, -CANVAS_H * 0.7);
  return world;
}

export function fireShot(world: WorldState, targetCanvasX?: number, targetCanvasY?: number) {
  if (world.phase !== 'PLAYING') return;
  if (world.player.activePower !== 'none') return;

  const noseOriginX = world.player.x + world.player.w / 2;
  const noseOriginY = world.player.y - 2;

  let angle = -Math.PI / 2;
  if (targetCanvasX !== undefined && targetCanvasY !== undefined) {
    const screenPlayerY = world.player.y - world.cameraY;
    const dx = targetCanvasX - noseOriginX;
    const dy = Math.min(-35, targetCanvasY - screenPlayerY);
    angle = Math.atan2(dy, dx);
    // Clamp upward cone so shots always travel upward
    angle = Math.max(-Math.PI + 0.38, Math.min(-0.38, angle));
    if (Math.abs(dx) > 16) {
      world.player.facing = dx >= 0 ? 1 : -1;
    }
  }

  const muzzleX = noseOriginX + Math.cos(angle) * 16;
  const muzzleY = noseOriginY + Math.sin(angle) * 16;
  const speed = 780;
  world.bullets.push({
    x: muzzleX,
    y: muzzleY,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    r: 4.5,
  });
  spawnParticles(world, muzzleX, muzzleY, '#d9f99d', 4, 70);

  world.player.shootTimer = 0.16;
  world.player.shootAngle = angle;
  doodleAudio.playShoot();
}

function awardEnemyKill(world: WorldState, enemy: Enemy, callbacks: StepCallbacks) {
  world.kills += 1;
  world.killScore += enemy.points;
  world.totalScore = world.heightScore + world.killScore;

  const colorMap: Record<EnemyKind, string> = {
    monster_green: '#65a30d',
    alien_purple: '#a855f7',
    monster_red: '#ef4444',
    ufo: '#38bdf8',
    black_hole: '#6366f1',
  };

  spawnParticles(
    world,
    enemy.x + enemy.w / 2,
    enemy.y + enemy.h / 2,
    colorMap[enemy.kind],
    14,
    190
  );
  addPopup(world, enemy.x + enemy.w / 2, enemy.y, `+${enemy.points}`, '#16a34a');
  doodleAudio.playEnemyKill();

  callbacks.onScoreChange(world.totalScore, world.heightScore, world.killScore, world.kills);
}

export function stepTitlePreview(world: WorldState, dt: number) {
  const p = world.player;
  p.vy += GRAVITY * dt;
  p.y += p.vy * dt;
  p.squish = Math.max(0, p.squish - dt * 5);

  const floorPlat = world.platforms[0];
  if (floorPlat && p.vy > 0 && p.y + p.h >= floorPlat.y) {
    p.y = floorPlat.y - p.h;
    p.vy = JUMP_VY * 0.88;
    p.squish = 1;
  }
}

export function stepWorld(
  world: WorldState,
  dt: number,
  input: InputState,
  callbacks: StepCallbacks
) {
  if (world.phase === 'TITLE_MENU') {
    stepTitlePreview(world, dt);
    return;
  }
  if (world.phase !== 'PLAYING') return;

  const p = world.player;
  input.shootCooldown = Math.max(0, input.shootCooldown - dt);
  p.shootTimer = Math.max(0, p.shootTimer - dt);
  p.squish = Math.max(0, p.squish - dt * 5);

  // Horizontal movement + responsiveness
  const moveAccel = 2250;
  const maxVx = 365;
  if (input.left && !input.right) {
    p.vx = Math.max(-maxVx, p.vx - moveAccel * dt);
    p.facing = -1;
  } else if (input.right && !input.left) {
    p.vx = Math.min(maxVx, p.vx + moveAccel * dt);
    p.facing = 1;
  } else {
    const friction = Math.pow(0.0018, dt);
    p.vx *= friction;
    if (Math.abs(p.vx) < 6) p.vx = 0;
  }

  p.x += p.vx * dt;

  // Classic Doodle Jump horizontal wrap-around
  if (p.x + p.w / 2 < 0) {
    p.x += CANVAS_W;
  } else if (p.x + p.w / 2 > CANVAS_W) {
    p.x -= CANVAS_W;
  }

  // Active flight power-ups vs normal gravity
  if (p.activePower === 'jetpack') {
    p.vy = JETPACK_VY;
    p.powerTimer -= dt;
    world.jetpackFlameTick += dt;
    doodleAudio.playFlightTick('jetpack');
    if (Math.random() < 0.75) {
      world.particles.push({
        x: p.x + (p.facing === 1 ? 4 : p.w - 4) + rand(-4, 4),
        y: p.y + p.h - 2,
        vx: rand(-35, 35),
        vy: rand(120, 240),
        r: rand(2.5, 5),
        color: Math.random() < 0.5 ? '#f97316' : '#facc15',
        life: 0.26,
        maxLife: 0.26,
      });
    }
    if (p.powerTimer <= 0) {
      p.activePower = 'none';
      p.vy = -440;
    }
  } else if (p.activePower === 'propeller') {
    p.vy = PROPELLER_VY;
    p.powerTimer -= dt;
    doodleAudio.playFlightTick('propeller');
    if (p.powerTimer <= 0) {
      p.activePower = 'none';
      p.vy = -340;
    }
  } else {
    p.vy += GRAVITY * dt;
  }

  const prevBottom = p.y + p.h;
  p.y += p.vy * dt;
  const currBottom = p.y + p.h;

  // Somersault rotation during trampoline/super bounce
  if (p.flipping) {
    p.flipAngle += dt * 11.5 * p.facing;
    if (Math.abs(p.flipAngle) >= Math.PI * 2) {
      p.flipAngle = 0;
      p.flipping = false;
    }
  }

  // Update moving platforms & spring animation
  for (const plat of world.platforms) {
    if (plat.kind === 'moving' && !plat.broken && !plat.vanished) {
      plat.x += plat.vx * dt;
      if (plat.x <= 6) {
        plat.x = 6;
        plat.vx = Math.abs(plat.vx);
      } else if (plat.x + plat.w >= CANVAS_W - 6) {
        plat.x = CANVAS_W - 6 - plat.w;
        plat.vx = -Math.abs(plat.vx);
      }
    }
    if (plat.powerUp && plat.powerUp.springStretch > 0) {
      plat.powerUp.springStretch = Math.max(0, plat.powerUp.springStretch - dt * 3);
    }
  }

  // Check power-up pickups (propeller & jetpack can be grabbed moving up or down)
  if (p.activePower === 'none') {
    for (const plat of world.platforms) {
      if (plat.vanished || plat.broken || !plat.powerUp || plat.powerUp.used) continue;
      const pu = plat.powerUp;
      if (pu.kind !== 'propeller' && pu.kind !== 'jetpack') continue;
      const puX = plat.x + pu.offsetX;
      const puY = plat.y - 22;
      if (
        p.x + p.w > puX - 4 &&
        p.x < puX + 24 &&
        p.y + p.h > puY - 4 &&
        p.y < plat.y + 4
      ) {
        pu.used = true;
        p.activePower = pu.kind;
        p.powerTimer = pu.kind === 'jetpack' ? 2.85 : 2.6;
        p.flipping = false;
        p.flipAngle = 0;
        doodleAudio.playPowerUp();
        addPopup(
          world,
          p.x + p.w / 2,
          p.y - 8,
          pu.kind === 'jetpack' ? 'JETPACK!' : 'PROPELLER!',
          '#ea580c'
        );
        break;
      }
    }
  }

  // Platform landing collisions (falling downward)
  if (p.vy > 0 && p.activePower === 'none') {
    for (const plat of world.platforms) {
      if (plat.broken || plat.vanished) continue;
      const footLeft = p.x + 6;
      const footRight = p.x + p.w - 6;

      // Also check wrapped horizontal position near screen edges
      const overlapsNormal = footRight >= plat.x && footLeft <= plat.x + plat.w;
      const overlapsWrapLeft = footRight - CANVAS_W >= plat.x && footLeft - CANVAS_W <= plat.x + plat.w;
      const overlapsWrapRight = footRight + CANVAS_W >= plat.x && footLeft + CANVAS_W <= plat.x + plat.w;

      if (!overlapsNormal && !overlapsWrapLeft && !overlapsWrapRight) continue;

      const landTol = Math.max(10, p.vy * dt * 1.15);
      if (prevBottom <= plat.y + landTol && currBottom >= plat.y) {
        if (plat.kind === 'breakable') {
          plat.broken = true;
          doodleAudio.playBreak();
          const halfW = plat.w / 2;
          world.brokenHalves.push(
            {
              x: plat.x,
              y: plat.y,
              w: halfW,
              h: plat.h,
              vx: -28,
              vy: 20,
              angle: 0,
              vAngle: -2.8,
              side: 'left',
            },
            {
              x: plat.x + halfW,
              y: plat.y,
              w: halfW,
              h: plat.h,
              vx: 28,
              vy: 20,
              angle: 0,
              vAngle: 2.8,
              side: 'right',
            }
          );
          continue;
        }

        p.y = plat.y - p.h;
        p.squish = 1;

        // Check platform spring or trampoline first
        const pu = plat.powerUp;
        if (pu && (pu.kind === 'spring' || pu.kind === 'trampoline')) {
          const puX = plat.x + pu.offsetX;
          const puW = pu.kind === 'trampoline' ? 30 : 18;
          if (footRight >= puX - 5 && footLeft <= puX + puW + 5) {
            if (pu.kind === 'spring') {
              p.vy = SPRING_VY;
              pu.springStretch = 1;
              doodleAudio.playSpring();
              spawnParticles(world, puX + puW / 2, plat.y, '#94a3b8', 6, 90);
              break;
            } else {
              p.vy = TRAMPOLINE_VY;
              p.flipping = true;
              p.flipAngle = 0;
              pu.springStretch = 1;
              doodleAudio.playTrampoline();
              spawnParticles(world, puX + puW / 2, plat.y, '#ef4444', 8, 120);
              break;
            }
          }
        }

        p.vy = JUMP_VY;
        doodleAudio.playJump();

        if (plat.kind === 'vanish') {
          plat.vanished = true;
          spawnParticles(world, plat.x + plat.w / 2, plat.y + plat.h / 2, '#cbd5e1', 8, 85);
        }
        break;
      }
    }
  }

  // Update broken platform halves
  for (const half of world.brokenHalves) {
    half.vy += GRAVITY * 0.72 * dt;
    half.x += half.vx * dt;
    half.y += half.vy * dt;
    half.angle += half.vAngle * dt;
  }

  // Update bullets & bullet-vs-enemy hits
  for (let i = world.bullets.length - 1; i >= 0; i--) {
    const b = world.bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    if (b.y < world.cameraY - 40 || b.x < -30 || b.x > CANVAS_W + 30) {
      world.bullets.splice(i, 1);
      continue;
    }

    let bulletConsumed = false;
    for (let j = world.enemies.length - 1; j >= 0; j--) {
      const e = world.enemies[j];
      if (e.kind === 'black_hole') continue;
      if (
        b.x + b.r >= e.x &&
        b.x - b.r <= e.x + e.w &&
        b.y + b.r >= e.y &&
        b.y - b.r <= e.y + e.h
      ) {
        e.hp -= 1;
        e.hitFlash = 0.14;
        bulletConsumed = true;
        spawnParticles(world, b.x, b.y, '#fde047', 5, 110);
        if (e.hp <= 0) {
          awardEnemyKill(world, e, callbacks);
          world.enemies.splice(j, 1);
        } else {
          doodleAudio.playEnemyHit();
        }
        break;
      }
    }
    if (bulletConsumed) {
      world.bullets.splice(i, 1);
    }
  }

  // Update enemies & player-vs-enemy collisions
  for (let j = world.enemies.length - 1; j >= 0; j--) {
    const e = world.enemies[j];
    e.phase += dt * 3.2;
    e.hitFlash = Math.max(0, e.hitFlash - dt);

    if (e.kind !== 'black_hole') {
      if (e.kind === 'ufo' || e.kind === 'alien_purple') {
        e.x += e.vx * dt;
        if (e.x <= 12) {
          e.x = 12;
          e.vx = Math.abs(e.vx);
        } else if (e.x + e.w >= CANVAS_W - 12) {
          e.x = CANVAS_W - 12 - e.w;
          e.vx = -Math.abs(e.vx);
        }
        e.y = e.baseY + Math.sin(e.phase) * 10;
      } else {
        e.x = e.baseX + Math.sin(e.phase * 0.7) * 26;
        e.x = Math.max(10, Math.min(CANVAS_W - e.w - 10, e.x));
      }
    }

    // Black hole slight gravitational pull + fatal center
    if (e.kind === 'black_hole') {
      const ecx = e.x + e.w / 2;
      const ecy = e.y + e.h / 2;
      const pcx = p.x + p.w / 2;
      const pcy = p.y + p.h / 2;
      const dx = ecx - pcx;
      const dy = ecy - pcy;
      const dist = Math.hypot(dx, dy);

      if (p.activePower === 'none' && dist < 95 && dist > 1) {
        p.vx += (dx / dist) * 220 * dt;
      }
      if (p.activePower === 'none' && dist < 24) {
        world.phase = 'GAME_OVER';
        world.deathReason = 'black_hole';
        doodleAudio.playGameOver();
        callbacks.onGameOver(world);
        return;
      }
      continue;
    }

    // Standard monster/UFO overlap
    const padX = 5;
    const padY = 5;
    const hit =
      p.x + p.w - padX > e.x &&
      p.x + padX < e.x + e.w &&
      p.y + p.h - padY > e.y &&
      p.y + padY < e.y + e.h;

    if (hit) {
      if (p.activePower !== 'none') {
        // Flying with jetpack or propeller smashes right through enemies
        awardEnemyKill(world, e, callbacks);
        world.enemies.splice(j, 1);
        continue;
      }

      // Stomp check: falling onto upper ~55% of enemy
      if (p.vy > 0 && prevBottom <= e.y + e.h * 0.62) {
        p.y = e.y - p.h;
        p.vy = STOMP_VY;
        p.squish = 1;
        awardEnemyKill(world, e, callbacks);
        world.enemies.splice(j, 1);
        continue;
      }

      // Touched from side/below -> Game Over
      world.phase = 'GAME_OVER';
      world.deathReason = 'monster';
      p.vy = -180;
      spawnParticles(world, p.x + p.w / 2, p.y + p.h / 2, '#facc15', 14, 160);
      doodleAudio.playGameOver();
      callbacks.onGameOver(world);
      return;
    }
  }

  // Camera follow upward only (never scrolls down!)
  const targetCameraY = p.y - CANVAS_H * 0.42;
  if (targetCameraY < world.cameraY) {
    world.cameraY = targetCameraY;
  }

  // Track altitude & score
  const currentAlt = Math.max(0, world.startY - p.y);
  if (currentAlt > world.maxAltitudePx) {
    world.maxAltitudePx = currentAlt;
    const newHeightScore = Math.floor(world.maxAltitudePx / 10);
    if (newHeightScore !== world.heightScore) {
      world.heightScore = newHeightScore;
      world.totalScore = world.heightScore + world.killScore;
      callbacks.onScoreChange(world.totalScore, world.heightScore, world.killScore, world.kills);
    }
  }

  // Procedural generation ahead of camera
  generateUpTo(world, world.cameraY - CANVAS_H * 0.9);

  // Prune off-screen bottom entities
  const cullY = world.cameraY + CANVAS_H + 120;
  world.platforms = world.platforms.filter((pl) => pl.y < cullY && !pl.vanished);
  world.brokenHalves = world.brokenHalves.filter((bh) => bh.y < cullY);
  world.enemies = world.enemies.filter((en) => en.y < cullY);

  // Update particles & floating popups
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const pt = world.particles[i];
    pt.vy += 320 * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) world.particles.splice(i, 1);
  }

  for (let i = world.popups.length - 1; i >= 0; i--) {
    const pop = world.popups[i];
    pop.y -= 34 * dt;
    pop.life -= dt;
    if (pop.life <= 0) world.popups.splice(i, 1);
  }

  // Fall below screen -> Game Over
  if (p.y > world.cameraY + CANVAS_H + 24) {
    world.phase = 'GAME_OVER';
    world.deathReason = 'fall';
    doodleAudio.playGameOver();
    callbacks.onGameOver(world);
  }
}
