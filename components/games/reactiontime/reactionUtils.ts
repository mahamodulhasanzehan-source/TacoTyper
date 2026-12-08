export const TOTAL_REACTION_TESTS = 5;
export const BEST_AVG_STORAGE_KEY = 'reaction_time_avg_best';

export interface ReactionRating {
  title: string;
  color: string;
}

export function getReactionRating(ms: number): ReactionRating {
  if (ms < 185) return { title: '⚡ INHUMAN REFLEXES!', color: 'text-yellow-300' };
  if (ms < 225) return { title: '🔥 LIGHTNING FAST!', color: 'text-emerald-400' };
  if (ms < 275) return { title: '⚡ EXCELLENT SPEED!', color: 'text-cyan-400' };
  if (ms < 330) return { title: '👍 AVERAGE RESPONSE', color: 'text-sky-300' };
  return { title: '🐢 A BIT SLOW - TRY AGAIN!', color: 'text-rose-400' };
}

export function calculateAverageMs(times: number[]): number | null {
  if (times.length === 0) return null;
  const total = times.reduce((sum, val) => sum + val, 0);
  return Math.round(total / times.length);
}
