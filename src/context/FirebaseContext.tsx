import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  auth,
  firebaseConfig,
  firebaseSignOutUser,
  signInWithGoogle,
  testConnection,
} from '../firebase';

interface FirebaseContextValue {
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  connected: boolean | null;
  projectId: string;
  databaseId: string;
  signInGoogle: () => Promise<FirebaseUser>;
  signOutGoogle: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [connected, setConnected] = useState<boolean | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    void testConnection().then((ok) => setConnected(ok));
    return unsub;
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        authReady,
        firebaseUser,
        connected,
        projectId: firebaseConfig.projectId,
        databaseId: firebaseConfig.firestoreDatabaseId,
        signInGoogle: signInWithGoogle,
        signOutGoogle: firebaseSignOutUser,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) throw new Error('useFirebase must be used inside FirebaseProvider');
  return ctx;
}
