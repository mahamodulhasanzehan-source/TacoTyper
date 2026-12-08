import {
  doc,
  getDoc,
  updateDoc,
  collection,
  query,
  where,
  getDocs,
  addDoc,
  deleteDoc,
  arrayUnion,
  serverTimestamp,
  orderBy,
  limit,
} from 'firebase/firestore';
import { db } from './config';
import { getUserProfile, UserProfile } from './profiles';

export interface FriendRequest {
  id?: string;
  from: string;
  fromName: string;
  to: string;
  status: 'pending' | 'accepted' | 'rejected';
  timestamp: any;
}

export const fetchActiveUsers = async (
  currentUid: string
): Promise<{ uid: string; username: string; isFriend: boolean; hasPending: boolean; photoURL?: string }[]> => {
  if (!db) return [];
  try {
    const currentUserRef = doc(db, 'users', currentUid);
    const currentUserSnap = await getDoc(currentUserRef);
    const currentUserData = currentUserSnap.exists() ? (currentUserSnap.data() as UserProfile) : null;
    const myFriends = currentUserData?.friends || [];

    const usersRef = collection(db, 'users');
    const q = query(usersRef, orderBy('lastLogin', 'desc'), limit(100));
    const querySnapshot = await getDocs(q);
    const results: any[] = [];

    querySnapshot.forEach((d) => {
      const uid = d.id;
      if (uid === currentUid) return;

      const data = d.data();
      const display = data.username || data.displayName || 'Unknown Chef';
      if (display) {
        results.push({
          uid,
          username: display,
          photoURL: data.photoURL,
          isFriend: myFriends.includes(uid),
          hasPending: false,
        });
      }
    });

    return results;
  } catch {
    return [];
  }
};

export const searchUsers = async (
  searchTerm: string,
  currentUid: string
): Promise<{ uid: string; username: string; isFriend: boolean; hasPending: boolean }[]> => {
  if (!searchTerm || searchTerm.trim().length === 0 || !db) return [];

  const lowerTerm = searchTerm.toLowerCase().trim();
  const results: any[] = [];

  try {
    const currentUserRef = doc(db, 'users', currentUid);
    const currentUserSnap = await getDoc(currentUserRef);
    const currentUserData = currentUserSnap.data() as UserProfile;
    const myFriends = currentUserData?.friends || [];

    const usersRef = collection(db, 'users');
    const q = query(
      usersRef,
      where('usernameLower', '>=', lowerTerm),
      where('usernameLower', '<=', lowerTerm + '\uf8ff'),
      limit(10)
    );

    const querySnapshot = await getDocs(q);
    for (const d of querySnapshot.docs) {
      const uid = d.id;
      if (uid === currentUid) continue;
      const data = d.data();
      if (!data.username) continue;

      results.push({
        uid,
        username: data.username,
        isFriend: myFriends.includes(uid),
        hasPending: false,
      });
    }
  } catch (e) {
    console.error('Error searching users', e);
  }

  return results;
};

export const sendFriendRequest = async (fromUid: string, toUid: string) => {
  if (!db) return false;
  try {
    const senderProfile = await getUserProfile(fromUid);
    if (!senderProfile) return false;

    const requestsRef = collection(db, 'requests');
    const q = query(
      requestsRef,
      where('from', '==', fromUid),
      where('to', '==', toUid),
      where('status', '==', 'pending')
    );
    const existing = await getDocs(q);
    if (!existing.empty) return false;

    await addDoc(requestsRef, {
      from: fromUid,
      fromName: senderProfile.username || senderProfile.displayName || 'Unknown',
      to: toUid,
      status: 'pending',
      timestamp: serverTimestamp(),
    });
    return true;
  } catch (e) {
    console.error('Error sending request', e);
    return false;
  }
};

export const getFriendRequests = async (uid: string): Promise<FriendRequest[]> => {
  if (!db) return [];
  try {
    const requestsRef = collection(db, 'requests');
    const q = query(requestsRef, where('to', '==', uid), where('status', '==', 'pending'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    })) as FriendRequest[];
  } catch {
    return [];
  }
};

export const acceptFriendRequest = async (currentUid: string, fromUid: string) => {
  if (!db) return false;
  try {
    const meRef = doc(db, 'users', currentUid);
    const themRef = doc(db, 'users', fromUid);

    await updateDoc(meRef, { friends: arrayUnion(fromUid) });
    await updateDoc(themRef, { friends: arrayUnion(currentUid) });

    const requestsRef = collection(db, 'requests');
    const q = query(
      requestsRef,
      where('from', '==', fromUid),
      where('to', '==', currentUid),
      where('status', '==', 'pending')
    );
    const snapshot = await getDocs(q);

    for (const docSnap of snapshot.docs) {
      await deleteDoc(doc(db, 'requests', docSnap.id));
    }

    return true;
  } catch (e) {
    console.error('Error accepting friend', e);
    return false;
  }
};
