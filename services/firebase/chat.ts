import {
  doc,
  updateDoc,
  collection,
  query,
  where,
  addDoc,
  deleteDoc,
  serverTimestamp,
  limit,
  onSnapshot,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { db, storage } from './config';

export interface ChatMessage {
  id: string;
  senderId: string;
  receiverId?: string;
  channelId?: string;
  text: string;
  audioURL?: string;
  timestamp: any;
  read: boolean;
  senderName?: string;
}

const getChatId = (uid1: string, uid2: string) => (uid1 < uid2 ? `${uid1}_${uid2}` : `${uid2}_${uid1}`);

export const saveLastChatPartner = async (currentUid: string, partnerUid: string) => {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'users', currentUid), { lastChatPartner: partnerUid });
  } catch (e) {
    console.error('Error saving last chat partner', e);
  }
};

export const uploadVoiceMessage = async (blob: Blob, chatId: string): Promise<string | null> => {
  try {
    if (!storage) return null;
    const filename = `voice/${chatId}/${Date.now()}.webm`;
    const storageRef = ref(storage, filename);
    const snapshot = await uploadBytes(storageRef, blob);
    return await getDownloadURL(snapshot.ref);
  } catch (e) {
    console.error('Error uploading voice message', e);
    return null;
  }
};

export const sendMessage = async (
  senderId: string,
  receiverId: string,
  content: string,
  type: 'text' | 'audio' = 'text',
  audioURL?: string
) => {
  if (!content.trim() && type === 'text') return;
  if (!db) return;
  const chatId = getChatId(senderId, receiverId);

  try {
    await addDoc(collection(db, 'messages'), {
      chatId,
      senderId,
      receiverId,
      text: type === 'text' ? content.trim() : '🎤 Voice Message',
      audioURL: type === 'audio' ? audioURL : null,
      timestamp: serverTimestamp(),
      read: false,
    });
  } catch (e) {
    console.error('Error sending message:', e);
  }
};

export const sendChannelMessage = async (
  senderId: string,
  channelId: string,
  content: string,
  senderName: string
) => {
  if (!content.trim() || !db) return;
  try {
    await addDoc(collection(db, 'messages'), {
      chatId: channelId,
      senderId,
      senderName,
      text: content.trim(),
      timestamp: serverTimestamp(),
      read: true,
    });
  } catch (e) {
    console.error('Error sending channel message:', e);
  }
};

export const deleteMessage = async (messageId: string, audioURL?: string) => {
  if (!db) return;
  try {
    if (audioURL && storage) {
      const fileRef = ref(storage, audioURL);
      await deleteObject(fileRef).catch((err) => {
        if (err.code !== 'storage/object-not-found') console.error('Error deleting audio file:', err);
      });
    }
    await deleteDoc(doc(db, 'messages', messageId));
  } catch (e) {
    console.error('Error deleting message:', e);
  }
};

export const subscribeToChat = (
  currentUid: string,
  partnerUid: string,
  callback: (messages: ChatMessage[]) => void
) => {
  const chatId = getChatId(currentUid, partnerUid);
  return subscribeToChannel(chatId, callback, currentUid);
};

export const subscribeToChannel = (
  channelId: string,
  callback: (messages: ChatMessage[]) => void,
  currentUid?: string
) => {
  if (!db) return () => {};
  const q = query(collection(db, 'messages'), where('chatId', '==', channelId));

  return onSnapshot(
    q,
    (snapshot) => {
      const msgs: ChatMessage[] = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as ChatMessage));
      msgs.sort((a, b) => {
        const getT = (t: any) =>
          t ? (t.toMillis ? t.toMillis() : t.seconds ? t.seconds * 1000 : Date.now()) : Date.now();
        return getT(a.timestamp) - getT(b.timestamp);
      });

      if (currentUid) {
        snapshot.docs.forEach((d) => {
          const data = d.data();
          if (data.receiverId === currentUid && !data.read) {
            updateDoc(d.ref, { read: true });
          }
        });
      }

      callback(msgs.length > 50 ? msgs.slice(msgs.length - 50) : msgs);
    },
    (error) => {
      console.warn("Could not subscribe to chat stream (check Firestore rules for 'messages'):", error?.message || error);
    }
  );
};

export const subscribeToGlobalUnread = (
  currentUid: string,
  currentPartnerId: string | null,
  callback: (hasUnread: boolean) => void
) => {
  if (!db) return () => {};
  const q = query(collection(db, 'messages'), where('receiverId', '==', currentUid), limit(50));

  return onSnapshot(
    q,
    (snapshot) => {
      const hasUnread = snapshot.docs.some((d) => {
        const data = d.data();
        return data.read === false && data.senderId !== currentPartnerId;
      });
      callback(hasUnread);
    },
    () => callback(false)
  );
};
