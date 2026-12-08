import { doc, getDoc, setDoc, updateDoc, arrayUnion, increment } from 'firebase/firestore';
import { GlobalGameStats } from '../../types';
import { db } from './config';
import { User } from './auth';

export const saveGameStats = async (user: User, score: number, mode: string, level: number) => {
  if (!db || !user || !user.uid || user.uid.startsWith('guest_')) return;
  try {
    const userRef = doc(db, 'users', user.uid);
    await updateDoc(userRef, {
      gamesHistory: arrayUnion({
        date: new Date().toISOString(),
        score,
        mode,
        levelReached: level,
      }),
    });
  } catch {}
};

export const saveSpeedTestStats = async (user: User, wpm: number, accuracy: number) => {
  if (!db || !user || !user.uid || user.uid.startsWith('guest_')) return;
  try {
    const userRef = doc(db, 'users', user.uid);
    await updateDoc(userRef, {
      speedTestHistory: arrayUnion({
        date: new Date().toISOString(),
        wpm,
        accuracy,
      }),
    });
  } catch {}
};

export const incrementGamePlays = async (gameKey: string) => {
  const key = `play_count_${gameKey}`;
  const curr = parseInt(localStorage.getItem(key) || '0', 10);
  localStorage.setItem(key, String(curr + 1));

  if (!db) return;
  const statsRef = doc(db, 'system', 'global_stats');
  const field = `${gameKey}_plays`;

  try {
    await updateDoc(statsRef, { [field]: increment(1) });
  } catch (e: any) {
    if (e.code === 'not-found') {
      await setDoc(statsRef, { [field]: 1 }, { merge: true });
    }
  }
};

export const getGlobalGameStats = async (): Promise<GlobalGameStats> => {
  const fallback: GlobalGameStats = {
    taco_typer_plays: parseInt(localStorage.getItem('play_count_taco_typer') || '0', 10),
    iq_test_plays: parseInt(localStorage.getItem('play_count_iq_test') || '0', 10),
    minesweeper_plays: parseInt(localStorage.getItem('play_count_minesweeper') || '0', 10),
    wordle_plays: parseInt(localStorage.getItem('play_count_wordle') || '0', 10),
    angle_plays: parseInt(localStorage.getItem('play_count_angle') || '0', 10),
    spelling_bee_plays: parseInt(localStorage.getItem('play_count_spelling_bee') || '0', 10),
    tic_tac_toe_plays: parseInt(localStorage.getItem('play_count_tic_tac_toe') || '0', 10),
    connect_4_plays: parseInt(localStorage.getItem('play_count_connect_4') || '0', 10),
    gun_game_plays: parseInt(localStorage.getItem('play_count_gun_game') || '0', 10),
    color_memory_plays: parseInt(localStorage.getItem('play_count_color_memory') || '0', 10),
    particle_physics_plays: parseInt(localStorage.getItem('play_count_particle_physics') || '0', 10),
    fruit_merge_plays: parseInt(localStorage.getItem('play_count_fruit_merge') || '0', 10),
    checkers_plays: parseInt(localStorage.getItem('play_count_checkers') || '0', 10),
    dots_and_boxes_plays: parseInt(localStorage.getItem('play_count_dots_and_boxes') || '0', 10),
    snake_plays: parseInt(localStorage.getItem('play_count_snake') || '0', 10),
    brick_breaker_plays: parseInt(localStorage.getItem('play_count_brick_breaker') || '0', 10),
    game_2048_plays: parseInt(localStorage.getItem('play_count_game_2048') || '0', 10),
    ultimate_tictactoe_plays: parseInt(localStorage.getItem('play_count_ultimate_tictactoe') || '0', 10),
    simon_plays: parseInt(localStorage.getItem('play_count_simon') || '0', 10),
    quick_draw_plays: parseInt(localStorage.getItem('play_count_quick_draw') || '0', 10),
    finger_sumo_plays: parseInt(localStorage.getItem('play_count_finger_sumo') || '0', 10),
    pong_plays: parseInt(localStorage.getItem('play_count_pong') || '0', 10),
    knife_flip_plays: parseInt(localStorage.getItem('play_count_knife_flip') || '0', 10),
    reversi_plays: parseInt(localStorage.getItem('play_count_reversi') || '0', 10),
    battleship_plays: parseInt(localStorage.getItem('play_count_battleship') || '0', 10),
    nim_plays: parseInt(localStorage.getItem('play_count_nim') || '0', 10),
    tower_stacker_plays: parseInt(localStorage.getItem('play_count_tower_stacker') || '0', 10),
    tetris_plays: parseInt(localStorage.getItem('play_count_tetris') || '0', 10),
    reaction_time_plays: parseInt(localStorage.getItem('play_count_reaction_time') || '0', 10),
    dead_trigger_plays: parseInt(localStorage.getItem('play_count_dead_trigger') || '0', 10),
    doodle_jump_plays: parseInt(localStorage.getItem('play_count_doodle_jump') || '0', 10),
    flappy_bird_plays: parseInt(localStorage.getItem('play_count_flappy_bird') || '0', 10),
  };

  if (!db) return fallback;
  try {
    const statsRef = doc(db, 'system', 'global_stats');
    const snap = await getDoc(statsRef);
    if (snap.exists()) {
      return snap.data() as GlobalGameStats;
    }
    return fallback;
  } catch {
    return fallback;
  }
};

export const resetGlobalGameStats = async () => {
  const keys = [
    'taco_typer', 'iq_test', 'minesweeper', 'wordle', 'angle', 'spelling_bee',
    'tic_tac_toe', 'connect_4', 'gun_game', 'color_memory', 'particle_physics', 'more_less',
  ];
  keys.forEach((k) => localStorage.setItem(`play_count_${k}`, '0'));

  if (!db) return true;
  const statsRef = doc(db, 'system', 'global_stats');
  try {
    await setDoc(statsRef, {
      taco_typer_plays: 0,
      iq_test_plays: 0,
      minesweeper_plays: 0,
      wordle_plays: 0,
      angle_plays: 0,
      spelling_bee_plays: 0,
      tic_tac_toe_plays: 0,
      connect_4_plays: 0,
      gun_game_plays: 0,
      color_memory_plays: 0,
      particle_physics_plays: 0,
      more_less_plays: 0,
    });
    return true;
  } catch {
    return false;
  }
};
