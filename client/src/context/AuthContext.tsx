import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../lib/api';
import { disconnectSocket } from '../lib/socket';
import type { Room, User } from '../types';

interface AuthContextValue {
  user: User | null;
  room: Room | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    password: string;
    displayName: string;
    locationLabel?: string;
    timezone?: string;
    recoveryPin?: string;
  }) => Promise<{ backupRecoveryPin?: string }>;
  logout: () => void;
  refreshMe: () => Promise<void>;
  setRoom: React.Dispatch<React.SetStateAction<Room | null>>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setRoom(null);
      setLoading(false);
      return;
    }

    try {
      const data = await apiRequest<{ user: User; room: Room | null }>('/api/auth/me');
      setUser(data.user);
      setRoom(data.room);
    } catch {
      setStoredToken(null);
      setUser(null);
      setRoom(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const login = useCallback(
    async (email: string, password: string) => {
      const data = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setStoredToken(data.token);
      setUser(data.user);
      await refreshMe();
    },
    [refreshMe],
  );

  const register = useCallback(
    async (payload: {
      email: string;
      password: string;
      displayName: string;
      locationLabel?: string;
      timezone?: string;
      recoveryPin?: string;
    }) => {
      const data = await apiRequest<{ token: string; user: User; backupRecoveryPin?: string }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
      setStoredToken(data.token);
      setUser(data.user);
      await refreshMe();
      return { backupRecoveryPin: data.backupRecoveryPin };
    },
    [refreshMe],
  );

  const logout = useCallback(() => {
    disconnectSocket();
    setStoredToken(null);
    setUser(null);
    setRoom(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        room,
        loading,
        login,
        register,
        logout,
        refreshMe,
        setRoom,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
