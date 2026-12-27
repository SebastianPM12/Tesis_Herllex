from datetime import date, timedelta
import math

from sqlalchemy.orm import Session

from app.domain.tickets.policies import ensure_can_read_ticket as ensure_domain_can_read_ticket
from app.domain.users.roles import RoleName
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.ticket_history import TicketHistory
from app.infrastructure.database.models.user import User
from app.application.exceptions import (
    ResourceNotFoundError,
    ValidationInputError,
)
from app.infrastructure.database.repositories.ticket_repository import TicketRepository
from app.infrastructure.services.auth_service import ROLE_CLIENTE, ROLE_TECNICO, role_name, user_full_name


EVENT_TICKET_CREATED = "TICKET_CREADO"
EVENT_STATUS_CHANGE = "CAMBIO_ESTADO"
EVENT_RESOLVED = "TICKET_RESUELTO"
EVENT_CLOSED = "TICKET_CERRADO"
EVENT_FIRST_RESPONSE = "PRIMERA_RESPUESTA"

CLIENT_VISIBLE_HISTORY_EVENTS = {
    "IMPORTACION_PRETEST",
    EVENT_TICKET_CREATED,
    EVENT_STATUS_CHANGE,
    EVENT_RESOLVED,
    EVENT_CLOSED,
    EVENT_FIRST_RESPONSE,
    "CLIENTE_NO_CONFORME",
    "ADMIN_NO_CONFORME",
    "CONFORMIDAD_CORREGIDA",
    "SOLUCION_REGISTRADA",
    "CIERRE_AUTOMATICO",
}


class TicketService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.tickets = TicketRepository(db)

    def get_ticket_or_404(self, ticket_id: int) -> Ticket:
        ticket = self.tickets.get_by_id(ticket_id)
        if ticket is None:
            raise ResourceNotFoundError("Ticket no encontrado.")
        return ticket

    def ensure_can_read_ticket(self, user: User, ticket: Ticket) -> None:
        ensure_domain_can_read_ticket(
            actor_role=RoleName(role_name(user)),
            actor_id=user.id,
            actor_client_id=user.cliente_id,
            ticket_client_id=ticket.cliente_id,
            creator_id=ticket.usuario_creador_id,
            assigned_technician_id=ticket.tecnico_asignado_id,
        )

    def list_tickets(
        self,
        current_user: User,
        page: int = 1,
        page_size: int = 10,
        estado: str | None = None,
        prioridad: str | None = None,
        categoria: str | None = None,
        cliente: str | None = None,
        sistema: str | None = None,
        tecnico: str | None = None,
        fecha: str | None = None,
        texto: str | None = None,
    ) -> tuple[list[Ticket], int]:
        page = max(page, 1)
        page_size = min(max(page_size, 1), 100)
        scope_client_id = current_user.cliente_id if role_name(current_user) == ROLE_CLIENTE else None
        technician_id = current_user.id if role_name(current_user) == ROLE_TECNICO else None
        parsed_date: date | None = None
        if fecha:
            try:
                parsed_date = date.fromisoformat(fecha)
            except ValueError:
                raise ValidationInputError("La fecha debe tener formato YYYY-MM-DD.") from None
        return self.tickets.get_filtered_tickets(
            page=page,
            page_size=page_size,
            scope_client_id=scope_client_id,
            technician_id=technician_id,
            estado=estado,
            prioridad=prioridad,
            categoria=categoria,
            cliente=cliente,
            sistema=sistema,
            tecnico=tecnico,
            fecha=parsed_date,
            texto=texto,
        )

    def get_ticket_detail(self, ticket_id: int, current_user: User) -> dict:
        ticket = self.get_ticket_or_404(ticket_id)
        self.ensure_can_read_ticket(current_user, ticket)
        return serialize_ticket(ticket, include_history=True, current_user=current_user)

    def list_ticket_history(self, ticket_id: int, current_user: User) -> list[dict]:
        ticket = self.get_ticket_or_404(ticket_id)
        self.ensure_can_read_ticket(current_user, ticket)
        return [serialize_history(item) for item in visible_history_items(ticket, current_user)]

def visible_history_items(ticket: Ticket, current_user: User | None) -> list[TicketHistory]:
    items = sorted(ticket.historial, key=lambda item: item.fecha)
    if current_user is not None and role_name(current_user) == ROLE_CLIENTE:
        return [item for item in items if item.tipo_evento in CLIENT_VISIBLE_HISTORY_EVENTS]
    return items

def serialize_history(history: TicketHistory) -> dict:
    return {
        "id": history.id,
        "ticket_id": history.ticket_id,
        "usuario_id": history.usuario_id,
        "usuario": user_full_name(history.usuario) if history.usuario else None,
        "tipo_evento": history.tipo_evento,
        "descripcion": history.descripcion,
        "valor_anterior": history.valor_anterior,
        "valor_nuevo": history.valor_nuevo,
        "fecha": history.fecha,
    }


def serialize_ticket(
    ticket: Ticket,
    include_history: bool = False,
    current_user: User | None = None,
) -> dict:
    data = {
        "id": ticket.id,
        "codigo": ticket.codigo,
        "cliente_id": ticket.cliente_id,
        "cliente": ticket.cliente.razon_social,
        "usuario_creador_id": ticket.usuario_creador_id,
        "usuario_creador": user_full_name(ticket.usuario_creador),
        "sistema_id": ticket.sistema_id,
        "sistema": ticket.sistema.nombre,
        "titulo": ticket.titulo,
        "descripcion": ticket.descripcion,
        "es_historico": ticket.es_historico,
        "categoria_predicha_id": ticket.categoria_predicha_id,
        "categoria_predicha": ticket.categoria_predicha.nombre if ticket.categoria_predicha else None,
        "categoria_final_id": ticket.categoria_final_id,
        "categoria_final": ticket.categoria_final.nombre if ticket.categoria_final else None,
        "confianza_clasificacion": ticket.confianza_clasificacion,
        "prioridad_sugerida_id": ticket.prioridad_sugerida_id,
        "prioridad_sugerida": ticket.prioridad_sugerida.nombre if ticket.prioridad_sugerida else None,
        "prioridad_final_id": ticket.prioridad_final_id,
        "prioridad_final": ticket.prioridad_final.nombre if ticket.prioridad_final else None,
        "tecnico_asignado_id": ticket.tecnico_asignado_id,
        "tecnico": user_full_name(ticket.tecnico) if ticket.tecnico else None,
        "tecnico_sugerido_id": ticket.tecnico_sugerido_id,
        "tecnico_sugerido": user_full_name(ticket.tecnico_sugerido) if ticket.tecnico_sugerido else None,
        "estado_id": ticket.estado_id,
        "estado": ticket.estado.nombre,
        "solucion": ticket.solucion,
        "fecha_creacion": ticket.fecha_creacion,
        "fecha_clasificacion": ticket.fecha_clasificacion,
        "fecha_asignacion": ticket.fecha_asignacion,
        "fecha_primera_respuesta": ticket.fecha_primera_respuesta,
        "fecha_resolucion": ticket.fecha_resolucion,
        "fecha_cierre": ticket.fecha_cierre,
        "fecha_actualizacion": ticket.fecha_actualizacion,
    }
    if include_history:
        data["historial"] = [serialize_history(item) for item in visible_history_items(ticket, current_user)]
        latest = max(ticket.decisiones, key=lambda item: (item.fecha, item.id), default=None)
        data["conformidad_corregible_hasta"] = (
            latest.fecha + timedelta(hours=24)
            if ticket.estado.nombre == "CERRADO" and latest and latest.decision == "CONFORME" and ticket.fecha_cierre == latest.fecha
            and current_user and role_name(current_user) in {ROLE_CLIENTE, RoleName.ADMINISTRADOR.value} and latest.usuario_id == current_user.id else None
        )
    return data


def build_paginated_response(tickets: list[Ticket], total: int, page: int, page_size: int) -> dict:
    return {
        "items": [serialize_ticket(ticket) for ticket in tickets],
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": math.ceil(total / page_size) if total else 0,
    }
