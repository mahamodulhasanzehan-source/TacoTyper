import React, { lazy } from 'react';
import { AppId } from '../../types';
import type { User } from '../../services/firebase';

export interface MinigameRouteProps {
  user: User;
  onBackToHub: () => void;
  username: string | null;
  onUpdateUsername: (name: string) => void;
  onLogout: () => void;
}

const MINIGAME_COMPONENTS: Partial<Record<AppId, React.LazyExoticComponent<React.ComponentType<any>>>> = {
  iq: lazy(() => import('../games/IQGame')),
  mine: lazy(() => import('../games/MinesweeperGame')),
  wordle: lazy(() => import('../games/WordleGame')),
  angle: lazy(() => import('../games/AngleGame')),
  'more-less': lazy(() => import('../games/MoreLessGame')),
  'spelling-bee': lazy(() => import('../games/SpellingBeeGame')),
  'tic-tac-toe': lazy(() => import('../games/TicTacToeGame')),
  'connect-4': lazy(() => import('../games/Connect4Game')),
  'color-memory': lazy(() => import('../games/ColorMemoryComponent')),
  'particle-physics': lazy(() => import('../games/ParticlePhysicsComponent')),
  'fruit-merge': lazy(() => import('../games/FruitMergeGame')),
  checkers: lazy(() => import('../games/CheckersGame')),
  'dots-and-boxes': lazy(() => import('../games/DotsAndBoxesGame')),
  snake: lazy(() => import('../games/SnakeGame')),
  'brick-breaker': lazy(() => import('../games/BrickBreakerGame')),
  'game-2048': lazy(() => import('../games/Game2048')),
  'ultimate-tictactoe': lazy(() => import('../games/UltimateTicTacToeGame')),
  simon: lazy(() => import('../games/SimonGame')),
  'quick-draw': lazy(() => import('../games/quickdraw/QuickDrawGame')),
  'finger-sumo': lazy(() => import('../games/FingerSumoGame')),
  pong: lazy(() => import('../games/PongGame')),
  'knife-flip': lazy(() => import('../games/KnifeFlipGame')),
  reversi: lazy(() => import('../games/reversi/ReversiGame')),
  battleship: lazy(() => import('../games/battleship/BattleshipGame')),
  nim: lazy(() => import('../games/NimGame')),
  'tower-stacker': lazy(() => import('../games/TowerStackerGame')),
  tetris: lazy(() => import('../games/tetris/TetrisGame')),
  chess: lazy(() => import('../games/chess/ChessGame')),
  'reaction-time': lazy(() => import('../games/reactiontime/ReactionTimeGame')),
  'dead-trigger': lazy(() => import('../games/dead-trigger/DeadTriggerGame')),
  'doodle-jump': lazy(() => import('../games/doodlejump/DoodleJumpGame')),
  'flappy-bird': lazy(() => import('../games/flappybird/FlappyBirdGame')),
};

export function getMinigameComponent(appId: AppId) {
  return MINIGAME_COMPONENTS[appId] || null;
}
