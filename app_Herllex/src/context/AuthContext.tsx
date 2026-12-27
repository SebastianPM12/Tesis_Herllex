import axios from "axios";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  authUnauthorizedEvent,
  clearStoredAuthToken,
  getCurrentUser,
  getStoredAuthToken,
  login as loginRequest,
  setStoredAuthToken,
} from "../services/api";
import type { AuthFailureReason, AuthUnauthorizedEventDetail } from "../services/httpClient";
import type { LoginCredentials, User } from "../types/user";

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  sessionError: boolean;
  sessionEndReason: AuthFailureReason | null;
  retrySession: () => Promise<void>;
  login: (credentials: LoginCredentials) => Promise<User>;
  logout: () => void;
  updateAuthenticatedUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionError, setSessionError] = useState(false);
  const [sessionEndReason, setSessionEndReason] = useState<AuthFailureReason | null>(null);

  const validateSession = useCallback(async (isActive: () => boolean = () => true) => {
    const token = getStoredAuthToken();
    if (!token) {
      if (isActive()) {
        setUser(null);
        setSessionError(false);
        setIsLoading(false);
      }
      return;
    }

    setIsLoading(true);
    setSessionError(false);
    try {
      const authenticated = await getCurrentUser();
      if (isActive() && getStoredAuthToken() === token) setUser(authenticated);
    } catch (error) {
      if (isActive() && getStoredAuthToken() === token) {
        // A temporary backend or network failure must not erase a valid session.
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          setUser(null);
        } else {
          setSessionError(true);
        }
      }
    } finally {
      if (isActive()) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const handleUnauthorized = (event: Event) => {
      if (!mounted) return;
      setUser(null);
      setSessionError(false);
      setSessionEndReason((event as CustomEvent<AuthUnauthorizedEventDetail>).detail?.reason ?? "invalid");
    };

    window.addEventListener(authUnauthorizedEvent, handleUnauthorized);
    void validateSession(() => mounted);

    return () => {
      mounted = false;
      window.removeEventListener(authUnauthorizedEvent, handleUnauthorized);
    };
  }, [validateSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      sessionError,
      sessionEndReason,
      retrySession: () => validateSession(),
      login: async (credentials) => {
        setSessionEndReason(null);
        const session = await loginRequest(credentials);
        setStoredAuthToken(session.accessToken, credentials.recordar);
        setUser(session.user);
        setSessionError(false);
        return session.user;
      },
      logout: () => {
        setUser(null);
        setSessionError(false);
        setSessionEndReason(null);
        clearStoredAuthToken();
      },
      updateAuthenticatedUser: (updatedUser) => setUser(updatedUser),
    }),
    [isLoading, sessionEndReason, sessionError, user, validateSession],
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
