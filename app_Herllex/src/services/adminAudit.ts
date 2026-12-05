import { apiClient } from "./httpClient";

export type AuditResource = "USUARIO" | "CLIENTE" | "SISTEMA" | "CLIENTE_SISTEMA";

export interface AdminAuditEntry {
  id: number;
  actor_id: number;
  actor_nombre: string;
  accion: string;
  recurso: AuditResource;
  recurso_id: number;
  antes: Record<string, string | number | boolean | null> | null;
  despues: Record<string, string | number | boolean | null> | null;
  fecha: string;
}

export interface AdminAuditPage {
  items: AdminAuditEntry[];
  total: number;
  page: number;
  page_size: number;
}

export async function getAdminAudit(page: number, resource: AuditResource | "", pageSize = 10, signal?: AbortSignal): Promise<AdminAuditPage> {
  const response = await apiClient.get<AdminAuditPage>("/api/auditoria", {
    params: { page, page_size: pageSize, ...(resource ? { recurso: resource } : {}) },
    signal,
  });
  return response.data;
}
