import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './config';

export interface UserProfile {
  username: string;
  usernameLower: string;
  email?: string;
  photoURL?: string;
  friends: string[];
  gamesHistory?: any[];
  speedTestHistory?: any[];
  maxWPM?: number;
  displayName?: string;
  uid?: string;
  lastChatPartner?: string;
}

const getLocalUserProfile = (uid: string): UserProfile | null => {
  const local = localStorage.getItem(`profile_${uid}`);
  if (local) {
    try {
      return JSON.parse(local);
    } catch {
      return null;
    }
  }
  return null;
};

export const getUserProfile = async (uid: string): Promise<UserProfile | null> => {
  if (!db || uid.startsWith('guest_')) {
    return getLocalUserProfile(uid);
  }
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    return getLocalUserProfile(uid);
  } catch {
    return getLocalUserProfile(uid);
  }
};

export const saveUsername = async (uid: string, username: string) => {
  const existing = localStorage.getItem(`profile_${uid}`);
  let parsed: any = {};
  if (existing) {
    try {
      parsed = JSON.parse(existing);
    } catch {}
  }
  parsed.username = username;
  parsed.usernameLower = username.toLowerCase();
  localStorage.setItem(`profile_${uid}`, JSON.stringify(parsed));

  if (uid.startsWith('guest_')) {
    try {
      const guestStr = localStorage.getItem('taco_guest_user');
      if (guestStr) {
        const guestObj = JSON.parse(guestStr);
        guestObj.displayName = username;
        localStorage.setItem('taco_guest_user', JSON.stringify(guestObj));
      }
    } catch {}
    return;
  }

  if (!db) return;
  try {
    const userRef = doc(db, 'users', uid);
    await setDoc(
      userRef,
      {
        username,
        usernameLower: username.toLowerCase(),
      },
      { merge: true }
    );
  } catch (e: any) {
    console.warn('Could not save username to Firestore (saved locally):', e?.message || e);
  }
};
