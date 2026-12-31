import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyA71Ue8YDOBB3Gh-WH7SA3iA2yBXTXUYnQ",
  authDomain: "newspaper-studio.firebaseapp.com",
  projectId: "newspaper-studio",
  storageBucket: "newspaper-studio.firebasestorage.app",
  messagingSenderId: "1066274193764",
  appId: "1:1066274193764:web:a1ffb929c693d93c22ba71",
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(app);
export const firestoreDb = getFirestore(app);
