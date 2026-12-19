'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import api from '../lib/api';
import { User } from '../types/user';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: () => void;
  logout: (redirectTo?: string) => void;
  /** Loads the current user. Resolves to true when a valid session was found. */
  checkAuth: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  login: () => {},
  logout: () => {},
  checkAuth: async () => false,
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const checkAuth = useCallback(async () => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      setLoading(false);
      return false;
    }

    try {
      const response = await api.get('/users/me');
      setUser(response.data);
      return true;
    } catch (error) {
      console.error('Failed to fetch user profile', error);
      localStorage.removeItem('accessToken');
      setUser(null);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const login = useCallback(() => {
    router.push('/login');
  }, [router]);

  const logout = useCallback((redirectTo: string = '/login') => {
    localStorage.removeItem('accessToken');
    setUser(null);
    router.push(redirectTo);
  }, [router]);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, checkAuth }}>
      {children}
    </AuthContext.Provider>
  );
};
