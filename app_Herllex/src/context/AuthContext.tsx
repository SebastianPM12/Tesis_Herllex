import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { login as loginRequest } from "../services/api";
import type { LoginCredentials, User } from "../types/user";

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  login: (credentials: LoginCredentials) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const storageKey = "herlles-support-user";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const stored = window.localStorage.getItem(storageKey);
    if (stored) {
      setUser(JSON.parse(stored) as User);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      login: async (credentials) => {
        const authenticated = await loginRequest(credentials);
        setUser(authenticated);
        if (credentials.recordar) {
          window.localStorage.setItem(storageKey, JSON.stringify(authenticated));
        } else {
          window.localStorage.removeItem(storageKey);
        }
        return authenticated;
      },
      logout: () => {
        setUser(null);
        window.localStorage.removeItem(storageKey);
      },
    }),
    [user],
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

