import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  authUnauthorizedEvent,
  clearStoredAuthToken,
  getCurrentUser,
  getStoredAuthToken,
  login as loginRequest,
  setStoredAuthToken,
} from "../services/api";
import type { LoginCredentials, User } from "../types/user";

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: LoginCredentials) => Promise<User>;
  logout: () => void;
  updateAuthenticatedUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const restoreSession = async () => {
      const token = getStoredAuthToken();
      if (!token) {
        setIsLoading(false);
        return;
      }

      try {
        const authenticated = await getCurrentUser();
        if (mounted) setUser(authenticated);
      } catch {
        clearStoredAuthToken();
        if (mounted) setUser(null);
      } finally {
        if (mounted) setIsLoading(false);
      }
    };

    const handleUnauthorized = () => {
      clearStoredAuthToken();
      if (mounted) setUser(null);
    };

    restoreSession();
    window.addEventListener(authUnauthorizedEvent, handleUnauthorized);

    return () => {
      mounted = false;
      window.removeEventListener(authUnauthorizedEvent, handleUnauthorized);
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login: async (credentials) => {
        const session = await loginRequest(credentials);
        setStoredAuthToken(session.accessToken, credentials.recordar);
        setUser(session.user);
        return session.user;
      },
      logout: () => {
        setUser(null);
        clearStoredAuthToken();
      },
      updateAuthenticatedUser: (updatedUser) => setUser(updatedUser),
    }),
    [isLoading, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth debe usarse dentro de AuthProvider");
  }
  return context;
}