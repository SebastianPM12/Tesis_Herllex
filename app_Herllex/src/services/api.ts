import type { Client, ClientCreatePayload, ClientListFilters, ClientUpdatePayload } from "../types/client";
import type { BackendDashboardResponse, DashboardMetricItem, DashboardStats } from "../types/dashboard";
import type { Notification as AppNotification } from "../types/notification";
import type { OperationalReport, ReportFilters } from "../types/report";
import type {
  ClientSystemAssociation,
  ClientSystemAssociationCreatePayload,
  ManagedSystem,
  SystemCreatePayload,
  SystemListFilters,
  SystemUpdatePayload,
} from "../types/system";
import type {
  CreateTicketPayload,
  TicketCatalogOption,
  TicketAttachment,
  TicketDetail,
  TicketListFilters,
  TicketListItem,
  TicketHistoryItem,
  TicketMlReviewItem,
  TicketListResult,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from "../types/ticket";
import type { BackendUserRole, LoginCredentials, PasswordChangePayload, PasswordResetResult, ProfileUpdatePayload, RequiredPasswordChangePayload, User, UserCreatePayload, UserListFilters, UserRole, UserRoleOption, UserUpdatePayload } from "../types/user";
import { formatDurationMinutes } from "../utils/formatters";
import { apiClient } from "./httpClient";
export {
  apiClient,
  authUnauthorizedEvent,
  clearStoredAuthToken,
  getApiErrorMessage,
  getStoredAuthToken,
  setStoredAuthToken,
} from "./httpClient";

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

interface BackendRole {
  id: number;
  nombre: string;
  descripcion: string | null;
}

export interface AuthSession {
  accessToken: string;
  tokenType: string;
  user: User;
}

const roleMap: Record<BackendUserRole, UserRole> = {
  CLIENTE: "cliente",
  TECNICO: "tecnico",
  SUPERVISOR_TECNICO: "supervisor",
  ADMINISTRADOR: "admin",
};

const roleLabels: Record<BackendUserRole, string> = {
  CLIENTE: "Cliente",
  TECNICO: "Técnico",
  SUPERVISOR_TECNICO: "Supervisor Técnico",
  ADMINISTRADOR: "Administrador",
};

function getBackendUserRole(role: string): BackendUserRole {
  const normalized = role.toUpperCase();
  if (normalized === "CLIENTE" || normalized === "TECNICO" || normalized === "SUPERVISOR_TECNICO" || normalized === "ADMINISTRADOR") {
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

export async function getUserRoles(): Promise<UserRoleOption[]> {
  const response = await apiClient.get<BackendRole[]>("/api/catalogos/roles");
  return response.data.map((role) => {
    const name = getBackendUserRole(role.nombre);
    return {
      id: role.id,
      name,
      label: roleLabels[name],
      description: role.descripcion,
    };
  });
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

interface BackendTicket {
  id: number;
  codigo: string;
  es_historico: boolean;
  cliente_id: number;
  cliente: string;
  usuario_creador_id: number;
  usuario_creador: string;
  sistema_id: number;
  sistema: string;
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
  tecnico_asignado_id: number | null;
  tecnico: string | null;
  tecnico_sugerido_id: number | null;
  tecnico_sugerido: string | null;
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
  conformidad_corregible_hasta?: string | null;
  historial?: BackendTicketHistory[];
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
interface BackendTicketAttachment {
  id: number;
  ticket_id: number;
  usuario_id: number;
  usuario: string;
  nombre_original: string;
  tipo_mime: string;
  tamano_bytes: number;
  fecha_creacion: string;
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
  REQUERIMIENTO: "Requerimiento",
  CONFIGURACION: "Configuración",
  MEJORA: "Mejora",
  SEGURIDAD: "Seguridad",
  RENDIMIENTO: "Rendimiento",
  DOCUMENTACION: "Documentación",
  BAJA: "Baja",
  MEDIA: "Media",
  ALTA: "Alta",
  CRITICA: "Crítica",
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
function mapBackendTicketHistory(item: BackendTicketHistory): TicketHistoryItem {
  return {
    id: String(item.id),
    ticketId: String(item.ticket_id),
    usuarioId: item.usuario_id === null ? null : String(item.usuario_id),
    usuario: item.usuario,
    tipoEventoCodigo: item.tipo_evento,
    tipoEvento: formatCatalogValue(item.tipo_evento) ?? item.tipo_evento,
    descripcion: item.descripcion,
    valorAnterior: item.valor_anterior,
    valorNuevo: item.valor_nuevo,
    fecha: item.fecha,
  };
}

function mapBackendTicketAttachment(item: BackendTicketAttachment): TicketAttachment {
  return {
    id: String(item.id),
    ticketId: String(item.ticket_id),
    userId: String(item.usuario_id),
    user: item.usuario,
    originalName: item.nombre_original,
    mimeType: item.tipo_mime,
    sizeBytes: item.tamano_bytes,
    createdAt: item.fecha_creacion,
  };
}

function sortByDateAsc<T extends { fecha: string }>(items: T[]) {
  return [...items].sort((left, right) => new Date(left.fecha).getTime() - new Date(right.fecha).getTime());
}
function mapBackendTicket(ticket: BackendTicket): TicketDetail {
  const tecnicoId = stringId(ticket.tecnico_asignado_id);
  const tecnico = ticket.tecnico?.trim() || null;

  return {
    id: String(ticket.id),
    codigo: ticket.codigo,
    esHistorico: ticket.es_historico,
    clienteId: String(ticket.cliente_id),
    cliente: ticket.cliente,
    usuarioCreadorId: String(ticket.usuario_creador_id),
    usuarioCreador: ticket.usuario_creador,
    sistemaId: String(ticket.sistema_id),
    sistema: ticket.sistema,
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
    tecnicoAsignadoId: tecnicoId,
    tecnico,
    tecnicoSugeridoId: stringId(ticket.tecnico_sugerido_id),
    tecnicoSugerido: ticket.tecnico_sugerido?.trim() || null,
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
    conformidadCorregibleHasta: ticket.conformidad_corregible_hasta ?? null,
    historial: sortByDateAsc((ticket.historial ?? []).map(mapBackendTicketHistory)),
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
  emitTicketsChanged();
  return mapBackendTicket(response.data);
}

export async function getTicketHistory(ticketId: string | number): Promise<TicketHistoryItem[]> {
  const response = await apiClient.get<BackendTicketHistory[]>(`/api/tickets/${ticketId}/historial`);
  return sortByDateAsc(response.data.map(mapBackendTicketHistory));
}

export async function getTicketAttachments(ticketId: string | number): Promise<TicketAttachment[]> {
  const response = await apiClient.get<BackendTicketAttachment[]>(`/api/tickets/${ticketId}/adjuntos`);
  return response.data.map(mapBackendTicketAttachment);
}

export async function uploadTicketAttachments(ticketId: string | number, files: File[]): Promise<TicketAttachment[]> {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));
  const response = await apiClient.post<BackendTicketAttachment[]>(`/api/tickets/${ticketId}/adjuntos`, formData);
  return response.data.map(mapBackendTicketAttachment);
}

export async function downloadTicketAttachment(ticketId: string | number, attachmentId: string | number): Promise<Blob> {
  const response = await apiClient.get(`/api/tickets/${ticketId}/adjuntos/${attachmentId}/download`, {
    responseType: "blob",
  });
  return response.data as Blob;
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
  emitTicketsChanged();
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
  emitTicketsChanged();
  return mapBackendTicket(response.data);
}

export async function confirmTicketClosure(id: string | number): Promise<TicketDetail> {
  const response = await apiClient.post<BackendTicket>(`/api/tickets/${id}/conformidad`);
  emitTicketsChanged();
  return mapBackendTicket(response.data);
}

export async function rejectTicketResolution(id: string | number, reason: string, correction = false): Promise<TicketDetail> {
  const action = correction ? "corregir-conformidad" : "no-conformidad";
  const response = await apiClient.post<BackendTicket>(`/api/tickets/${id}/${action}`, { motivo: reason });
  emitTicketsChanged();
  return mapBackendTicket(response.data);
}

export async function changeTicketStatusExceptionally(id: string | number, statusId: string | number): Promise<TicketDetail> {
  const response = await apiClient.post<BackendTicket>(`/api/tickets/${id}/estado-excepcional`, { estado_id: Number(statusId) });
  emitTicketsChanged();
  return mapBackendTicket(response.data);
}

export async function updateTicketClassification(id: string | number, categoryId: string | number): Promise<TicketDetail> {
  const response = await apiClient.patch<BackendTicket>(`/api/tickets/${id}/clasificacion`, {
    categoria_final_id: Number(categoryId),
  });
  emitTicketsChanged();
  return mapBackendTicket(response.data);
}

export async function updateTicketPriority(id: string | number, priorityId: string | number): Promise<TicketDetail> {
  const response = await apiClient.patch<BackendTicket>(`/api/tickets/${id}/prioridad`, {
    prioridad_final_id: Number(priorityId),
  });
  emitTicketsChanged();
  return mapBackendTicket(response.data);
}

export async function reviewTicketMlDecision(
  id: string | number,
  values: { categoryId: string; priorityId: string; technicianId: string },
): Promise<TicketDetail> {
  const response = await apiClient.post<BackendTicket>(`/api/tickets/${id}/revision-ml`, {
    categoria_final_id: Number(values.categoryId),
    prioridad_final_id: Number(values.priorityId),
    tecnico_asignado_id: Number(values.technicianId),
  });
  emitTicketsChanged();
  return mapBackendTicket(response.data);
}

interface BackendTicketMlReview {
  id: number;
  ticket_id: number;
  supervisor_id: number;
  supervisor_nombre: string;
  resultado: "VALIDADO" | "CORREGIDO";
  categoria_anterior_id: number | null;
  categoria_anterior_nombre: string | null;
  categoria_final_id: number;
  categoria_final_nombre: string;
  prioridad_anterior_id: number | null;
  prioridad_anterior_nombre: string | null;
  prioridad_final_id: number;
  prioridad_final_nombre: string;
  tecnico_anterior_id: number | null;
  tecnico_anterior_nombre: string | null;
  tecnico_final_id: number;
  tecnico_final_nombre: string;
  fecha: string;
}

export async function getTicketMlReviews(ticketId: string | number): Promise<TicketMlReviewItem[]> {
  const response = await apiClient.get<BackendTicketMlReview[]>(`/api/tickets/${ticketId}/revisiones-ml`);
  return response.data.map((item) => ({
    id: String(item.id), ticketId: String(item.ticket_id), supervisorId: String(item.supervisor_id),
    supervisorName: item.supervisor_nombre, result: item.resultado,
    categoryBeforeId: item.categoria_anterior_id === null ? null : String(item.categoria_anterior_id),
    categoryBeforeName: item.categoria_anterior_nombre,
    categoryAfterId: String(item.categoria_final_id), categoryAfterName: item.categoria_final_nombre,
    priorityBeforeId: item.prioridad_anterior_id === null ? null : String(item.prioridad_anterior_id),
    priorityBeforeName: item.prioridad_anterior_nombre,
    priorityAfterId: String(item.prioridad_final_id), priorityAfterName: item.prioridad_final_nombre,
    technicianBeforeId: item.tecnico_anterior_id === null ? null : String(item.tecnico_anterior_id),
    technicianBeforeName: item.tecnico_anterior_nombre,
    technicianAfterId: String(item.tecnico_final_id), technicianAfterName: item.tecnico_final_nombre,
    reviewedAt: item.fecha,
  }));
}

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
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  fecha_creacion: string;
  clientes: Array<{
    asociacion_id: number;
    cliente_id: number;
    cliente: string;
    activo: boolean;
  }>;
}

function mapBackendSystem(system: BackendSystem): ManagedSystem {
  return {
    id: String(system.id),
    nombre: system.nombre,
    descripcion: system.descripcion,
    activo: system.activo,
    fechaCreacion: system.fecha_creacion,
    clientes: system.clientes.map((client) => ({
      associationId: String(client.asociacion_id),
      clientId: String(client.cliente_id),
      client: client.cliente,
      active: client.activo,
    })),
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

interface BackendClientSystemAssociation {
  id: number;
  cliente_id: number;
  cliente: string;
  sistema_id: number;
  sistema: string;
  activo: boolean;
  fecha_creacion: string;
}

function mapBackendClientSystemAssociation(item: BackendClientSystemAssociation): ClientSystemAssociation {
  return {
    id: String(item.id),
    clientId: String(item.cliente_id),
    client: item.cliente,
    systemId: String(item.sistema_id),
    system: item.sistema,
    active: item.activo,
    createdAt: item.fecha_creacion,
  };
}

export async function getClientSystemAssociations(filters: { clientId?: string; systemId?: string } = {}): Promise<ClientSystemAssociation[]> {
  const response = await apiClient.get<BackendClientSystemAssociation[]>("/api/cliente-sistemas", {
    params: {
      cliente_id: filters.clientId || undefined,
      sistema_id: filters.systemId || undefined,
    },
  });
  return response.data.map(mapBackendClientSystemAssociation);
}

export async function createClientSystemAssociation(payload: ClientSystemAssociationCreatePayload): Promise<ClientSystemAssociation> {
  const response = await apiClient.post<BackendClientSystemAssociation>("/api/cliente-sistemas", payload);
  return mapBackendClientSystemAssociation(response.data);
}

export async function updateClientSystemAssociation(id: string | number, active: boolean): Promise<ClientSystemAssociation> {
  const response = await apiClient.patch<BackendClientSystemAssociation>(`/api/cliente-sistemas/${id}`, { activo: active });
  return mapBackendClientSystemAssociation(response.data);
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
export const ticketsChangedEvent = "herlles-tickets-changed";

export function emitTicketsChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ticketsChangedEvent));
    emitNotificationsChanged();
  }
}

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
  supervisor: "/api/dashboard/supervisor",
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
    activos: data.activos ?? data.pendientes + data.asignados + data.enProceso,
    ticketsAsignados: data.ticketsAsignados ?? data.totalTickets,
    pendientes: data.pendientes,
    asignados: data.asignados,
    enProceso: data.enProceso,
    resueltos: data.resueltos,
    cerrados: data.cerrados,
    criticos: data.criticos,
    altaOCritica: data.altaOCritica ?? data.criticos,
    sinAsignar: data.sinAsignar ?? 0,
    tecnicosConCarga: data.tecnicosConCarga ?? 0,
    clientesActivos: data.clientesActivos ?? 0,
    sistemasActivos: data.sistemasActivos ?? 0,
    tecnicosActivos: data.tecnicosActivos ?? 0,
    byStatus: metricItemsToRecord(data.ticketsPorEstado),
    byCategory: metricItemsToRecord(data.ticketsPorCategoria),
    byPriority: metricItemsToRecord(data.ticketsPorPrioridad),
    byClient: metricItemsToRecord(data.ticketsPorCliente),
    bySystem: metricItemsToRecord(data.ticketsPorSistema),
    byTechnician: metricItemsToRecord(data.ticketsPorTecnico),
    byMonth: metricItemsToRecord(data.ticketsPorMes, false),
    evolution: data.evolucion ?? [],
    technicianLoad: data.cargaTecnicos ?? [],
    tiempoPromedioClasificacion: data.tiempoPromedioClasificacion,
    tiempoPromedioAsignacion: data.tiempoPromedioAsignacion,
    tiempoPromedioResolucion: data.tiempoPromedioResolucion,
    clasificacionPromedio: formatDurationMinutes(data.tiempoPromedioClasificacion.promedioMinutos),
    asignacionPromedio: formatDurationMinutes(data.tiempoPromedioAsignacion.promedioMinutos),
    resolucionPromedio: formatDurationMinutes(data.tiempoPromedioResolucion.promedioMinutos),
    ticketsRecientes: data.ticketsRecientes.map(mapBackendTicket),
    ticketsCriticos: data.ticketsCriticos.map(mapBackendTicket),
    ticketsAtencion: (data.ticketsAtencion ?? []).map(mapBackendTicket),
    mlCategoriaAccuracyPreparado: data.mlCategoriaAccuracyPreparado,
  };
}

interface BackendOperationalReport {
  resumen: {
    ticketsCreados: number;
    ticketsActivos: number;
    ticketsResueltos: number;
    ticketsCerrados: number;
    tiempoPromedioResolucion: DashboardStats["tiempoPromedioResolucion"];
    ratioResolucion: { porcentaje: number | null; resueltos: number; total: number };
  };
  ticketsPorEstado: DashboardMetricItem[];
  ticketsPorPrioridad: DashboardMetricItem[];
  ticketsPorCategoria: DashboardMetricItem[];
  ticketsPorSistema: DashboardMetricItem[];
  ticketsPorCliente: DashboardMetricItem[];
  ticketsPorTecnico: DashboardMetricItem[];
  evolucion: Array<{ periodo: string; creados: number; resueltos: number }>;
  items: BackendTicket[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
}

export async function getOperationalReport(filters: ReportFilters = {}): Promise<OperationalReport> {
  const response = await apiClient.get<BackendOperationalReport>("/api/reportes", {
    params: {
      date_from: filters.dateFrom || undefined,
      date_to: filters.dateTo || undefined,
      estado_id: filters.statusId || undefined,
      prioridad_id: filters.priorityId || undefined,
      categoria_id: filters.categoryId || undefined,
      sistema_id: filters.systemId || undefined,
      cliente_id: filters.clientId || undefined,
      tecnico_id: filters.technicianId || undefined,
      page: filters.page ?? 1,
      page_size: filters.pageSize ?? 10,
      sort_by: filters.sortBy ?? "fecha_creacion",
      sort_direction: filters.sortDirection ?? "desc",
    },
  });
  const data = response.data;
  return {
    summary: {
      created: data.resumen.ticketsCreados,
      active: data.resumen.ticketsActivos,
      resolved: data.resumen.ticketsResueltos,
      closed: data.resumen.ticketsCerrados,
      averageResolution: data.resumen.tiempoPromedioResolucion,
      resolutionRatio: {
        percentage: data.resumen.ratioResolucion.porcentaje,
        resolved: data.resumen.ratioResolucion.resueltos,
        total: data.resumen.ratioResolucion.total,
      },
    },
    byStatus: data.ticketsPorEstado,
    byPriority: data.ticketsPorPrioridad,
    byCategory: data.ticketsPorCategoria,
    bySystem: data.ticketsPorSistema,
    byClient: data.ticketsPorCliente,
    byTechnician: data.ticketsPorTecnico,
    evolution: data.evolucion.map((item) => ({ period: item.periodo, created: item.creados, resolved: item.resueltos })),
    items: data.items.map(mapBackendTicket),
    total: data.total,
    page: data.page,
    pageSize: data.page_size,
    pages: data.pages,
  };
}
export const statusOptions: TicketStatus[] = ["Pendiente", "Asignado", "En proceso", "Resuelto", "Cerrado"];
export const priorityOptions: TicketPriority[] = ["Crítica", "Alta", "Media", "Baja"];
export const categoryOptions: TicketCategory[] = [
  "Error",
  "Requerimiento",
  "Configuración",
  "Mejora",
  "Seguridad",
  "Rendimiento",
  "Documentación",
];
