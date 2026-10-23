import axios from "axios";

const apiBaseUrl = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000";
const persistentTokenKey = "herlles-support-token";
const sessionTokenKey = "herlles-support-session-token";

export const authUnauthorizedEvent = "herlles-auth-unauthorized";

export const apiClient = axios.create({
  baseURL: apiBaseUrl,
});

function hasBrowserStorage() {
  return typeof window !== "undefined";
}

export function getStoredAuthToken(): string | null {
  if (!hasBrowserStorage()) return null;
  return window.localStorage.getItem(persistentTokenKey) ?? window.sessionStorage.getItem(sessionTokenKey);
}

export function setStoredAuthToken(token: string, remember: boolean) {
  if (!hasBrowserStorage()) return;
  if (remember) {
    window.localStorage.setItem(persistentTokenKey, token);
    window.sessionStorage.removeItem(sessionTokenKey);
    return;
  }
  window.sessionStorage.setItem(sessionTokenKey, token);
  window.localStorage.removeItem(persistentTokenKey);
}

export function clearStoredAuthToken() {
  if (!hasBrowserStorage()) return;
  window.localStorage.removeItem(persistentTokenKey);
  window.sessionStorage.removeItem(sessionTokenKey);
}

apiClient.interceptors.request.use((config) => {
  const token = getStoredAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // The browser must generate the multipart boundary used by FastAPI.
  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    config.headers.delete("Content-Type");
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      clearStoredAuthToken();
      if (hasBrowserStorage()) {
        window.dispatchEvent(new Event(authUnauthorizedEvent));
      }
    }
    return Promise.reject(error);
  },
);

export function getApiErrorMessage(error: unknown, fallback = "No se pudo completar la operacion.") {
  if (axios.isAxiosError(error)) {
    const detail = (error.response?.data as { detail?: unknown } | undefined)?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      const messages = detail
        .map((item) => {
          if (item && typeof item === "object" && "msg" in item) {
            return String((item as { msg: unknown }).msg);
          }
          return null;
        })
        .filter(Boolean);
      if (messages.length > 0) return messages.join(" ");
    }
    if (error.response?.status === 401) return "Credenciales incorrectas o sesion vencida.";
    if (error.response?.status === 403) return "No tienes permisos para realizar esta accion.";
    if (error.response?.status === 404) return "El recurso solicitado no existe.";
    if (error.response?.status === 409) return "Existe un conflicto con los datos enviados.";
    if (error.response?.status === 422) return "Revisa los datos ingresados.";
    if (error.response?.status && error.response.status >= 500) return "El backend no pudo procesar la solicitud.";
    if (error.code === "ERR_NETWORK") return "No se pudo conectar con el backend.";
  }
  return error instanceof Error ? error.message : fallback;
}
