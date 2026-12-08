import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged as firebaseOnAuthStateChanged,
} from 'firebase/auth';
import type { User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from './config';

export type User = FirebaseUser;

export const onAuthStateChanged = (
  _authObj: any,
  nextOrObserver: (user: User | null) => void,
  _error?: (error: any) => void
) => {
  if (!auth) {
    const savedGuest = localStorage.getItem('taco_guest_user');
    if (savedGuest) {
      try {
        nextOrObserver(JSON.parse(savedGuest));
        return () => {};
      } catch {
        localStorage.removeItem('taco_guest_user');
      }
    }
    nextOrObserver(null);
    return () => {};
  }
  return firebaseOnAuthStateChanged(auth, nextOrObserver, _error);
};

export const signInAsGuest = async (guestName: string = 'Chef Guest'): Promise<User> => {
  const guestUser: any = {
    uid: 'guest_' + Math.random().toString(36).substring(2, 9),
    displayName: guestName,
    email: null,
    photoURL: null,
    isAnonymous: true,
  };
  localStorage.setItem('taco_guest_user', JSON.stringify(guestUser));
  return guestUser as User;
};

export const signInWithGoogle = async () => {
  if (!auth || !isFirebaseConfigured) {
    throw new Error('Firebase Auth is not configured. Please set your Firebase API keys in environment settings, or play as Guest.');
  }
  const provider = new GoogleAuthProvider();
  try {
    const originalOpen = window.open;
    let result;
    try {
      window.open = function (url?: string | URL, target?: string) {
        return originalOpen.call(window, url, target || '_blank');
      };
      result = await signInWithPopup(auth, provider);
    } finally {
      window.open = originalOpen;
    }

    const user = result.user;

    if (db) {
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);
      const timestamp = serverTimestamp();

      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          displayName: user.displayName || '',
          username: '',
          usernameLower: '',
          email: user.email,
          photoURL: user.photoURL,
          friends: [],
          createdAt: timestamp,
          lastLogin: timestamp,
        });
      } else {
        await updateDoc(userRef, {
          uid: user.uid,
          displayName: user.displayName || '',
          email: user.email,
          photoURL: user.photoURL,
          lastLogin: timestamp,
        });
      }
    }
    return user;
  } catch (error) {
    console.error('Error signing in with Google', error);
    throw error;
  }
};

export const logout = async () => {
  localStorage.removeItem('taco_guest_user');
  if (auth) {
    try {
      await signOut(auth);
    } catch (e) {
      console.error('Error signing out:', e);
    }
  }
  window.location.reload();
};
