import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  fetchCurrentUser,
  loginAccount,
  registerAccount,
  logoutAccount,
  updateAccountProfile,
} from '../api/client';
import { useTheme } from './ThemeContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const { setTheme } = useTheme();

  const refreshUser = useCallback(async () => {
    try {
      const data = await fetchCurrentUser();
      const loadedUser = data?.user || null;
      setUser(loadedUser);
      if (loadedUser?.theme) {
        setTheme(loadedUser.theme);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [setTheme]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (credentials) => {
    const data = await loginAccount(credentials);
    setUser(data.user);
    if (data.user?.theme) setTheme(data.user.theme);
    return data.user;
  };

  const register = async (payload) => {
    const data = await registerAccount(payload);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await logoutAccount();
    } finally {
      setUser(null);
    }
  };

  const updateProfile = async (payload) => {
    const data = await updateAccountProfile(payload);
    setUser(data.user);
    if (data.user?.theme) setTheme(data.user.theme);
    return data.user;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin',
        login,
        register,
        logout,
        updateProfile,
        refreshUser,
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
