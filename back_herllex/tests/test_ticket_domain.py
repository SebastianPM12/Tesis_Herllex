import pytest

from app.domain.exceptions import DomainPermissionError, InvalidTicketTransitionError
from app.domain.tickets.enums import RoleName, TicketStatusName
from app.domain.tickets.policies import ensure_status_assignment_consistency, ensure_transition_allowed


def test_pending_cannot_keep_an_assigned_technician():
    with pytest.raises(InvalidTicketTransitionError, match="PENDIENTE"):
        ensure_status_assignment_consistency(
            target_status=TicketStatusName.PENDIENTE,
            assigned_technician_id=20,
        )


def test_assigned_status_requires_a_technician():
    with pytest.raises(InvalidTicketTransitionError, match="ASIGNADO"):
        ensure_status_assignment_consistency(
            target_status=TicketStatusName.ASIGNADO,
            assigned_technician_id=None,
        )


@pytest.mark.parametrize(
    ("status", "technician_id"),
    [
        (TicketStatusName.PENDIENTE, None),
        (TicketStatusName.ASIGNADO, 20),
        (TicketStatusName.EN_PROCESO, 20),
        (TicketStatusName.RESUELTO, 20),
    ],
)
def test_valid_status_assignment_combinations_are_accepted(status, technician_id):
    ensure_status_assignment_consistency(
        target_status=status,
        assigned_technician_id=technician_id,
    )


def test_assigned_technician_can_start_and_resolve_assigned_ticket():
    ensure_transition_allowed(
        actor_role=RoleName.TECNICO,
        actor_id=20,
        creator_id=10,
        assigned_technician_id=20,
        current_status=TicketStatusName.ASIGNADO,
        target_status=TicketStatusName.EN_PROCESO,
    )
    ensure_transition_allowed(
        actor_role=RoleName.TECNICO,
        actor_id=20,
        creator_id=10,
        assigned_technician_id=20,
        current_status=TicketStatusName.EN_PROCESO,
        target_status=TicketStatusName.RESUELTO,
    )


def test_unassigned_technician_cannot_change_ticket_status():
    with pytest.raises(DomainPermissionError):
        ensure_transition_allowed(
            actor_role=RoleName.TECNICO,
            actor_id=21,
            creator_id=10,
            assigned_technician_id=20,
            current_status=TicketStatusName.ASIGNADO,
            target_status=TicketStatusName.EN_PROCESO,
        )


def test_owner_client_can_close_resolved_ticket():
    ensure_transition_allowed(
        actor_role=RoleName.CLIENTE,
        actor_id=10,
        creator_id=10,
        assigned_technician_id=20,
        current_status=TicketStatusName.RESUELTO,
        target_status=TicketStatusName.CERRADO,
    )


@pytest.mark.parametrize(
    ("role", "actor_id"),
    [
        (RoleName.CLIENTE, 11),
        (RoleName.TECNICO, 20),
        (RoleName.SUPERVISOR_TECNICO, 30),
        (RoleName.ADMINISTRADOR, 40),
    ],
)
def test_only_owner_client_can_confirm_normal_closure(role, actor_id):
    error = DomainPermissionError if role is RoleName.CLIENTE else InvalidTicketTransitionError
    with pytest.raises(error):
        ensure_transition_allowed(
            actor_role=role,
            actor_id=actor_id,
            creator_id=10,
            assigned_technician_id=20,
            current_status=TicketStatusName.RESUELTO,
            target_status=TicketStatusName.CERRADO,
        )
