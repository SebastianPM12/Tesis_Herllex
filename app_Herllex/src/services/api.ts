import axios from "axios";
import { mockSystems } from "../data/mockSystems";
import { mockTickets } from "../data/mockTickets";
import type { Client, ClientCreatePayload, ClientListFilters, ClientUpdatePayload } from "../types/client";
import type { BackendDashboardResponse, DashboardMetricItem, DashboardStats } from "../types/dashboard";
import type { ManagedModule, ModuleCreatePayload, ModuleListFilters, ModuleUpdatePayload } from "../types/module";
import type { Notification as AppNotification } from "../types/notification";
import type { ManagedSystem, SystemCreatePayload, SystemListFilters, SystemUpdatePayload } from "../types/system";
import type {
  CreateTicketPayload,
  Ticket,
  TicketCatalogOption,
  TicketDetail,
  TicketListFilters,
  TicketListItem,
  TicketHistoryItem,
  TicketMessageCreatePayload,
  TicketMessageItem,
  TicketListResult,
  TicketCategory,
  TicketMessage,
  TicketPriority,
  TicketStatus,
  UpdateTicketPayload,
} from "../types/ticket";
import type { BackendUserRole, LoginCredentials, PasswordChangePayload, PasswordResetResult, ProfileUpdatePayload, RequiredPasswordChangePayload, User, UserCreatePayload, UserListFilters, UserRole, UserUpdatePayload } from "../types/user";
import { formatDurationMinutes } from "../utils/formatters";

const apiBaseUrl = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000";
const persistentTokenKey = "herlles-support-token";
const sessionTokenKey = "herlles-support-session-token";
export const authUnauthorizedEvent = "herlles-auth-unauthorized";

interface BackendUser {
  id: number;
  cliente_id: number | null;
  cliente?: string | null;
  rol_id: number;
  rol: string;
  nombres: string;
  apellidos: string;
  nombre?: string | null;
  correo: string;
  telefono?: string | null;
  activo: boolean;
  debe_cambiar_password: boolean;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

interface BackendLoginResponse {
  access_token: string;
  token_type: string;
  user: BackendUser;
}

export interface AuthSession {
  accessToken: string;
  tokenType: string;
  user: User;
}

export const apiClient = axios.create({
  baseURL: apiBaseUrl,
  headers: {
    "Content-Type": "application/json",
  },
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

const roleMap: Record<BackendUserRole, UserRole> = {
  CLIENTE: "cliente",
  TECNICO: "tecnico",
  ADMINISTRADOR: "admin",
};

function getBackendUserRole(role: string): BackendUserRole {
  const normalized = role.toUpperCase();
  if (normalized === "CLIENTE" || normalized === "TECNICO" || normalized === "ADMINISTRADOR") {
    return normalized;
  }
  throw new Error(`Rol no soportado por el frontend: ${role}`);
}

function mapBackendUser(user: BackendUser): User {
  const backendRol = getBackendUserRole(user.rol);
  const nombre = user.nombre?.trim() || `${user.nombres} ${user.apellidos}`.trim();
  return {
    id: String(user.id),
    clientId: user.cliente_id !== null ? String(user.cliente_id) : undefined,
    empresa: user.cliente ?? undefined,
    backendRol,
    rolId: user.rol_id,
    rol: roleMap[backendRol],
    nombres: user.nombres,
    apellidos: user.apellidos,
    nombre,
    correo: user.correo,
    telefono: user.telefono ?? undefined,
    activo: user.activo,
    debeCambiarPassword: user.debe_cambiar_password,
    estado: user.activo ? "Activo" : "Inactivo",
    fechaCreacion: user.fecha_creacion,
    fechaActualizacion: user.fecha_actualizacion,
  };
}

apiClient.interceptors.request.use((config) => {
  const token = getStoredAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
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

export async function login(credentials: LoginCredentials): Promise<AuthSession> {
  const response = await apiClient.post<BackendLoginResponse>("/api/auth/login", {
    correo: credentials.correo,
    contrasena: credentials.contrasena,
  });

  return {
    accessToken: response.data.access_token,
    tokenType: response.data.token_type,
    user: mapBackendUser(response.data.user),
  };
}

export async function getCurrentUser(): Promise<User> {
  const response = await apiClient.get<BackendUser>("/api/auth/me");
  return mapBackendUser(response.data);
}
export async function updateCurrentUserProfile(payload: ProfileUpdatePayload): Promise<User> {
  const response = await apiClient.patch<BackendUser>("/api/auth/me", payload);
  return mapBackendUser(response.data);
}

export async function changeCurrentUserPassword(payload: PasswordChangePayload): Promise<void> {
  await apiClient.patch("/api/auth/me/password", payload);
}

export async function completeRequiredPasswordChange(payload: RequiredPasswordChangePayload): Promise<User> {
  const response = await apiClient.patch<BackendUser>("/api/auth/me/required-password", payload);
  return mapBackendUser(response.data);
}

export async function getUsers(filters: UserListFilters = {}): Promise<User[]> {
  const response = await apiClient.get<BackendUser[]>("/api/usuarios", { params: filters });
  return response.data.map(mapBackendUser);
}


export async function createUser(payload: UserCreatePayload): Promise<User> {
  const response = await apiClient.post<BackendUser>("/api/usuarios", payload);
  return mapBackendUser(response.data);
}

export async function updateUser(id: string | number, payload: UserUpdatePayload): Promise<User> {
  const response = await apiClient.put<BackendUser>(`/api/usuarios/${id}`, payload);
  return mapBackendUser(response.data);
}

export async function resetUserPassword(id: string | number): Promise<PasswordResetResult> {
  const response = await apiClient.post<PasswordResetResult>(`/api/usuarios/${id}/restablecer-password`);
  return response.data;
}

let ticketsStore: Ticket[] = [...mockTickets];
let systemsStore: ManagedSystem[] = [...mockSystems];

const delay = <T>(data: T, ms = 420): Promise<T> =>
  new Promise((resolve) => {
    window.setTimeout(() => resolve(data), ms);
  });

const nowString = () => {
  const date = new Date();
  return date.toISOString().slice(0, 16).replace("T", " ");
};

const splitDateTime = (value: string) => {
  const [fecha, hora = "00:00"] = value.split(" ");
  return { fecha, hora };
};

const addHistory = (ticket: Ticket, usuario: string, accion: string, timestamp = nowString()): Ticket["historial"] => {
  const { fecha, hora } = splitDateTime(timestamp);
  return [
    ...ticket.historial,
    {
      id: `${ticket.codigo}-h${ticket.historial.length + 1}`,
      fecha,
      hora,
      usuario,
      accion,
    },
  ];
};
export async function getTickets(): Promise<Ticket[]> {
  return delay([...ticketsStore]);
}

interface BackendTicket {
  id: number;
  codigo: string;
  cliente_id: number;
  cliente: string;
  usuario_creador_id: number;
  usuario_creador: string;
  sistema_id: number;
  sistema: string;
  modulo_id: number | null;
  modulo: string | null;
  titulo: string;
  descripcion: string;
  categoria_predicha_id: number | null;
  categoria_predicha: string | null;
  categoria_final_id: number | null;
  categoria_final: string | null;
  confianza_clasificacion: number | string | null;
  prioridad_sugerida_id: number | null;
  prioridad_sugerida: string | null;
  prioridad_final_id: number | null;
  prioridad_final: string | null;
  area_sugerida: string | null;
  tecnico_asignado_id: number | null;
  tecnico: string | null;
  estado_id: number;
  estado: string;
  solucion: string | null;
  fecha_creacion: string;
  fecha_clasificacion: string | null;
  fecha_asignacion: string | null;
  fecha_primera_respuesta: string | null;
  fecha_resolucion: string | null;
  fecha_cierre: string | null;
  fecha_actualizacion: string;
}

interface BackendCategory {
  id: number;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
}

interface BackendPriority {
  id: number;
  nombre: string;
  nivel: number;
}

interface BackendTicketStatus {
  id: number;
  nombre: string;
  orden: number;
}
interface BackendTicketMessage {
  id: number;
  ticket_id: number;
  usuario_id: number;
  usuario: string;
  rol: string;
  mensaje: string;
  es_interno: boolean;
  fecha: string;
}

interface BackendTicketHistory {
  id: number;
  ticket_id: number;
  usuario_id: number | null;
  usuario: string | null;
  tipo_evento: string;
  descripcion: string;
  valor_anterior: string | null;
  valor_nuevo: string | null;
  fecha: string;
}
interface BackendTicketListResponse {
  items: BackendTicket[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
}

const ticketCatalogLabels: Record<string, string> = {
  PENDIENTE: "Pendiente",
  ASIGNADO: "Asignado",
  EN_PROCESO: "En proceso",
  RESUELTO: "Resuelto",
  CERRADO: "Cerrado",
  ERROR: "Error",
  CONSULTA: "Consulta",
  REQUERIMIENTO: "Requerimiento",
  CONFIGURACION: "Configuracion",
  BAJA: "Baja",
  MEDIA: "Media",
  ALTA: "Alta",
  CRITICA: "Critica",
};

function formatCatalogValue(value: string | null): string | null {
  if (!value) {
    return null;
  }

  const normalized = value.trim().toUpperCase().replace(/\s+/g, "_");
  if (ticketCatalogLabels[normalized]) {
    return ticketCatalogLabels[normalized];
  }

  return value
    .trim()
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ");
}

function stringId(value: number | null): string | null {
  return value === null ? null : String(value);
}

function nullableNumber(value: number | string | null): number | null {
  if (value === null) {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function mapTicketCategory(category: BackendCategory): TicketCatalogOption {
  return {
    id: String(category.id),
    nombre: category.nombre,
    label: formatCatalogValue(category.nombre) ?? category.nombre,
    descripcion: category.descripcion,
    activo: category.activo,
  };
}

function mapTicketPriority(priority: BackendPriority): TicketCatalogOption {
  return {
    id: String(priority.id),
    nombre: priority.nombre,
    label: formatCatalogValue(priority.nombre) ?? priority.nombre,
    nivel: priority.nivel,
  };
}

function mapTicketStatus(status: BackendTicketStatus): TicketCatalogOption {
  return {
    id: String(status.id),
    nombre: status.nombre,
    label: formatCatalogValue(status.nombre) ?? status.nombre,
    orden: status.orden,
  };
}
function mapBackendTicketMessage(message: BackendTicketMessage): TicketMessageItem {
  return {
    id: String(message.id),
    ticketId: String(message.ticket_id),
    usuarioId: String(message.usuario_id),
    usuario: message.usuario,
    rol: formatCatalogValue(message.rol) ?? message.rol,
    mensaje: message.mensaje,
    esInterno: message.es_interno,
    fecha: message.fecha,
  };
}

function mapBackendTicketHistory(item: BackendTicketHistory): TicketHistoryItem {
  return {
    id: String(item.id),
    ticketId: String(item.ticket_id),
    usuarioId: item.usuario_id === null ? null : String(item.usuario_id),
    usuario: item.usuario,
    tipoEvento: formatCatalogValue(item.tipo_evento) ?? item.tipo_evento,
    descripcion: item.descripcion,
    valorAnterior: item.valor_anterior,
    valorNuevo: item.valor_nuevo,
    fecha: item.fecha,
  };
}

function sortByDateAsc<T extends { fecha: string }>(items: T[]) {
  return [...items].sort((left, right) => new Date(left.fecha).getTime() - new Date(right.fecha).getTime());
}
function mapBackendTicket(ticket: BackendTicket): TicketListItem {
  const tecnicoId = stringId(ticket.tecnico_asignado_id);
  const tecnico = ticket.tecnico?.trim() || null;

  return {
    id: String(ticket.id),
    codigo: ticket.codigo,
    clienteId: String(ticket.cliente_id),
    cliente: ticket.cliente,
    usuarioCreadorId: String(ticket.usuario_creador_id),
    usuarioCreador: ticket.usuario_creador,
    sistemaId: String(ticket.sistema_id),
    sistema: ticket.sistema,
    moduloId: ticket.modulo_id === null ? "" : String(ticket.modulo_id),
    modulo: ticket.modulo,
    titulo: ticket.titulo,
    descripcion: ticket.descripcion,
    categoriaPredichaId: stringId(ticket.categoria_predicha_id),
    categoriaPredicha: formatCatalogValue(ticket.categoria_predicha),
    categoriaFinalId: stringId(ticket.categoria_final_id),
    categoriaFinal: formatCatalogValue(ticket.categoria_final),
    confianzaClasificacion: nullableNumber(ticket.confianza_clasificacion),
    prioridadSugeridaId: stringId(ticket.prioridad_sugerida_id),
    prioridadSugerida: formatCatalogValue(ticket.prioridad_sugerida),
    prioridadFinalId: stringId(ticket.prioridad_final_id),
    prioridadFinal: formatCatalogValue(ticket.prioridad_final),
    areaSugerida: ticket.area_sugerida,
    tecnicoAsignadoId: tecnicoId,
    tecnico,
    responsableId: tecnicoId ?? "",
    responsable: tecnico ?? "No asignado",
    estadoId: String(ticket.estado_id),
    estado: formatCatalogValue(ticket.estado) ?? ticket.estado,
    solucion: ticket.solucion,
    fechaCreacion: ticket.fecha_creacion,
    fechaClasificacion: ticket.fecha_clasificacion,
    fechaAsignacion: ticket.fecha_asignacion,
    fechaPrimeraRespuesta: ticket.fecha_primera_respuesta,
    fechaResolucion: ticket.fecha_resolucion,
    fechaCierre: ticket.fecha_cierre,
    fechaUltimaActualizacion: ticket.fecha_actualizacion,
  };
}

export async function getTicketList(filters: TicketListFilters = {}): Promise<TicketListResult> {
  const response = await apiClient.get<BackendTicketListResponse>("/api/tickets", {
    params: {
      page: filters.page ?? 1,
      page_size: filters.pageSize ?? 10,
      estado: filters.estado || undefined,
      prioridad: filters.prioridad || undefined,
      categoria: filters.categoria || undefined,
      cliente: filters.cliente || undefined,
      sistema: filters.sistema || undefined,
      tecnico: filters.tecnico || undefined,
      fecha: filters.fecha || undefined,
      texto: filters.texto || undefined,
    },
  });

  return {
    items: response.data.items.map(mapBackendTicket),
    total: response.data.total,
    page: response.data.page,
    pageSize: response.data.page_size,
    pages: response.data.pages,
  };
}

export async function getTicketById(id: string | number): Promise<TicketDetail | undefined> {
  const response = await apiClient.get<BackendTicket>(`/api/tickets/${id}`);
  return mapBackendTicket(response.data);
}

export async function createTicket(payload: CreateTicketPayload): Promise<TicketDetail> {
  const response = await apiClient.post<BackendTicket>("/api/tickets", payload);
  return mapBackendTicket(response.data);
}

export async function getTicketMessages(ticketId: string | number): Promise<TicketMessageItem[]> {
  const response = await apiClient.get<BackendTicketMessage[]>(`/api/tickets/${ticketId}/mensajes`);
  return sortByDateAsc(response.data.map(mapBackendTicketMessage));
}

export async function createTicketMessage(ticketId: string | number, payload: TicketMessageCreatePayload): Promise<TicketMessageItem> {
  const response = await apiClient.post<BackendTicketMessage>(`/api/tickets/${ticketId}/mensajes`, payload);
  return mapBackendTicketMessage(response.data);
}

export async function getTicketHistory(ticketId: string | number): Promise<TicketHistoryItem[]> {
  const response = await apiClient.get<BackendTicketHistory[]>(`/api/tickets/${ticketId}/historial`);
  return sortByDateAsc(response.data.map(mapBackendTicketHistory));
}

export async function getTicketCategories(): Promise<TicketCatalogOption[]> {
  const response = await apiClient.get<BackendCategory[]>("/api/catalogos/categorias");
  return response.data.map(mapTicketCategory).filter((category) => category.activo !== false);
}

export async function getTicketPriorities(): Promise<TicketCatalogOption[]> {
  const response = await apiClient.get<BackendPriority[]>("/api/catalogos/prioridades");
  return response.data.map(mapTicketPriority);
}

export async function getTicketStatuses(): Promise<TicketCatalogOption[]> {
  const response = await apiClient.get<BackendTicketStatus[]>("/api/catalogos/estados-ticket");
  return response.data.map(mapTicketStatus);
}

export async function assignTicket(id: string | number, technicianId: string | number): Promise<TicketDetail> {
  const response = await apiClient.patch<BackendTicket>(`/api/tickets/${id}/asignacion`, {
    tecnico_asignado_id: Number(technicianId),
  });
  return mapBackendTicket(response.data);
}

export async function updateTicketStatus(id: string | number, statusId: string | number, solution?: string): Promise<TicketDetail> {
  const payload: { estado_id: number; solucion?: string } = {
    estado_id: Number(statusId),
  };
  if (solution !== undefined) {
    payload.solucion = solution;
  }
  const response = await apiClient.patch<BackendTicket>(`/api/tickets/${id}/estado`, payload);
  return mapBackendTicket(response.data);
}

export async function updateTicketClassification(id: string | number, categoryId: string | number): Promise<TicketDetail> {
  const response = await apiClient.patch<BackendTicket>(`/api/tickets/${id}/clasificacion`, {
    categoria_final_id: Number(categoryId),
  });
  return mapBackendTicket(response.data);
}

export async function updateTicketPriority(id: string | number, priorityId: string | number): Promise<TicketDetail> {
  const response = await apiClient.patch<BackendTicket>(`/api/tickets/${id}/prioridad`, {
    prioridad_final_id: Number(priorityId),
  });
  return mapBackendTicket(response.data);
}
export async function updateTicket(id: string, payload: UpdateTicketPayload): Promise<Ticket | undefined> {
  let updated: Ticket | undefined;
  ticketsStore = ticketsStore.map((ticket) => {
    if (ticket.id !== id && ticket.codigo !== id) return ticket;

    const updatedAt = nowString();
    const nextStatus = payload.estado ?? ticket.estado;
    const wasAssigned = payload.responsableId && payload.responsableId !== ticket.responsableId;
    const categoryChanged = payload.categoriaFinal && payload.categoriaFinal !== ticket.categoriaFinal;
    const priorityChanged = payload.prioridadFinal && payload.prioridadFinal !== ticket.prioridadFinal;
    const statusChanged = payload.estado && payload.estado !== ticket.estado;
    const statusAction =
      payload.estado === "En proceso"
        ? "Tecnico inicio atencion"
        : payload.estado === "Resuelto"
          ? "Ticket resuelto"
          : payload.estado === "Cerrado"
            ? "Ticket cerrado"
            : payload.estado
              ? `Estado cambiado: ${payload.estado}`
              : "Cambios guardados por soporte tecnico";
    const action =
      wasAssigned
        ? `Ticket asignado a ${payload.responsable}`
        : categoryChanged
          ? `Categoria corregida: ${payload.categoriaFinal}`
          : priorityChanged
            ? `Prioridad establecida: ${payload.prioridadFinal}`
            : statusChanged
              ? statusAction
              : "Cambios guardados por soporte tecnico";

    updated = {
      ...ticket,
      ...payload,
      estado: wasAssigned && nextStatus === "Pendiente" ? "Asignado" : nextStatus,
      fechaAsignacion: wasAssigned && !ticket.fechaAsignacion ? updatedAt : ticket.fechaAsignacion,
      fechaPrimeraRespuesta: nextStatus === "En proceso" && !ticket.fechaPrimeraRespuesta ? updatedAt : ticket.fechaPrimeraRespuesta,
      fechaResolucion: nextStatus === "Resuelto" && !ticket.fechaResolucion ? updatedAt : ticket.fechaResolucion,
      fechaCierre: nextStatus === "Cerrado" && !ticket.fechaCierre ? updatedAt : ticket.fechaCierre,
      fechaUltimaActualizacion: updatedAt,
      historial: addHistory(ticket, "Soporte Herlles", action, updatedAt),
    };



    return updated;
  });

  return delay(updated, 520);
}

export async function sendTicketMessage(
  id: string,
  payload: { autor: string; rol: "Cliente" | "Tecnico" | "Interno"; mensaje: string; interno?: boolean },
): Promise<Ticket | undefined> {
  const createdAt = nowString();
  const { fecha, hora } = splitDateTime(createdAt);
  let updated: Ticket | undefined;

  ticketsStore = ticketsStore.map((ticket) => {
    if (ticket.id !== id && ticket.codigo !== id) return ticket;

    const message: TicketMessage = {
      id: `${ticket.codigo}-m${ticket.mensajes.length + 1}`,
      autor: payload.autor,
      rol: payload.rol,
      mensaje: payload.mensaje,
      fecha,
      hora,
      interno: payload.interno,
    };

    const isFirstPublicTechReply = payload.rol === "Tecnico" && !payload.interno && !ticket.fechaPrimeraRespuesta;
    const action =
      payload.interno
        ? "Nota interna registrada"
        : payload.rol === "Tecnico"
          ? isFirstPublicTechReply
            ? "Primera respuesta enviada"
            : "Nueva respuesta del tecnico"
          : "Nueva respuesta del cliente";
    updated = {
      ...ticket,
      fechaPrimeraRespuesta: isFirstPublicTechReply ? createdAt : ticket.fechaPrimeraRespuesta,
      fechaUltimaActualizacion: createdAt,
      mensajes: [...ticket.mensajes, message],
      historial: addHistory(ticket, payload.autor, action, createdAt),
    };



    return updated;
  });

  return delay(updated, 360);
}

export const addTicketComment = sendTicketMessage;

interface BackendClient {
  id: number;
  razon_social: string;
  ruc: string | null;
  correo: string | null;
  telefono: string | null;
  direccion: string | null;
  activo: boolean;
  fecha_creacion: string;
}

function mapBackendClient(client: BackendClient): Client {
  return {
    id: String(client.id),
    nombre: client.razon_social,
    empresa: client.razon_social,
    razonSocial: client.razon_social,
    ruc: client.ruc,
    correo: client.correo ?? "",
    telefono: client.telefono,
    direccion: client.direccion,
    activo: client.activo,
    fechaCreacion: client.fecha_creacion,
    sistemas: [],
    ticketsAbiertos: 0,
    estado: client.activo ? "Activo" : "Inactivo",
  };
}

export async function getClients(filters: ClientListFilters = {}): Promise<Client[]> {
  const response = await apiClient.get<BackendClient[]>("/api/clientes", { params: filters });
  return response.data.map(mapBackendClient);
}

export async function createClient(payload: ClientCreatePayload): Promise<Client> {
  const response = await apiClient.post<BackendClient>("/api/clientes", payload);
  return mapBackendClient(response.data);
}

export async function updateClient(id: string | number, payload: ClientUpdatePayload): Promise<Client> {
  const response = await apiClient.put<BackendClient>(`/api/clientes/${id}`, payload);
  return mapBackendClient(response.data);
}

interface BackendSystem {
  id: number;
  cliente_id: number;
  cliente: string | null;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  fecha_creacion: string;
}

function mapBackendSystem(system: BackendSystem): ManagedSystem {
  return {
    id: String(system.id),
    clienteId: String(system.cliente_id),
    nombre: system.nombre,
    cliente: system.cliente ?? `Cliente ID ${system.cliente_id}`,
    descripcion: system.descripcion,
    activo: system.activo,
    fechaCreacion: system.fecha_creacion,
    modulos: [],
    incidencias: 0,
    estado: system.activo ? "Activo" : "Inactivo",
  };
}

export async function getSystems(filters: SystemListFilters = {}): Promise<ManagedSystem[]> {
  const endpoint = filters.clienteId ? `/api/clientes/${filters.clienteId}/sistemas` : "/api/sistemas";
  const response = await apiClient.get<BackendSystem[]>(endpoint);
  let systems = response.data.map(mapBackendSystem);

  if (typeof filters.activo === "boolean") {
    systems = systems.filter((system) => system.activo === filters.activo);
  }

  return systems;
}

export async function createSystem(payload: SystemCreatePayload): Promise<ManagedSystem> {
  const response = await apiClient.post<BackendSystem>("/api/sistemas", payload);
  return mapBackendSystem(response.data);
}

export async function updateSystem(id: string | number, payload: SystemUpdatePayload): Promise<ManagedSystem> {
  const response = await apiClient.put<BackendSystem>(`/api/sistemas/${id}`, payload);
  return mapBackendSystem(response.data);
}

interface BackendModule {
  id: number;
  sistema_id: number;
  sistema: string | null;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
}

function getModuleSortLabel(module: ManagedModule) {
  return [module.cliente, module.sistema].filter(Boolean).join(" - ");
}

function mapBackendModule(module: BackendModule, system?: ManagedSystem): ManagedModule {
  return {
    id: String(module.id),
    sistemaId: String(module.sistema_id),
    sistema: module.sistema ?? system?.nombre ?? `Sistema ID ${module.sistema_id}`,
    clienteId: system?.clienteId,
    cliente: system?.cliente ?? null,
    nombre: module.nombre,
    descripcion: module.descripcion,
    activo: module.activo,
    estado: module.activo ? "Activo" : "Inactivo",
  };
}

export async function getModulesBySystem(systemId: string | number, system?: ManagedSystem): Promise<ManagedModule[]> {
  const response = await apiClient.get<BackendModule[]>(`/api/sistemas/${systemId}/modulos`);
  return response.data.map((module) => mapBackendModule(module, system));
}

export async function getModules(filters: ModuleListFilters = {}, systems?: ManagedSystem[]): Promise<ManagedModule[]> {
  const availableSystems = systems ?? (await getSystems());
  const selectedSystems = filters.sistemaId
    ? availableSystems.filter((system) => system.id === filters.sistemaId)
    : availableSystems;

  if (selectedSystems.length === 0) return [];

  const moduleGroups = await Promise.all(
    selectedSystems.map((system) => getModulesBySystem(system.id, system)),
  );
  let modules = moduleGroups.flat();

  if (typeof filters.activo === "boolean") {
    modules = modules.filter((module) => module.activo === filters.activo);
  }

  return modules.sort((left, right) =>
    getModuleSortLabel(left).localeCompare(getModuleSortLabel(right), "es") || left.nombre.localeCompare(right.nombre, "es"),
  );
}

export async function createModule(systemId: string | number, payload: ModuleCreatePayload, systems: ManagedSystem[] = []): Promise<ManagedModule> {
  const response = await apiClient.post<BackendModule>(`/api/sistemas/${systemId}/modulos`, payload);
  const system = systems.find((item) => item.id === String(response.data.sistema_id));
  return mapBackendModule(response.data, system);
}

export async function updateModule(id: string | number, payload: ModuleUpdatePayload, systems: ManagedSystem[] = []): Promise<ManagedModule> {
  const response = await apiClient.put<BackendModule>(`/api/modulos/${id}`, payload);
  const system = systems.find((item) => item.id === String(response.data.sistema_id));
  return mapBackendModule(response.data, system);
}

export async function getTechnicians(): Promise<User[]> {
  const response = await apiClient.get<BackendUser[]>("/api/usuarios/tecnicos");
  return response.data.map(mapBackendUser);
}
interface BackendNotification {
  id: number;
  usuario_id: number;
  ticket_id: number | null;
  tipo: string;
  titulo: string;
  mensaje: string;
  leida: boolean;
  fecha_creacion: string;
  fecha_lectura: string | null;
}

interface MarkAllNotificationsResponse {
  actualizadas: number;
}

export const notificationsChangedEvent = "herlles-notifications-changed";

export function emitNotificationsChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(notificationsChangedEvent));
  }
}

function mapBackendNotification(notification: BackendNotification): AppNotification {
  return {
    id: String(notification.id),
    usuarioId: String(notification.usuario_id),
    ticketId: notification.ticket_id === null ? null : String(notification.ticket_id),
    tipo: notification.tipo,
    titulo: notification.titulo,
    mensaje: notification.mensaje,
    leida: notification.leida,
    fechaCreacion: notification.fecha_creacion,
    fechaLectura: notification.fecha_lectura,
  };
}

export async function getNotifications(filters: { leida?: boolean } = {}): Promise<AppNotification[]> {
  const response = await apiClient.get<BackendNotification[]>("/api/notificaciones", {
    params: {
      leida: filters.leida,
    },
  });
  return response.data.map(mapBackendNotification);
}

export async function markNotificationAsRead(notificationId: string | number): Promise<AppNotification> {
  const response = await apiClient.patch<BackendNotification>(`/api/notificaciones/${notificationId}/leer`);
  return mapBackendNotification(response.data);
}

export async function markAllNotificationsAsRead(): Promise<MarkAllNotificationsResponse> {
  const response = await apiClient.patch<MarkAllNotificationsResponse>("/api/notificaciones/leer-todas");
  return response.data;
}

const dashboardEndpointByRole: Record<UserRole, string> = {
  admin: "/api/dashboard/admin",
  tecnico: "/api/dashboard/tecnico",
  cliente: "/api/dashboard/cliente",
};

function metricItemsToRecord(items: DashboardMetricItem[] = [], formatLabels = true): Record<string, number> {
  return items.reduce<Record<string, number>>((acc, item) => {
    const label = formatLabels ? (formatCatalogValue(item.nombre) ?? item.nombre) : item.nombre;
    acc[label] = item.total;
    return acc;
  }, {});
}

export async function getDashboardStats(role: UserRole): Promise<DashboardStats> {
  const response = await apiClient.get<BackendDashboardResponse<BackendTicket>>(dashboardEndpointByRole[role]);
  const data = response.data;

  return {
    total: data.totalTickets,
    totalTickets: data.totalTickets,
    ticketsAsignados: data.ticketsAsignados ?? data.totalTickets,
    pendientes: data.pendientes,
    asignados: data.asignados,
    enProceso: data.enProceso,
    resueltos: data.resueltos,
    cerrados: data.cerrados,
    criticos: data.criticos,
    byStatus: metricItemsToRecord(data.ticketsPorEstado),
    byCategory: metricItemsToRecord(data.ticketsPorCategoria),
    byPriority: metricItemsToRecord(data.ticketsPorPrioridad),
    byClient: metricItemsToRecord(data.ticketsPorCliente),
    bySystem: metricItemsToRecord(data.ticketsPorSistema),
    byTechnician: metricItemsToRecord(data.ticketsPorTecnico),
    byMonth: metricItemsToRecord(data.ticketsPorMes, false),
    tiempoPromedioClasificacion: data.tiempoPromedioClasificacion,
    tiempoPromedioAsignacion: data.tiempoPromedioAsignacion,
    tiempoPromedioPrimeraRespuesta: data.tiempoPromedioPrimeraRespuesta,
    tiempoPromedioResolucion: data.tiempoPromedioResolucion,
    clasificacionPromedio: formatDurationMinutes(data.tiempoPromedioClasificacion.promedioMinutos),
    asignacionPromedio: formatDurationMinutes(data.tiempoPromedioAsignacion.promedioMinutos),
    primeraRespuestaPromedio: formatDurationMinutes(data.tiempoPromedioPrimeraRespuesta.promedioMinutos),
    resolucionPromedio: formatDurationMinutes(data.tiempoPromedioResolucion.promedioMinutos),
    ticketsRecientes: data.ticketsRecientes.map(mapBackendTicket),
    ticketsCriticos: data.ticketsCriticos.map(mapBackendTicket),
    mlCategoriaAccuracyPreparado: data.mlCategoriaAccuracyPreparado,
  };
}
export const statusOptions: TicketStatus[] = ["Pendiente", "Asignado", "En proceso", "Resuelto", "Cerrado"];
export const priorityOptions: TicketPriority[] = ["Critica", "Alta", "Media", "Baja"];
export const categoryOptions: TicketCategory[] = ["Error", "Consulta", "Requerimiento", "Configuracion"];
