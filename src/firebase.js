// firebase.js - Firebase configuration and initialization
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, initializeFirestore } from "firebase/firestore";
import { getFunctions } from "firebase/functions";

const firebaseConfig = {
  apiKey: "AIzaSyDRY3jdPdofQjyp-LH9kGJkp6ty28IcdOU",
  authDomain: "dm-bcv4.firebaseapp.com",
  projectId: "dm-bcv4",
  storageBucket: "dm-bcv4.firebasestorage.app",
  messagingSenderId: "666851736526",
  appId: "1:666851736526:web:c578822532f63f7a60499f"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Configure Firestore settings to handle network issues
const firestoreSettings = {
  experimentalForceLongPolling: true,  // Force long polling to bypass network restrictions
  useFetchStreams: false               // keeps compatibility with some environments
};

// Initialize Firestore with settings
let db;
try {
  // Try to initialize with settings
  db = initializeFirestore(app, firestoreSettings);
} catch (error) {
  console.warn("[Firestore] Failed to initialize with settings:", error);
  try {
    // Fallback to default initialization
    db = getFirestore(app);
    // Try to apply settings after initialization
    if (db._delegate && typeof db._delegate.settings === "function") {
      db._delegate.settings(firestoreSettings);
    }
  } catch (fallbackError) {
    console.error("[Firestore] Fallback initialization failed:", fallbackError);
    throw fallbackError;
  }
}

// Initialize other Firebase services
export const auth = getAuth(app);
export const functions = getFunctions(app);

export { app, db };
