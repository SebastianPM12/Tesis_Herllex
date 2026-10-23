from app.domain.exceptions import DomainPermissionError, InvalidTicketTransitionError
from app.domain.tickets.enums import RoleName, TicketStatusName


ADMIN_TRANSITIONS = {
    TicketStatusName.PENDIENTE: {TicketStatusName.ASIGNADO},
    TicketStatusName.ASIGNADO: {TicketStatusName.PENDIENTE, TicketStatusName.EN_PROCESO},
    TicketStatusName.EN_PROCESO: {TicketStatusName.ASIGNADO, TicketStatusName.RESUELTO},
    TicketStatusName.RESUELTO: {TicketStatusName.EN_PROCESO},
    TicketStatusName.CERRADO: set(),
}


def ensure_can_create_ticket(role: RoleName) -> None:
    if role not in {RoleName.CLIENTE, RoleName.ADMINISTRADOR}:
        raise DomainPermissionError("Solo cliente o administrador pueden crear tickets.")


def ensure_can_read_ticket(
    *,
    actor_role: RoleName,
    actor_id: int,
    actor_client_id: int | None = None,
    ticket_client_id: int | None = None,
    creator_id: int,
    assigned_technician_id: int | None,
) -> None:
    if actor_role in {RoleName.ADMINISTRADOR, RoleName.SUPERVISOR_TECNICO}:
        return
    if actor_role is RoleName.CLIENTE and actor_client_id is not None and actor_client_id == ticket_client_id:
        return
    if actor_role is RoleName.TECNICO and actor_id == assigned_technician_id:
        return
    raise DomainPermissionError("No tienes permiso para consultar este ticket.")


def ensure_can_supervise_ticket(role: RoleName) -> None:
    if role is not RoleName.SUPERVISOR_TECNICO:
        raise DomainPermissionError("Solo el supervisor tecnico puede corregir las decisiones del ticket.")


def ensure_status_assignment_consistency(
    *,
    target_status: TicketStatusName,
    assigned_technician_id: int | None,
) -> None:
    if target_status is TicketStatusName.PENDIENTE and assigned_technician_id is not None:
        raise InvalidTicketTransitionError(
            "No se puede establecer PENDIENTE mientras exista un tecnico asignado."
        )
    if target_status is TicketStatusName.ASIGNADO and assigned_technician_id is None:
        raise InvalidTicketTransitionError(
            "No se puede establecer ASIGNADO sin un tecnico asignado."
        )


def ensure_transition_allowed(
    *,
    actor_role: RoleName,
    actor_id: int,
    creator_id: int,
    assigned_technician_id: int | None,
    current_status: TicketStatusName,
    target_status: TicketStatusName,
) -> None:
    if current_status is target_status:
        return

    if actor_role is RoleName.CLIENTE:
        if actor_id != creator_id:
            raise DomainPermissionError("Solo el cliente propietario puede confirmar el cierre.")
        if current_status is TicketStatusName.RESUELTO and target_status is TicketStatusName.CERRADO:
            return
        raise InvalidTicketTransitionError("El cliente solo puede cerrar un ticket resuelto propio.")

    if actor_role is RoleName.TECNICO:
        if actor_id != assigned_technician_id:
            raise DomainPermissionError("Solo el tecnico asignado puede cambiar el estado.")
        allowed = {
            TicketStatusName.ASIGNADO: {TicketStatusName.EN_PROCESO},
            TicketStatusName.EN_PROCESO: {TicketStatusName.RESUELTO},
        }
        if target_status in allowed.get(current_status, set()):
            return
        raise InvalidTicketTransitionError(
            f"No se puede cambiar el ticket de {current_status.value} a {target_status.value}."
        )

    if actor_role is RoleName.ADMINISTRADOR:
        if target_status in ADMIN_TRANSITIONS.get(current_status, set()):
            return
        raise InvalidTicketTransitionError(
            f"No se puede cambiar el ticket de {current_status.value} a {target_status.value}."
        )

    raise InvalidTicketTransitionError("El supervisor tecnico no modifica estados operativos.")
