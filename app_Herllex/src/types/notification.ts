export interface Notification {
  id: string;
  usuarioId: string;
  ticketId: string | null;
  tipo: string;
  titulo: string;
  mensaje: string;
  leida: boolean;
  fechaCreacion: string;
  fechaLectura: string | null;
}