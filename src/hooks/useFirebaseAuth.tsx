import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  deleteUser,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, testConnection } from '../lib/firebase';

export type AuthErrorCode =
  | 'none'
  | 'popup_closed'
  | 'popup_blocked'
  | 'unauthorized_domain'
  | 'provider_disabled'
  | 'network'
  | 'unavailable';

export type DeleteAccountResult = 'deleted' | 'requires_recent_login' | 'error';

interface FirebaseAuthContextValue {
  authReady: boolean;
  user: User | null;
  authBusy: boolean;
  authError: AuthErrorCode;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  deleteAccountUser: () => Promise<DeleteAccountResult>;
  clearAuthError: () => void;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue>({
  authReady: true,
  user: null,
  authBusy: false,
  authError: 'none',
  signInWithGoogle: async () => null,
  signOutUser: async () => {},
  deleteAccountUser: async () => 'deleted',
  clearAuthError: () => {},
});

function mapAuthError(err: unknown): AuthErrorCode {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'popup_closed';
  }
  if (code === 'auth/popup-blocked') {
    return 'popup_blocked';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'unauthorized_domain';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'provider_disabled';
  }
  if (code === 'auth/network-request-failed') {
    return 'network';
  }
  return 'unavailable';
}

export const FirebaseAuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [authReady, setAuthReady] = useState(!auth);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<AuthErrorCode>('none');

  useEffect(() => {
    void testConnection();
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(
      auth,
      (nextUser) => {
        setUser(nextUser);
        setAuthReady(true);
      },
      () => {
        setUser(null);
        setAuthReady(true);
      }
    );
    return unsub;
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    if (!auth) {
      setAuthError('unavailable');
      return null;
    }
    setAuthBusy(true);
    setAuthError('none');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch (err) {
      const mapped = mapAuthError(err);
      if (mapped !== 'popup_closed') {
        setAuthError(mapped);
      }
      return null;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async (): Promise<void> => {
    if (!auth) return;
    setAuthBusy(true);
    try {
      await signOut(auth);
      setAuthError('none');
    } catch {
      // Never block user on sign-out failure
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const deleteAccountUser = useCallback(async (): Promise<DeleteAccountResult> => {
    const current = auth?.currentUser;
    if (!current) {
      return 'deleted';
    }
    setAuthBusy(true);
    try {
      await deleteUser(current);
      setUser(null);
      setAuthError('none');
      return 'deleted';
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (code === 'auth/requires-recent-login') {
        return 'requires_recent_login';
      }
      return 'error';
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError('none'), []);

  return (
    <FirebaseAuthContext.Provider
      value={{
        authReady,
        user,
        authBusy,
        authError,
        signInWithGoogle,
        signOutUser,
        deleteAccountUser,
        clearAuthError,
      }}
    >
      {children}
    </FirebaseAuthContext.Provider>
  );
};

export function useFirebaseAuth(): FirebaseAuthContextValue {
  return useContext(FirebaseAuthContext);
}
