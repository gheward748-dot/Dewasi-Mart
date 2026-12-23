import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyBydgY8w96TWyyZzVhsw96G94LZZPZCZQY',
  authDomain: 'dewasi-mart.firebaseapp.com',
  projectId: 'dewasi-mart',
  storageBucket: 'dewasi-mart.firebasestorage.app',
  messagingSenderId: '866965053908',
  appId: '1:866965053908:web:f9c112f1136f2b64087641',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
export const db = getFirestore(app);