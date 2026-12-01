import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

export type DataMode = 'local' | 'firebase';

export const FIREBASE_CONFIG = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID ?? '',
} as const;

export function isFirebaseConfigured(): boolean {
  return Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);
}

export function getDataMode(): DataMode {
  if (import.meta.env.MODE === 'test' || import.meta.env.VITEST) {
    return 'local';
  }
  const envMode = import.meta.env.VITE_DATA_MODE;
  if (envMode === 'firebase' && isFirebaseConfigured()) {
    return 'firebase';
  }
  return 'local';
}

export function getFirebaseServices(): {
  app: FirebaseApp;
  db: Firestore;
  auth: Auth;
  storage: FirebaseStorage;
} {
  if (!isFirebaseConfigured()) {
    throw new Error(
      'Konfigurasi Firebase (VITE_FIREBASE_*) belum diisi di environment.'
    );
  }
  const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
  return {
    app,
    db: getFirestore(app),
    auth: getAuth(app),
    storage: getStorage(app),
  };
}
