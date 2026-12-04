import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiRequest, setInMemorySessionToken } from '../lib/api';
import type { UserProfile } from '../shared/types';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  authModalOpen: boolean;
  authModalMode: 'login' | 'register' | 'forgot';
  authModalReason: string | null;
  openAuthModal: (mode?: 'login' | 'register' | 'forgot', reason?: string) => void;
  closeAuthModal: () => void;
  signInWithGoogle: () => Promise<void>;
  loginWithPassword: (email: string, password: string) => Promise<void>;
  registerStudent: (input: {
    fullName: string;
    email: string;
    password: string;
    college?: string;
    targetYear?: number;
  }) => Promise<void>;
  updateProfile: (updates: {
    fullName?: string;
    username?: string;
    college?: string;
    targetYear?: number;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);

  const syncFirebaseUser = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return;
    try {
      const idToken = await current.getIdToken();
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/me', {
        tokenOverride: idToken,
      });
      setUser(res.user);
    } catch (err) {
      console.error('Failed to sync Firebase user:', err);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        setInMemorySessionToken(null);
        await syncFirebaseUser();
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [syncFirebaseUser]);

  const openAuthModal = useCallback(
    (mode: 'login' | 'register' | 'forgot' = 'login', reason?: string) => {
      setAuthModalMode(mode);
      setAuthModalReason(reason ?? null);
      setAuthModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthModalReason(null);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    setInMemorySessionToken(null);
    const idToken = await cred.user.getIdToken();
    const res = await apiRequest<{ user: UserProfile }>('/api/auth/me', {
      tokenOverride: idToken,
    });
    setUser(res.user);
    setAuthModalOpen(false);
  }, []);

  const loginWithPassword = useCallback(async (email: string, password: string) => {
    const res = await apiRequest<{ user: UserProfile; token: string }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
      tokenOverride: null,
    });
    setInMemorySessionToken(res.token);
    setUser(res.user);
    setAuthModalOpen(false);
  }, []);

  const registerStudent = useCallback(
    async (input: {
      fullName: string;
      email: string;
      password: string;
      college?: string;
      targetYear?: number;
    }) => {
      const res = await apiRequest<{ user: UserProfile; token: string }>('/api/auth/register', {
        method: 'POST',
        body: input,
        tokenOverride: null,
      });
      setInMemorySessionToken(res.token);
      setUser(res.user);
      setAuthModalOpen(false);
    },
    []
  );

  const updateProfile = useCallback(
    async (updates: {
      fullName?: string;
      username?: string;
      college?: string;
      targetYear?: number;
    }) => {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/profile', {
        method: 'PATCH',
        body: updates,
      });
      setUser(res.user);
    },
    []
  );

  const logout = useCallback(async () => {
    setInMemorySessionToken(null);
    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/me');
      setUser(res.user);
    } catch {
      // Keep current state if unauthenticated
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authModalOpen,
        authModalMode,
        authModalReason,
        openAuthModal,
        closeAuthModal,
        signInWithGoogle,
        loginWithPassword,
        registerStudent,
        updateProfile,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
