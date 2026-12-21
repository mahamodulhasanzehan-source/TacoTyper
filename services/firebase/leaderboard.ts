import {
  doc,
  collection,
  query,
  where,
  getDocs,
  addDoc,
  deleteDoc,
  serverTimestamp,
  limit,
  onSnapshot,
} from 'firebase/firestore';
import { LeaderboardEntry, SessionStats } from '../../types';
import { db } from './config';
import { User } from './auth';

export const isAscendingMetric = (mode: string): boolean => {
  return (
    mode === 'competitive' ||
    mode.startsWith('minesweeper') ||
    mode.startsWith('ultimate_tictactoe') ||
    mode.startsWith('reversi') ||
    mode.startsWith('checkers') ||
    mode === 'connect_4-time' ||
    mode === 'connect_4' ||
    (mode.startsWith('quick_draw') && mode.endsWith('-time')) ||
    mode === 'reaction_time' ||
    mode === 'reaction-time' ||
    mode.startsWith('reaction_time') ||
    mode.startsWith('reaction-time') ||
    mode === 'tower_stacker-thinnest'
  );
};

export const isGuestPlayer = (uid?: string | null, username?: string | null): boolean => {
  if (!uid && !username) return true;
  if (uid && (uid.startsWith('guest_') || uid.startsWith('guest#') || uid === 'guest')) return true;
  if (username) {
    const lower = username.toLowerCase().trim();
    if (
      lower.startsWith('guest#') ||
      lower.startsWith('guest_') ||
      lower.startsWith('chef guest') ||
      lower === 'guest' ||
      lower === 'guest chef' ||
      lower === 'player'
    ) {
      return true;
    }
  }
  return false;
};

export const getUserTrackingKey = (uid?: string | null, username?: string | null): string => {
  const cleanUid = (uid || '').toLowerCase().trim();
  const cleanUser = (username || '').toLowerCase().trim();
  if (cleanUid && !cleanUid.startsWith('guest_')) return `uid_${cleanUid}`;
  if (cleanUser && !cleanUser.startsWith('guest#') && cleanUser !== 'player' && cleanUser !== 'chef') {
    return `user_${cleanUser}`;
  }
  if (cleanUid) return `uid_${cleanUid}`;
  return `anon_${cleanUser || 'player'}`;
};

export const filterLeaderboardEntries = (
  entries: LeaderboardEntry[],
  isTimeBased: boolean,
  maxListLimit: number = 25
): LeaderboardEntry[] => {
  const sorted = [...entries].sort((a, b) => {
    const valA = a.sortValue ?? (isTimeBased ? Infinity : -Infinity);
    const valB = b.sortValue ?? (isTimeBased ? Infinity : -Infinity);
    return isTimeBased ? valA - valB : valB - valA;
  });

  const userCounts = new Map<string, number>();
  const seenExactKeys = new Set<string>();
  const filtered: LeaderboardEntry[] = [];

  for (const entry of sorted) {
    const isGuest = isGuestPlayer(entry.uid, entry.username);
    const maxAllowed = isGuest ? 1 : 3;
    const userKey = getUserTrackingKey(entry.uid, entry.username);
    const exactScoreKey = `${userKey}_${entry.score}_${entry.levelReached || 0}`;
    if (seenExactKeys.has(exactScoreKey)) continue;

    const count = userCounts.get(userKey) || 0;
    if (count < maxAllowed) {
      filtered.push(entry);
      userCounts.set(userKey, count + 1);
      seenExactKeys.add(exactScoreKey);
      if (filtered.length >= maxListLimit) break;
    }
  }

  return filtered;
};

export const saveLeaderboardScore = async (
  user: User,
  username: string,
  score: number,
  title: string,
  stats: SessionStats,
  mode: string,
  extra?: { accuracy?: number }
) => {
  const resolvedMode = mode === 'speed' || mode === 'typewriter' ? 'speed-test' : mode;
  const isTimeBased = isAscendingMetric(resolvedMode);
  let sortValue = score;

  if (!isTimeBased && (resolvedMode === 'standard' || resolvedMode === 'infinite' || resolvedMode === 'universal')) {
    sortValue = (stats.levelReached || 1) * 1000 + score;
  }

  const safeUid =
    user?.uid || localStorage.getItem('taco_guest_uid') || 'guest_' + Math.random().toString(36).substring(2, 9);
  const safeUsername = username || user?.displayName || localStorage.getItem('taco_guest_name') || 'Player';
  const isGuest = isGuestPlayer(safeUid, safeUsername) || user?.isAnonymous;
  const maxAllowedForUser = isGuest ? 1 : 3;

  try {
    const localLB: LeaderboardEntry[] = JSON.parse(localStorage.getItem(`lb_${resolvedMode}`) || '[]');
    const newEntry: LeaderboardEntry = {
      id: 'local_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      uid: safeUid,
      username: safeUsername,
      score,
      title,
      stats,
      timestamp: Date.now(),
      mode: resolvedMode,
      levelReached: stats.levelReached,
      sortValue,
      accuracy: extra?.accuracy || null,
    };

    localLB.push(newEntry);
    const filtered = filterLeaderboardEntries(localLB, isTimeBased, 25);
    localStorage.setItem(`lb_${resolvedMode}`, JSON.stringify(filtered));
  } catch (err) {
    console.warn('Local leaderboard update warning:', err);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('leaderboard_updated', { detail: { mode: resolvedMode } }));
  }

  if (!db) return;

  try {
    await addDoc(collection(db, 'leaderboard'), {
      uid: safeUid,
      username: safeUsername,
      score,
      title,
      stats,
      timestamp: serverTimestamp(),
      mode: resolvedMode,
      levelReached: stats.levelReached,
      sortValue,
      accuracy: extra?.accuracy || null,
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('leaderboard_updated', { detail: { mode: resolvedMode } }));
    }
  } catch (e) {
    console.warn('Firestore save score warning (playing in guest/local mode):', e);
  }

  try {
    const lbRef = collection(db, 'leaderboard');
    const q = query(lbRef, where('uid', '==', safeUid), where('mode', '==', resolvedMode));
    const snapshot = await getDocs(q);

    if (snapshot.docs.length > maxAllowedForUser) {
      const docs = [...snapshot.docs].sort((a, b) => {
        const valA = a.data().sortValue ?? (isTimeBased ? Infinity : -Infinity);
        const valB = b.data().sortValue ?? (isTimeBased ? Infinity : -Infinity);
        return isTimeBased ? valA - valB : valB - valA;
      });
      for (const docSnap of docs.slice(maxAllowedForUser)) {
        try {
          await deleteDoc(doc(db, 'leaderboard', docSnap.id));
        } catch {}
      }
    }
  } catch {}
};

export const deleteLeaderboardEntry = async (id: string) => {
  if (!db) return false;
  try {
    await deleteDoc(doc(db, 'leaderboard', id));
    return true;
  } catch {
    return false;
  }
};

export const getLocalLeaderboard = (mode: string = 'competitive'): LeaderboardEntry[] => {
  const resolvedMode = mode === 'speed' || mode === 'typewriter' ? 'speed-test' : mode;
  const isTimeBased = isAscendingMetric(resolvedMode);
  try {
    const list: LeaderboardEntry[] = JSON.parse(localStorage.getItem(`lb_${resolvedMode}`) || '[]');
    if (resolvedMode === 'speed-test') {
      const legacy: LeaderboardEntry[] = JSON.parse(localStorage.getItem('lb_typewriter') || '[]');
      return filterLeaderboardEntries([...list, ...legacy], isTimeBased, 25);
    }
    return filterLeaderboardEntries(list, isTimeBased, 25);
  } catch {
    return [];
  }
};

export const subscribeLeaderboard = (
  mode: string = 'competitive',
  onUpdate: (entries: LeaderboardEntry[]) => void
): (() => void) => {
  const resolvedMode = mode === 'speed' || mode === 'typewriter' ? 'speed-test' : mode;
  const isTimeBased = isAscendingMetric(resolvedMode);

  const initialLocal = getLocalLeaderboard(resolvedMode);
  if (initialLocal.length > 0) {
    onUpdate(initialLocal);
  }

  if (!db) return () => {};

  try {
    const lbRef = collection(db, 'leaderboard');
    const q = resolvedMode === 'speed-test'
      ? query(lbRef, where('mode', 'in', ['speed-test', 'typewriter']), limit(100))
      : query(lbRef, where('mode', '==', resolvedMode), limit(100));

    return onSnapshot(
      q,
      (snapshot) => {
        const remoteEntries: LeaderboardEntry[] = [];
        const seenDocIds = new Set<string>();

        snapshot.forEach((d) => {
          const data = d.data() as any;
          const sortVal =
            data.sortValue !== undefined
              ? data.sortValue
              : isTimeBased
              ? data.score ?? Infinity
              : data.score ?? -Infinity;
          remoteEntries.push({ id: d.id, ...data, sortValue: sortVal } as LeaderboardEntry);
          seenDocIds.add(d.id);
        });

        const localCache = getLocalLeaderboard(resolvedMode);
        const preservedLocal: LeaderboardEntry[] = [];

        for (const loc of localCache) {
          if (seenDocIds.has(loc.id)) continue;
          if (loc.id.startsWith('local_')) {
            const locKey = getUserTrackingKey(loc.uid, loc.username);
            const isAlreadyInRemote = remoteEntries.some((rem) => {
              const remKey = getUserTrackingKey(rem.uid, rem.username);
              if (remKey !== locKey || rem.score !== loc.score) return false;
              if (loc.levelReached && rem.levelReached && loc.levelReached !== rem.levelReached) return false;
              const locTime = loc.timestamp || 0;
              const remTime =
                typeof rem.timestamp === 'number'
                  ? rem.timestamp
                  : rem.timestamp?.toMillis
                  ? rem.timestamp.toMillis()
                  : Date.now();
              return Math.abs(locTime - remTime) < 300000;
            });
            if (isAlreadyInRemote) continue;
          }
          preservedLocal.push(loc);
        }

        const filtered = filterLeaderboardEntries([...remoteEntries, ...preservedLocal], isTimeBased, 25);
        try {
          localStorage.setItem(`lb_${resolvedMode}`, JSON.stringify(filtered));
        } catch {}

        onUpdate(filtered);
      },
      (err) => {
        console.warn('Real-time leaderboard listener notice:', err);
        onUpdate(getLocalLeaderboard(resolvedMode));
      }
    );
  } catch (e) {
    console.warn('Failed to subscribe to leaderboard:', e);
    return () => {};
  }
};

export const getLeaderboard = async (mode: string = 'competitive'): Promise<LeaderboardEntry[]> => {
  const resolvedMode = mode === 'speed' || mode === 'typewriter' ? 'speed-test' : mode;
  const isTimeBased = isAscendingMetric(resolvedMode);
  const local = getLocalLeaderboard(resolvedMode);

  if (!db) return local;

  try {
    const lbRef = collection(db, 'leaderboard');
    const q = resolvedMode === 'speed-test'
      ? query(lbRef, where('mode', 'in', ['speed-test', 'typewriter']), limit(100))
      : query(lbRef, where('mode', '==', resolvedMode), limit(100));
    const snapshot = await getDocs(q);

    if (!snapshot || snapshot.empty) return local;

    const candidateEntries: LeaderboardEntry[] = [];
    const seenDocIds = new Set<string>();

    snapshot.forEach((d) => {
      const data = d.data() as any;
      const sortVal =
        data.sortValue !== undefined
          ? data.sortValue
          : isTimeBased
          ? data.score ?? Infinity
          : data.score ?? -Infinity;
      candidateEntries.push({ id: d.id, ...data, sortValue: sortVal } as LeaderboardEntry);
      seenDocIds.add(d.id);
    });

    for (const loc of local) {
      if (seenDocIds.has(loc.id)) continue;
      if (loc.id.startsWith('local_')) {
        const locKey = getUserTrackingKey(loc.uid, loc.username);
        const isAlreadyInRemote = candidateEntries.some(
          (rem) => getUserTrackingKey(rem.uid, rem.username) === locKey && rem.score === loc.score
        );
        if (isAlreadyInRemote) continue;
      }
      candidateEntries.push(loc);
    }

    const filtered = filterLeaderboardEntries(candidateEntries, isTimeBased, 25);
    try {
      localStorage.setItem(`lb_${resolvedMode}`, JSON.stringify(filtered));
    } catch {}
    return filtered;
  } catch (e) {
    console.warn('Notice fetching leaderboard, using local cache:', e);
    return local;
  }
};
