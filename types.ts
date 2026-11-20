
export type WordType = 'normal' | 'rotten' | 'heart';

export interface WordEntity {
  id: string;
  text: string;
  type: WordType;
  x: number;
  y: number;
  typed: string;
  speed: number;
}

export type GameScreen = 
  | 'hub'
  | 'start' 
  | 'username-setup'
  | 'mode-select'
  | 'level-select' 
  | 'infinite-select' 
  | 'playing' 
  | 'speed-test-playing'
  | 'speed-test-result'
  | 'paused' 
  | 'level-complete' 
  | 'boss-intro' 
  | 'game-over';

export type GameMode = 'standard' | 'infinite' | 'boss' | 'universal' | 'speed-test';
export type PlayStyle = 'unrated' | 'competitive';

export type StreakState = 'normal' | 'fiesta' | 'spicy';

export interface LevelConfig {
  name: string;
  goal: number;
  words: string[];
  traps: string[];
  emoji: string;
  speed?: number;
  spawnRate?: number;
}

export interface InfiniteConfig {
  speedMult: number;
  difficultyIncrease: number;
  wordsTyped: number;
}

export interface UniversalConfig {
  wordCount: number;
  maxWordLength: number;
  forcedWordsLeft: number;
}

export interface SessionStats {
  mistakes: number;
  timeTaken: number; // in seconds
  ingredientsMissed: number; // lives lost basically
  rottenWordsTyped: number;
  totalScore: number;
  levelReached: number;
}

export interface LeaderboardEntry {
  id: string;
  uid: string;
  username: string;
  score: number; // AI Calculated or Raw
  title: string; // AI Given title
  stats: SessionStats;
  timestamp: any;
  levelReached: number;
  mode: string;
  accuracy?: number | null; // Specific for Speed Test
  sortValue?: number;
}

export type AppId = 
  | 'taco'
  | 'iq'
  | 'mine'
  | 'wordle'
  | 'angle'
  | 'more-less'
  | 'spelling-bee'
  | 'tic-tac-toe'
  | 'connect-4'
  | 'color-memory'
  | 'particle-physics'
  | 'fruit-merge'
  | 'checkers'
  | 'dots-and-boxes'
  | 'snake'
  | 'brick-breaker'
  | 'game-2048'
  | 'ultimate-tictactoe'
  | 'simon'
  | 'quick-draw'
  | 'finger-sumo'
  | 'pong'
  | 'knife-flip'
  | 'reversi'
  | 'battleship'
  | 'nim'
  | 'tower-stacker'
  | 'tetris'
  | 'chess'
  | 'reaction-time'
  | 'dead-trigger'
  | 'doodle-jump'
  | 'flappy-bird';

export type ActiveApp = 
  | 'hub'
  | 'taco'
  | 'iq-test'
  | 'minesweeper'
  | 'wordle'
  | 'angle'
  | 'spelling-bee'
  | 'tic-tac-toe'
  | 'connect-4'
  | 'color-memory'
  | 'particle-physics'
  | 'fruit-merge'
  | 'checkers'
  | 'dots-and-boxes'
  | 'snake'
  | 'brick-breaker'
  | 'game-2048'
  | 'ultimate-tictactoe'
  | 'simon'
  | 'quick-draw'
  | 'finger-sumo'
  | 'pong'
  | 'knife-flip'
  | 'reversi'
  | 'battleship'
  | 'nim'
  | 'tower-stacker'
  | 'tetris'
  | 'chess'
  | 'reaction-time'
  | 'dead-trigger'
  | 'doodle-jump'
  | 'flappy-bird';

export interface GlobalGameStats {
  taco_typer_plays: number;
  iq_test_plays: number;
  minesweeper_plays: number;
  wordle_plays: number;
  angle_plays: number;
  spelling_bee_plays: number;
  tic_tac_toe_plays: number;
  connect_4_plays: number;
  color_memory_plays: number;
  particle_physics_plays: number;
  gun_game_plays?: number;
  more_less_plays?: number;
  fruit_merge_plays?: number;
  checkers_plays?: number;
  dots_and_boxes_plays?: number;
  snake_plays?: number;
  brick_breaker_plays?: number;
  game_2048_plays?: number;
  ultimate_tictactoe_plays?: number;
  simon_plays?: number;
  quick_draw_plays?: number;
  finger_sumo_plays?: number;
  pong_plays?: number;
  knife_flip_plays?: number;
  reversi_plays?: number;
  battleship_plays?: number;
  nim_plays?: number;
  tower_stacker_plays?: number;
  tetris_plays?: number;
  chess_plays?: number;
  reaction_time_plays?: number;
  dead_trigger_plays?: number;
  doodle_jump_plays?: number;
  flappy_bird_plays?: number;
}
