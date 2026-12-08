import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const cleanEnv = (val: string | undefined | null) => {
  if (!val) return '';
  return val.replace(/^['"]|['"]$/g, '').trim();
};

const getEnv = (key: string): string => {
  let val = '';
  if (typeof import.meta !== 'undefined' && (import.meta as any).env) {
    const env = (import.meta as any).env;
    val = env[`VITE_${key}`] || env[`FIREBASE_${key}`] || env[key] || '';
  }
  if (!val && typeof process !== 'undefined' && process.env) {
    val = process.env[`VITE_${key}`] || process.env[`FIREBASE_${key}`] || process.env[key] || '';
  }
  return cleanEnv(val);
};

const apiKey = getEnv('FIREBASE_API_KEY') || 'AIzaSyBllwH83gpDoLAeo_XnnMDu4mmWVzBJOkA';
const authDomain = getEnv('FIREBASE_AUTH_DOMAIN') || 'tacotyper.firebaseapp.com';
const projectId = getEnv('FIREBASE_PROJECT_ID') || 'tacotyper';
const storageBucket = getEnv('FIREBASE_STORAGE_BUCKET') || 'tacotyper.firebasestorage.app';
const messagingSenderId = getEnv('FIREBASE_MESSAGING_SENDER_ID') || '781290974991';
const appId = getEnv('FIREBASE_APP_ID') || '1:781290974991:web:eb9fd32f2a8e1a14a5187a';

export const isFirebaseConfigured = Boolean(apiKey && apiKey.length > 5 && projectId);

let app: any = null;
let authExport: any = null;
let dbExport: any = null;
let storageExport: any = null;

if (isFirebaseConfigured) {
  try {
    const firebaseConfig = { apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId };
    app = initializeApp(firebaseConfig);
    authExport = getAuth(app);
    dbExport = getFirestore(app);
    storageExport = getStorage(app);
  } catch (e) {
    console.warn('Firebase initialization failed:', e);
    app = null;
    authExport = null;
    dbExport = null;
    storageExport = null;
  }
}

export const isFirebaseReady = () => Boolean(authExport && dbExport);
export const auth = authExport;
export const db = dbExport;
export const storage = storageExport;
