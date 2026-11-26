"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { apiRequest, setAccessToken } from "@/shared/api";
import type { AuthResponse, UserProfile } from "@/shared/contracts";

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, fullName: string) => Promise<void>;
  loginDemo: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    apiRequest<AuthResponse>("/auth/refresh", { method: "POST" })
      .then((res) => {
        if (!active) return;
        setAccessToken(res.tokens.access_token);
        setUser(res.user);
      })
      .catch(() => {
        if (!active) return;
        setAccessToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const applyAuth = useCallback((res: AuthResponse) => {
    setAccessToken(res.tokens.access_token);
    setUser(res.user);
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<void> => {
      const res = await apiRequest<AuthResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      applyAuth(res);
    },
    [applyAuth],
  );

  const signup = useCallback(
    async (
      email: string,
      password: string,
      fullName: string,
    ): Promise<void> => {
      const res = await apiRequest<AuthResponse>("/auth/signup", {
        method: "POST",
        body: JSON.stringify({ email, password, full_name: fullName }),
      });
      applyAuth(res);
    },
    [applyAuth],
  );

  const loginDemo = useCallback(async (): Promise<void> => {
    const res = await apiRequest<AuthResponse>("/auth/demo", { method: "POST" });
    applyAuth(res);
  }, [applyAuth]);

  const logout = useCallback(async (): Promise<void> => {
    await apiRequest<{ message: string }>("/auth/logout", {
      method: "POST",
    }).catch(() => undefined);
    setAccessToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, isLoading, login, signup, loginDemo, logout }),
    [user, isLoading, login, signup, loginDemo, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
