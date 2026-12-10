import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getMessaging, isSupported } from 'firebase/messaging';

export const firebaseConfig = {
  apiKey: 'AIzaSyBwyVbHpLP8QET_wIsZQzjxxETFuGH-_I0',
  authDomain: 'catatanku-id.firebaseapp.com',
  projectId: 'catatanku-id',
  storageBucket: 'catatanku-id.firebasestorage.app',
  messagingSenderId: '871561476142',
  appId: '1:871561476142:web:9ebc4de972a3d6f758c7bf',
  measurementId: 'G-KFJYK5XTRV',
};

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);

// Instance Firebase terpisah khusus Admin Portal agar sesi login Admin
// tidak pernah bentrok/ketimpa oleh sesi login user biasa di browser yang sama!
export const adminFirebaseApp = initializeApp(firebaseConfig, 'catatanku-admin');
export const adminAuth = getAuth(adminFirebaseApp);
export const adminDb = getFirestore(adminFirebaseApp);

export async function getFirebaseMessaging() {
  if (await isSupported()) {
    return getMessaging(firebaseApp);
  }
  return null;
}
