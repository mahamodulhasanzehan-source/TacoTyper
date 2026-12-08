export const CANVAS_W = 400;
export const CANVAS_H = 680;

export const GRAVITY = 1580;
export const JUMP_VY = -645;
export const SPRING_VY = -1040;
export const TRAMPOLINE_VY = -1260;
export const PROPELLER_VY = -520;
export const JETPACK_VY = -880;
export const STOMP_VY = -700;

export const PLAYER_W = 36;
export const PLAYER_H = 38;
export const PLATFORM_W = 60;
export const PLATFORM_H = 14;

export type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type PlatformKind = 'normal' | 'moving' | 'breakable' | 'vanish';

export type PowerUpKind = 'spring' | 'trampoline' | 'propeller' | 'jetpack';

export type EnemyKind = 'monster_green' | 'alien_purple' | 'monster_red' | 'ufo' | 'black_hole';

export interface PowerUp {
  kind: PowerUpKind;
  offsetX: number;
  used: boolean;
  springStretch: number;
}

export interface Platform {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: PlatformKind;
  vx: number;
  broken: boolean;
  vanished: boolean;
  powerUp: PowerUp | null;
}

export interface BrokenHalf {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  side: 'left' | 'right';
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  w: number;
  h: number;
  baseX: number;
  baseY: number;
  vx: number;
  phase: number;
  hp: number;
  maxHp: number;
  points: number;
  hitFlash: number;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface ScorePopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  shootTimer: number;
  shootAngle: number;
  flipAngle: number;
  flipping: boolean;
  activePower: 'none' | 'propeller' | 'jetpack';
  powerTimer: number;
  squish: number;
}

export interface InputState {
  left: boolean;
  right: boolean;
  shootCooldown: number;
}

export interface WorldState {
  phase: GamePhase;
  player: PlayerState;
  cameraY: number;
  highestGeneratedY: number;
  startY: number;
  maxAltitudePx: number;
  heightScore: number;
  killScore: number;
  totalScore: number;
  kills: number;
  platforms: Platform[];
  brokenHalves: BrokenHalf[];
  enemies: Enemy[];
  bullets: Bullet[];
  particles: Particle[];
  popups: ScorePopup[];
  nextId: number;
  deathReason: 'fall' | 'monster' | 'black_hole' | null;
  jetpackFlameTick: number;
  gameOverFallTimer: number;
}
