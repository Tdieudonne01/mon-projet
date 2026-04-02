import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where, onSnapshot, serverTimestamp, Timestamp, getDocFromServer } from 'firebase/firestore';

// Import the Firebase configuration
import firebaseConfigData from '../firebase-applet-config.json';

// We embed the configuration directly to ensure portability when exported to HTML
const firebaseConfig = {
  apiKey: firebaseConfigData.apiKey || "AIzaSyAndLRlafulGJrAhEC-DYmzXZFsxv4z9gg",
  authDomain: firebaseConfigData.authDomain || "gen-lang-client-0395926157.firebaseapp.com",
  projectId: firebaseConfigData.projectId || "gen-lang-client-0395926157",
  storageBucket: firebaseConfigData.storageBucket || "gen-lang-client-0395926157.firebasestorage.app",
  messagingSenderId: firebaseConfigData.messagingSenderId || "670357372552",
  appId: firebaseConfigData.appId || "1:670357372552:web:b625341dd1144d62f5293d",
  firestoreDatabaseId: firebaseConfigData.firestoreDatabaseId || "ai-studio-ca2833c5-2c51-4fe7-a319-3d8e9390bc16"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

export { signInWithPopup, signOut, onAuthStateChanged, collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where, onSnapshot, serverTimestamp, Timestamp };
export type { User };

// Test connection
async function testConnection() {
  console.log(`Firebase initializing with Project: ${firebaseConfig.projectId}, Database: ${firebaseConfig.firestoreDatabaseId || '(default)'}`);
  try {
    // Try to get a document from a test collection
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log("Firebase connection test: Success (or document not found, but reached server)");
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes('the client is offline') || error.message.includes('unavailable')) {
        console.error("CRITICAL: Could not reach Firestore backend. Please check your Firebase configuration and ensure the database is provisioned.");
      } else if (error.message.includes('permission-denied') || error.message.toLowerCase().includes('missing or insufficient permissions')) {
        console.log("Firebase connection test: Reached server, but permission denied (expected if rules are restrictive)");
      } else {
        console.error("Firebase connection test: Unexpected error", error.message);
      }
    }
  }
}
testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
