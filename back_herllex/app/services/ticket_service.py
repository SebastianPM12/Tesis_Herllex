from datetime import date
import math

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.time import utc_now
from app.models.module import Module
from app.models.system import System
from app.models.ticket import Ticket
from app.models.ticket_history import TicketHistory
from app.models.ticket_message import TicketMessage
from app.models.ticket_status import TicketStatus
from app.models.user import User
from app.core.exceptions import (
    BusinessRuleError,
    ConflictError,
    ConfigurationError,
    PermissionDeniedError,
    ResourceNotFoundError,
    ValidationInputError,
)
from app.repositories.module_repository import ModuleRepository
from app.repositories.system_repository import SystemRepository
from app.repositories.ticket_message_repository import TicketMessageRepository
from app.repositories.ticket_repository import TicketRepository
from app.repositories.user_repository import UserRepository
from app.schemas.ticket import (
    TicketAssignmentUpdate,
    TicketClassificationUpdate,
    TicketCreate,
    TicketPriorityUpdate,
    TicketStatusUpdate,
)
from app.schemas.ticket_message import TicketMessageCreate
from app.services.auth_service import ROLE_ADMIN, ROLE_CLIENTE, ROLE_TECNICO, role_name, user_full_name
from app.services.notification_service import NotificationService
from app.services.ticket_history_service import TicketHistoryService


EVENT_TICKET_CREATED = "TICKET_CREADO"
EVENT_ASSIGNMENT = "ASIGNACION_TECNICO"
EVENT_STATUS_CHANGE = "CAMBIO_ESTADO"
EVENT_RESOLVED = "TICKET_RESUELTO"
EVENT_CLOSED = "TICKET_CERRADO"
EVENT_SOLUTION_RECORDED = "SOLUCION_REGISTRADA"
EVENT_CLASSIFICATION_VALIDATED = "CLASIFICACION_VALIDADA"
EVENT_PRIORITY_CHANGE = "CAMBIO_PRIORIDAD"
EVENT_FIRST_RESPONSE = "PRIMERA_RESPUESTA"

STATUS_PENDING = "PENDIENTE"
STATUS_ASSIGNED = "ASIGNADO"
STATUS_IN_PROGRESS = "EN_PROCESO"
STATUS_RESOLVED = "RESUELTO"
STATUS_CLOSED = "CERRADO"

ADMIN_ALLOWED_STATUS_TRANSITIONS = {
    STATUS_PENDING: {STATUS_ASSIGNED},
    STATUS_ASSIGNED: {STATUS_PENDING, STATUS_IN_PROGRESS},
    STATUS_IN_PROGRESS: {STATUS_ASSIGNED, STATUS_RESOLVED},
    STATUS_RESOLVED: {STATUS_IN_PROGRESS, STATUS_CLOSED},
    STATUS_CLOSED: set(),
}

TECHNICIAN_ALLOWED_STATUS_TRANSITIONS = {
    STATUS_PENDING: set(),
    STATUS_ASSIGNED: {STATUS_IN_PROGRESS},
    STATUS_IN_PROGRESS: {STATUS_RESOLVED},
    STATUS_RESOLVED: set(),
    STATUS_CLOSED: set(),
}

CLIENT_VISIBLE_HISTORY_EVENTS = {
    EVENT_TICKET_CREATED,
    EVENT_STATUS_CHANGE,
    EVENT_RESOLVED,
    EVENT_CLOSED,
    EVENT_FIRST_RESPONSE,
}


class TicketService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.tickets = TicketRepository(db)
        self.messages = TicketMessageRepository(db)
        self.modules = ModuleRepository(db)
        self.systems = SystemRepository(db)
        self.users = UserRepository(db)
        self.history = TicketHistoryService(db)
        self.notifications = NotificationService(db)

    def get_required_status(self, name: str) -> TicketStatus:
        status_row = self.tickets.catalogs.get_status_by_name(name)
        if status_row is None:
            raise ConfigurationError(f"Estado {name} no configurado.")
        return status_row

    def get_ticket_or_404(self, ticket_id: int) -> Ticket:
        ticket = self.tickets.get_by_id(ticket_id)
        if ticket is None:
            raise ResourceNotFoundError("Ticket no encontrado.")
        return ticket

    def ensure_can_read_ticket(self, user: User, ticket: Ticket) -> None:
        current_role = role_name(user)
        if current_role == ROLE_ADMIN:
            return
        if current_role == ROLE_CLIENTE and ticket.usuario_creador_id == user.id:
            return
        if current_role == ROLE_TECNICO and ticket.tecnico_asignado_id == user.id:
            return
        raise PermissionDeniedError("No tienes permiso para consultar este ticket.")

    def ensure_can_manage_ticket(self, user: User, ticket: Ticket) -> None:
        current_role = role_name(user)
        if current_role == ROLE_ADMIN:
            return
        if current_role == ROLE_TECNICO and ticket.tecnico_asignado_id == user.id:
            return
        raise PermissionDeniedError("No tienes permiso para modificar este ticket.")

    def generate_ticket_code(self) -> str:
        year = utc_now().year
        self.tickets.lock_code_sequence(year)
        prefix = f"INC-{year}-"
        last_code = self.tickets.get_last_code_for_year(year)
        next_number = 1
        if last_code:
            try:
                next_number = int(last_code.split("-")[-1]) + 1
            except ValueError:
                next_number = 1
        return f"{prefix}{next_number:04d}"

    def create_ticket(self, payload: TicketCreate, current_user: User) -> Ticket:
        if role_name(current_user) != ROLE_CLIENTE:
            raise PermissionDeniedError("Solo los usuarios cliente pueden crear tickets.")
        if current_user.cliente_id is None:
            raise BusinessRuleError("El usuario cliente no tiene empresa asociada.")

        system = self.systems.get_by_id(payload.sistema_id)
        if system is None or system.cliente_id != current_user.cliente_id:
            raise ResourceNotFoundError("Sistema no encontrado para este cliente.")

        module = self.modules.get_by_id(payload.modulo_id)
        if module is None or module.sistema_id != system.id:
            raise ResourceNotFoundError("Modulo no encontrado para este sistema.")

        ticket = self._build_pending_ticket(payload, current_user, system, module)
        try:
            self.tickets.add(ticket)
            self.history.add_history(
                ticket,
                current_user,
                EVENT_TICKET_CREATED,
                f"Ticket {ticket.codigo} creado por el cliente.",
            )
            self._notify_active_admins_about_new_ticket(ticket, current_user)
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise BusinessRuleError("No se pudo generar un codigo unico para el ticket. Intenta nuevamente.") from exc
        except Exception:
            self.db.rollback()
            raise

        self.tickets.refresh(ticket)
        return ticket

    def _notify_active_admins_about_new_ticket(self, ticket: Ticket, current_user: User) -> None:
        for admin in self.users.list_users(rol=ROLE_ADMIN, activo=True):
            if admin.id == current_user.id:
                continue
            self.notifications.create_notification(
                admin.id,
                EVENT_TICKET_CREATED,
                "Nuevo ticket creado",
                f"Se registro el ticket {ticket.codigo}.",
                ticket.id,
            )
    def _build_pending_ticket(self, payload: TicketCreate, current_user: User, system: System, module: Module) -> Ticket:
        pending_status = self.get_required_status("PENDIENTE")
        now = utc_now()
        return Ticket(
            codigo=self.generate_ticket_code(),
            cliente_id=current_user.cliente_id,
            usuario_creador_id=current_user.id,
            sistema_id=system.id,
            modulo_id=module.id,
            titulo=payload.titulo,
            descripcion=payload.descripcion,
            estado_id=pending_status.id,
            fecha_creacion=now,
            fecha_actualizacion=now,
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
        creator_id = current_user.id if role_name(current_user) == ROLE_CLIENTE else None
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
            creator_id=creator_id,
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
        return serialize_ticket(ticket, include_history=True, include_messages=True, current_user=current_user)

    def assign_ticket(self, ticket_id: int, payload: TicketAssignmentUpdate, current_user: User) -> Ticket:
        ticket = self.get_ticket_or_404(ticket_id)
        technician = self.users.get_by_id(payload.tecnico_asignado_id)
        if technician is None or role_name(technician) != ROLE_TECNICO or not technician.activo:
            raise BusinessRuleError("Solo se puede asignar un usuario tecnico activo.")

        current_status = ticket.estado.nombre
        if current_status == STATUS_CLOSED:
            raise ConflictError("No se puede asignar tecnico a un ticket CERRADO.")

        assigned_status = self.get_required_status(STATUS_ASSIGNED)
        old_technician = user_full_name(ticket.tecnico) if ticket.tecnico else None
        new_technician = user_full_name(technician)
        same_technician = ticket.tecnico_asignado_id == technician.id
        should_mark_assigned = current_status == STATUS_PENDING

        if same_technician and not should_mark_assigned:
            return ticket

        now = utc_now()
        ticket.tecnico_asignado_id = technician.id
        ticket.fecha_asignacion = now
        ticket.fecha_actualizacion = now
        if should_mark_assigned:
            ticket.estado_id = assigned_status.id

        action = "Ticket asignado" if old_technician is None else "Ticket reasignado"
        description = f"{action} a {new_technician}."
        try:
            self.history.add_history(
                ticket,
                current_user,
                EVENT_ASSIGNMENT,
                description,
                old_technician,
                new_technician,
            )
            self.notifications.create_notification(
                technician.id,
                "TICKET_ASIGNADO",
                "Nueva incidencia asignada",
                f"Se te asigno el ticket {ticket.codigo}.",
                ticket.id,
            )
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.tickets.refresh(ticket)
        return ticket

    def allowed_status_transitions_for(self, user: User) -> dict[str, set[str]]:
        if role_name(user) == ROLE_ADMIN:
            return ADMIN_ALLOWED_STATUS_TRANSITIONS
        return TECHNICIAN_ALLOWED_STATUS_TRANSITIONS

    def validate_status_transition(self, ticket: Ticket, status_row: TicketStatus, current_user: User) -> None:
        old_status = ticket.estado.nombre
        new_status = status_row.nombre
        if old_status == new_status:
            return

        allowed_transitions = self.allowed_status_transitions_for(current_user)
        allowed_next_states = allowed_transitions.get(old_status, set())
        if new_status not in allowed_next_states:
            raise ConflictError(f"No se puede cambiar el ticket de {old_status} a {new_status}.")

        if new_status in {STATUS_ASSIGNED, STATUS_IN_PROGRESS, STATUS_RESOLVED} and ticket.tecnico_asignado_id is None:
            raise ConflictError(f"No se puede cambiar el ticket a {new_status} sin tecnico asignado.")

    def _normalize_existing_solution(self, solution: str | None) -> str | None:
        if solution is None:
            return None
        solution_text = solution.strip()
        return solution_text or None

    def _normalize_solution_payload(self, solution: str) -> str:
        solution_text = solution.strip()
        if not solution_text:
            raise ValidationInputError("La solucion no puede estar vacia.")
        return solution_text

    def update_ticket_status(self, ticket_id: int, payload: TicketStatusUpdate, current_user: User) -> Ticket:
        ticket = self.get_ticket_or_404(ticket_id)
        self.ensure_can_manage_ticket(current_user, ticket)

        status_row = self.tickets.catalogs.statuses.get_by_id(payload.estado_id) if payload.estado_id else None
        if status_row is None and payload.estado:
            status_row = self.tickets.catalogs.get_status_by_name(payload.estado)
        if status_row is None:
            raise ResourceNotFoundError("Estado de ticket no encontrado.")

        old_status = ticket.estado.nombre
        new_status = status_row.nombre
        self.validate_status_transition(ticket, status_row, current_user)

        requested_solution = self._normalize_solution_payload(payload.solucion) if payload.solucion is not None else None
        current_solution = self._normalize_existing_solution(ticket.solucion)

        if old_status == STATUS_CLOSED and requested_solution is not None:
            raise ConflictError("No se puede modificar la solucion de un ticket CERRADO.")

        if requested_solution is not None and new_status not in {STATUS_RESOLVED, STATUS_CLOSED} and old_status != STATUS_RESOLVED:
            raise ValidationInputError("La solucion solo puede registrarse al resolver o cerrar un ticket.")

        final_solution = requested_solution if requested_solution is not None else current_solution
        if new_status in {STATUS_RESOLVED, STATUS_CLOSED} and final_solution is None:
            raise ValidationInputError("La solucion es obligatoria para marcar el ticket como RESUELTO o CERRADO.")

        status_changed = old_status != new_status
        solution_changed = requested_solution is not None and requested_solution != current_solution
        if not status_changed and not solution_changed:
            return ticket

        now = utc_now()
        ticket.estado_id = status_row.id
        ticket.fecha_actualizacion = now
        if solution_changed:
            ticket.solucion = requested_solution

        try:
            if status_changed:
                event, description = self._status_event(new_status, old_status, ticket, now)
                self.history.add_history(ticket, current_user, event, description, old_status, new_status)
                if ticket.usuario_creador_id != current_user.id and new_status in {STATUS_IN_PROGRESS, STATUS_RESOLVED, STATUS_CLOSED}:
                    self.notifications.create_notification(
                        ticket.usuario_creador_id,
                        event,
                        f"Actualizacion del ticket {ticket.codigo}",
                        description,
                        ticket.id,
                    )
            if solution_changed:
                self.history.add_history(
                    ticket,
                    current_user,
                    EVENT_SOLUTION_RECORDED,
                    "Solucion registrada." if current_solution is None else "Solucion actualizada.",
                    current_solution,
                    requested_solution,
                )
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.tickets.refresh(ticket)
        return ticket

    def _status_event(self, new_status: str, old_status: str, ticket: Ticket, now) -> tuple[str, str]:
        if new_status == STATUS_RESOLVED:
            ticket.fecha_resolucion = now
            return EVENT_RESOLVED, "Ticket marcado como resuelto."
        if new_status == STATUS_CLOSED:
            ticket.fecha_cierre = now
            return EVENT_CLOSED, "Ticket cerrado."
        return EVENT_STATUS_CHANGE, f"Estado cambiado de {old_status} a {new_status}."

    def update_ticket_classification(
        self,
        ticket_id: int,
        payload: TicketClassificationUpdate,
        current_user: User,
    ) -> Ticket:
        ticket = self.get_ticket_or_404(ticket_id)
        self.ensure_can_manage_ticket(current_user, ticket)
        category = self.tickets.catalogs.categories.get_by_id(payload.categoria_final_id)
        if category is None or not category.activo:
            raise ResourceNotFoundError("Categoria no encontrada.")

        if ticket.categoria_final_id == category.id:
            return ticket

        old_value = ticket.categoria_final.nombre if ticket.categoria_final else None
        now = utc_now()
        ticket.categoria_final_id = category.id
        ticket.fecha_clasificacion = now
        ticket.fecha_actualizacion = now
        try:
            self.history.add_history(
                ticket,
                current_user,
                EVENT_CLASSIFICATION_VALIDATED,
                "Clasificacion final validada.",
                old_value,
                category.nombre,
            )
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.tickets.refresh(ticket)
        return ticket

    def update_ticket_priority(self, ticket_id: int, payload: TicketPriorityUpdate, current_user: User) -> Ticket:
        ticket = self.get_ticket_or_404(ticket_id)
        priority = self.tickets.catalogs.priorities.get_by_id(payload.prioridad_final_id)
        if priority is None:
            raise ResourceNotFoundError("Prioridad no encontrada.")

        if ticket.prioridad_final_id == priority.id:
            return ticket

        old_value = ticket.prioridad_final.nombre if ticket.prioridad_final else None
        now = utc_now()
        ticket.prioridad_final_id = priority.id
        ticket.fecha_actualizacion = now
        try:
            self.history.add_history(
                ticket,
                current_user,
                EVENT_PRIORITY_CHANGE,
                "Prioridad final actualizada.",
                old_value,
                priority.nombre,
            )
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.tickets.refresh(ticket)
        return ticket

    def create_ticket_message(self, ticket_id: int, payload: TicketMessageCreate, current_user: User) -> TicketMessage:
        ticket = self.get_ticket_or_404(ticket_id)
        self.ensure_can_read_ticket(current_user, ticket)

        if ticket.estado.nombre == STATUS_CLOSED:
            raise ConflictError("No se pueden agregar mensajes a un ticket CERRADO.")

        message_text = payload.mensaje.strip()
        if not message_text:
            raise ValidationInputError("El mensaje no puede estar vacio.")

        if role_name(current_user) == ROLE_CLIENTE and payload.es_interno:
            raise PermissionDeniedError("El cliente no puede crear mensajes internos.")

        now = utc_now()
        message = TicketMessage(
            ticket_id=ticket.id,
            usuario_id=current_user.id,
            mensaje=message_text,
            es_interno=payload.es_interno,
            fecha=now,
        )
        ticket.fecha_actualizacion = now
        try:
            self.messages.add(message)
            self._register_first_response(ticket, payload, current_user, now)
            self._notify_public_reply(ticket, payload, current_user)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.messages.refresh(message)
        return message
    def list_ticket_messages(self, ticket_id: int, current_user: User) -> list[dict]:
        ticket = self.get_ticket_or_404(ticket_id)
        self.ensure_can_read_ticket(current_user, ticket)
        messages = self.messages.list_by_ticket(ticket.id)
        if role_name(current_user) == ROLE_CLIENTE:
            messages = [message for message in messages if not message.es_interno]
        return [serialize_message(message) for message in messages]

    def list_ticket_history(self, ticket_id: int, current_user: User) -> list[dict]:
        ticket = self.get_ticket_or_404(ticket_id)
        self.ensure_can_read_ticket(current_user, ticket)
        return [serialize_history(item) for item in visible_history_items(ticket, current_user)]

    def _register_first_response(self, ticket: Ticket, payload: TicketMessageCreate, current_user: User, response_time) -> None:
        if role_name(current_user) == ROLE_TECNICO and not payload.es_interno and ticket.fecha_primera_respuesta is None:
            ticket.fecha_primera_respuesta = response_time
            self.history.add_history(
                ticket,
                current_user,
                EVENT_FIRST_RESPONSE,
                "El tecnico envio la primera respuesta publica al cliente.",
            )

    def _notify_public_reply(self, ticket: Ticket, payload: TicketMessageCreate, current_user: User) -> None:
        if payload.es_interno:
            return
        if role_name(current_user) == ROLE_CLIENTE and ticket.tecnico_asignado_id:
            self.notifications.create_notification(
                ticket.tecnico_asignado_id,
                "RESPUESTA_CLIENTE",
                f"Respuesta del cliente en {ticket.codigo}",
                payload.mensaje[:180],
                ticket.id,
            )
        elif role_name(current_user) in {ROLE_TECNICO, ROLE_ADMIN} and ticket.usuario_creador_id != current_user.id:
            self.notifications.create_notification(
                ticket.usuario_creador_id,
                "RESPUESTA_SOPORTE",
                f"Respuesta de soporte en {ticket.codigo}",
                payload.mensaje[:180],
                ticket.id,
            )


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


def serialize_message(message: TicketMessage) -> dict:
    return {
        "id": message.id,
        "ticket_id": message.ticket_id,
        "usuario_id": message.usuario_id,
        "usuario": user_full_name(message.usuario),
        "rol": message.usuario.rol.nombre,
        "mensaje": message.mensaje,
        "es_interno": message.es_interno,
        "fecha": message.fecha,
    }


def serialize_ticket(
    ticket: Ticket,
    include_history: bool = False,
    include_messages: bool = False,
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
        "modulo_id": ticket.modulo_id,
        "modulo": ticket.modulo.nombre,
        "titulo": ticket.titulo,
        "descripcion": ticket.descripcion,
        "categoria_predicha_id": ticket.categoria_predicha_id,
        "categoria_predicha": ticket.categoria_predicha.nombre if ticket.categoria_predicha else None,
        "categoria_final_id": ticket.categoria_final_id,
        "categoria_final": ticket.categoria_final.nombre if ticket.categoria_final else None,
        "confianza_clasificacion": ticket.confianza_clasificacion,
        "prioridad_sugerida_id": ticket.prioridad_sugerida_id,
        "prioridad_sugerida": ticket.prioridad_sugerida.nombre if ticket.prioridad_sugerida else None,
        "prioridad_final_id": ticket.prioridad_final_id,
        "prioridad_final": ticket.prioridad_final.nombre if ticket.prioridad_final else None,
        "area_sugerida": ticket.area_sugerida,
        "tecnico_asignado_id": ticket.tecnico_asignado_id,
        "tecnico": user_full_name(ticket.tecnico) if ticket.tecnico else None,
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
    if include_messages:
        messages = sorted(ticket.mensajes, key=lambda item: item.fecha)
        if current_user is not None and role_name(current_user) == ROLE_CLIENTE:
            messages = [message for message in messages if not message.es_interno]
        data["mensajes"] = [serialize_message(message) for message in messages]
    return data


def build_paginated_response(tickets: list[Ticket], total: int, page: int, page_size: int) -> dict:
    return {
        "items": [serialize_ticket(ticket) for ticket in tickets],
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": math.ceil(total / page_size) if total else 0,
    }
