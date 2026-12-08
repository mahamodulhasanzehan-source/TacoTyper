export const WORLD_H = 512;
export const GROUND_H = 112;
export const SKY_H = WORLD_H - GROUND_H; // 400

export const BIRD_W = 34;
export const BIRD_H = 24;
export const PIPE_W = 54;
export const PIPE_CAP_H = 24;
export const PIPE_GAP = 104;
export const PIPE_SPACING = 204;
export const PIPE_SPEED = 128;

export const GRAVITY = 1750;
export const FLAP_VY = -388;
export const MAX_FALL_VY = 540;

export type FlappyPhase =
  | 'TITLE_MENU'
  | 'GET_READY'
  | 'PLAYING'
  | 'PAUSED'
  | 'CRASHING'
  | 'GAME_OVER';

export type BirdColor = 'yellow' | 'blue' | 'red';
export type SkyTheme = 'day' | 'night';
export type MedalKind = 'none' | 'bronze' | 'silver' | 'gold' | 'platinum';

export interface PipePair {
  id: number;
  x: number;
  gapY: number; // Center Y of the gap
  passed: boolean;
}

export interface BirdState {
  x: number;
  y: number;
  vy: number;
  rotation: number;
  wingPhase: number;
  flapHoldTimer: number;
  alive: boolean;
}

export interface FlappyWorld {
  phase: FlappyPhase;
  worldW: number;
  bird: BirdState;
  birdColor: BirdColor;
  skyTheme: SkyTheme;
  pipes: PipePair[];
  groundOffset: number;
  bgOffset: number;
  score: number;
  flashAlpha: number;
  shakeTimer: number;
  crashTimer: number;
  bobTime: number;
  nextPipeId: number;
}

export function getMedalForScore(score: number): MedalKind {
  if (score >= 40) return 'platinum';
  if (score >= 30) return 'gold';
  if (score >= 20) return 'silver';
  if (score >= 10) return 'bronze';
  return 'none';
}
