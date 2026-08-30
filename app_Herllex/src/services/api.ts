import axios from "axios";
import { mockClients } from "../data/mockClients";
import { mockNotifications } from "../data/mockNotifications";
import { mockSystems } from "../data/mockSystems";
import { mockTickets } from "../data/mockTickets";
import { mockTechnicians, mockUsers } from "../data/mockUsers";
import type { Client } from "../types/client";
import type { Notification as AppNotification, NotificationType } from "../types/notification";
import type { ManagedSystem } from "../types/system";
import type {
  CreateTicketPayload,
  Ticket,
  TicketCategory,
  TicketMessage,
  TicketPriority,
  TicketStatus,
  UpdateTicketPayload,
} from "../types/ticket";
import type { LoginCredentials, User, UserRole } from "../types/user";
import { countBy } from "../utils/formatters";

export const apiClient = axios.create({
  baseURL: "/api",
  headers: {
    "Content-Type": "application/json",
  },
});

let ticketsStore: Ticket[] = [...mockTickets];
let clientsStore: Client[] = [...mockClients];
let systemsStore: ManagedSystem[] = [...mockSystems];
let notificationsStore: AppNotification[] = [...mockNotifications];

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

const sanitizeUser = ({ contrasena: _contrasena, ...user }: User & { contrasena: string }): User => user;

const addNotification = (
  usuarioId: string,
  titulo: string,
  mensaje: string,
  tipo: NotificationType,
  ticketId: string,
) => {
  notificationsStore = [
    {
      id: `not-${String(notificationsStore.length + 1).padStart(3, "0")}`,
      usuarioId,
      titulo,
      mensaje,
      tipo,
      ticketId,
      leida: false,
      fecha: nowString(),
    },
    ...notificationsStore,
  ];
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

export async function login(credentials: LoginCredentials): Promise<User> {
  const user = mockUsers.find(
    (item) => item.correo === credentials.correo && item.contrasena === credentials.contrasena,
  );

  if (!user) {
    return new Promise((_, reject) => {
      window.setTimeout(() => reject(new Error("Credenciales incorrectas")), 380);
    });
  }

  return delay(sanitizeUser(user));
}

export async function getTickets(): Promise<Ticket[]> {
  return delay([...ticketsStore]);
}

export async function getTicketById(id: string): Promise<Ticket | undefined> {
  const ticket = ticketsStore.find((item) => item.id === id || item.codigo === id);
  return delay(ticket ? { ...ticket } : undefined);
}

export async function createTicket(payload: CreateTicketPayload): Promise<Ticket> {
  const nextNumber = ticketsStore.length + 1;
  const code = `INC-2026-${String(nextNumber).padStart(3, "0")}`;
  const createdAt = nowString();
  const system = systemsStore.find((item) => item.nombre === payload.sistema);
  const { fecha, hora } = splitDateTime(createdAt);
  const ticket: Ticket = {
    id: `ticket-${String(nextNumber).padStart(3, "0")}`,
    codigo: code,
    cliente: "Mariana Salazar",
    clienteId: "cli-01",
    sistemaId: system?.id ?? "sis-01",
    sistema: payload.sistema,
    modulo: payload.modulo,
    titulo: payload.titulo,
    descripcion: payload.descripcion,
    categoriaPredicha: "Error",
    categoriaFinal: "Error",
    confianzaClasificacion: 92,
    prioridadSugerida: "Alta",
    prioridadFinal: "Alta",
    areaSugerida: "Backend",
    responsable: "Por asignar",
    responsableId: "",
    estado: "Pendiente",
    fechaCreacion: createdAt,
    fechaClasificacion: createdAt,
    fechaAsignacion: null,
    fechaPrimeraRespuesta: null,
    fechaResolucion: null,
    fechaCierre: null,
    fechaUltimaActualizacion: createdAt,
    historial: [
      { id: `${code}-h1`, fecha, hora, usuario: "Mariana Salazar", accion: "Ticket registrado" },
      { id: `${code}-h2`, fecha, hora, usuario: "Sistema", accion: "Clasificacion automatica realizada" },
    ],
    mensajes: [
      {
        id: `${code}-m1`,
        autor: "Mariana Salazar",
        rol: "Cliente",
        mensaje: payload.descripcion,
        fecha,
        hora,
      },
    ],
    archivosAdjuntos: [],
    mes: "Agosto",
  };

  ticketsStore = [ticket, ...ticketsStore];
  addNotification("usr-admin-01", "Ticket creado", `Se registro ${ticket.codigo}.`, "ticket_creado", ticket.id);
  return delay(ticket, 700);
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

    if (wasAssigned && payload.responsableId) {
      addNotification(
        payload.responsableId,
        "Nueva incidencia asignada",
        `Se te asigno el ticket ${ticket.codigo}.`,
        "ticket_asignado",
        ticket.id,
      );
    }

    if (statusChanged) {
      const notificationType =
        payload.estado === "En proceso"
          ? "ticket_en_proceso"
          : payload.estado === "Resuelto"
            ? "ticket_resuelto"
            : payload.estado === "Cerrado"
              ? "ticket_cerrado"
              : "ticket_actualizado";
      addNotification(
        ticket.clienteId === "cli-01" ? "usr-cliente-01" : ticket.clienteId,
        "Ticket actualizado",
        `${ticket.codigo} cambio a ${payload.estado}.`,
        notificationType,
        ticket.id,
      );
    }

    return updated;
  });

  return delay(updated, 520);
}

export async function assignTicket(id: string, technicianId: string): Promise<Ticket | undefined> {
  const technician = mockTechnicians.find((item) => item.id === technicianId);
  if (!technician) return delay(undefined);

  return updateTicket(id, {
    responsableId: technician.id,
    responsable: technician.nombre,
    estado: "Asignado",
  });
}

export async function updateTicketStatus(
  id: string,
  estado: TicketStatus,
  solucion?: string,
): Promise<Ticket | undefined> {
  return updateTicket(id, { estado, solucion });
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

    if (!payload.interno && payload.rol === "Tecnico") {
      addNotification("usr-cliente-01", "Nueva respuesta", `El tecnico respondio a ${ticket.codigo}.`, "nueva_respuesta", ticket.id);
    }

    if (!payload.interno && payload.rol === "Cliente" && ticket.responsableId) {
      addNotification(ticket.responsableId, "Nueva respuesta", `El cliente respondio en ${ticket.codigo}.`, "nueva_respuesta", ticket.id);
    }

    return updated;
  });

  return delay(updated, 360);
}

export const addTicketComment = sendTicketMessage;

export async function getClients(): Promise<Client[]> {
  return delay([...clientsStore]);
}

export async function createClient(client: Omit<Client, "id" | "ticketsAbiertos" | "estado">): Promise<Client> {
  const created: Client = {
    ...client,
    id: `cli-${String(clientsStore.length + 1).padStart(2, "0")}`,
    ticketsAbiertos: 0,
    estado: "Activo",
  };
  clientsStore = [created, ...clientsStore];
  return delay(created, 500);
}

export async function getSystems(): Promise<ManagedSystem[]> {
  return delay([...systemsStore]);
}

export async function createSystem(system: Omit<ManagedSystem, "id" | "incidencias" | "estado">): Promise<ManagedSystem> {
  const created: ManagedSystem = {
    ...system,
    id: `sis-${String(systemsStore.length + 1).padStart(2, "0")}`,
    incidencias: 0,
    estado: "Operativo",
  };
  systemsStore = [created, ...systemsStore];
  return delay(created, 500);
}

export async function getTechnicians(): Promise<User[]> {
  return delay([...mockTechnicians]);
}

export async function getNotifications(usuarioId: string): Promise<AppNotification[]> {
  return delay(notificationsStore.filter((notification) => notification.usuarioId === usuarioId));
}

export async function markNotificationAsRead(usuarioId: string, notificationId: string): Promise<AppNotification[]> {
  notificationsStore = notificationsStore.map((notification) =>
    notification.usuarioId === usuarioId && notification.id === notificationId
      ? { ...notification, leida: true }
      : notification,
  );
  return getNotifications(usuarioId);
}

export async function markAllNotificationsAsRead(usuarioId: string): Promise<AppNotification[]> {
  notificationsStore = notificationsStore.map((notification) =>
    notification.usuarioId === usuarioId ? { ...notification, leida: true } : notification,
  );
  return getNotifications(usuarioId);
}

export async function getDashboardStats(role: UserRole, scopeId = "cli-01") {
  const scopedTickets =
    role === "cliente"
      ? ticketsStore.filter((ticket) => ticket.clienteId === scopeId)
      : role === "tecnico"
        ? ticketsStore.filter((ticket) => ticket.responsableId === scopeId)
        : ticketsStore;
  const byStatus = countBy(scopedTickets, "estado");
  const byCategory = countBy(scopedTickets, "categoriaFinal");
  const byPriority = countBy(scopedTickets, "prioridadFinal");
  const bySystem = countBy(scopedTickets, "sistema");
  const byClient = countBy(scopedTickets, "cliente");
  const byMonth = countBy(scopedTickets, "mes");
  const byTechnician = countBy(scopedTickets, "responsable");

  return delay({
    total: scopedTickets.length,
    pendientes: byStatus.Pendiente ?? 0,
    asignados: byStatus.Asignado ?? 0,
    enProceso: byStatus["En proceso"] ?? 0,
    resueltos: byStatus.Resuelto ?? 0,
    cerrados: byStatus.Cerrado ?? 0,
    criticos: scopedTickets.filter((ticket) => ticket.prioridadFinal === "Critica").length,
    primeraRespuestaPromedio: "34 min",
    registroPromedio: "2 min",
    clasificacionPromedio: "4 min",
    asignacionPromedio: "9 min",
    resolucionPromedio: "18 h",
    byStatus,
    byCategory: byCategory as Record<TicketCategory, number>,
    byPriority: byPriority as Record<TicketPriority, number>,
    bySystem,
    byClient,
    byMonth,
    byTechnician,
    classificationPerformance: {
      accuracy: 86,
      precision: 84,
      recall: 82,
      f1Score: 83,
    },
  });
}

export const statusOptions: TicketStatus[] = ["Pendiente", "Asignado", "En proceso", "Resuelto", "Cerrado"];
export const priorityOptions: TicketPriority[] = ["Critica", "Alta", "Media", "Baja"];
export const categoryOptions: TicketCategory[] = ["Error", "Consulta", "Requerimiento", "Configuracion"];
