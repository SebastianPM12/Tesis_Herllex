from dataclasses import replace
from datetime import datetime, timezone

import pytest

from app.application.tickets.assign_technician import AssignTechnician
from app.application.tickets.change_category import ChangeCategory
from app.application.tickets.change_status import ConfirmTicketClosure
from app.application.tickets.commands import (
    Actor,
    AssignTechnicianCommand,
    ChangeCategoryCommand,
    ChangeStatusCommand,
    CreateTicketCommand,
    TicketActorCommand,
)
from app.application.tickets.create_ticket import CreateTicket
from app.application.tickets.update_status import UpdateTicketStatus
from app.domain.exceptions import DomainPermissionError, DomainResourceNotFoundError
from app.domain.tickets.entities import TicketSnapshot
from app.domain.tickets.enums import TicketStatusName
from app.domain.users.roles import RoleName


NOW = datetime(2026, 9, 28, 12, 0, tzinfo=timezone.utc)


class FakeTicketUnitOfWork:
    def __init__(self, ticket: TicketSnapshot | None = None) -> None:
        self.ticket = ticket
        self.histories: list[tuple] = []
        self.notifications: list[tuple] = []
        self.created: dict | None = None
        self.assigned: tuple | None = None
        self.status_change: tuple | None = None
        self.commit_count = 0
        self.rollback_count = 0
        self.fail_notification = False

    def get_ticket(self, ticket_id: int):
        return self.ticket if self.ticket and self.ticket.id == ticket_id else None

    def has_ml_prediction(self, ticket_id: int) -> bool:
        return False

    def client_has_active_system(self, client_id: int, system_id: int) -> bool:
        return system_id == 7 and client_id == 3

    def client_is_active(self, client_id: int) -> bool:
        return client_id == 3

    def is_active_technician(self, user_id: int) -> bool:
        return user_id == 20

    def category_is_active(self, category_id: int) -> bool:
        return category_id == 5

    def priority_exists(self, priority_id: int) -> bool:
        return priority_id == 4

    def create_pending_ticket(self, **values):
        self.created = values
        self.ticket = make_ticket(status=TicketStatusName.PENDIENTE)
        return self.ticket

    def status_name_for_id(self, status_id: int):
        return None

    def assign_technician(self, ticket_id: int, technician_id: int, assigned_at: datetime):
        self.assigned = (ticket_id, technician_id, assigned_at)
        old_name = "Tecnico Anterior" if self.ticket and self.ticket.assigned_technician_id else None
        if self.ticket:
            self.ticket = replace(
                self.ticket,
                assigned_technician_id=technician_id,
            )
        return old_name, "Tecnico Prueba"

    def change_category(self, ticket_id: int, category_id: int, changed_at: datetime):
        return None, "MEJORA"

    def change_priority(self, ticket_id: int, priority_id: int, changed_at: datetime):
        return None, "ALTA"

    def change_status(self, ticket_id: int, status: str, changed_at: datetime, solution: str | None = None):
        self.status_change = (ticket_id, status, changed_at, solution)
        if self.ticket:
            self.ticket = replace(
                self.ticket,
                status=TicketStatusName(status),
                solution=solution if solution is not None else self.ticket.solution,
            )

    def add_history(self, *values, **kwargs):
        self.histories.append((values, kwargs))

    def add_notification(self, *values, **kwargs):
        if self.fail_notification:
            raise RuntimeError("notification failed")
        self.notifications.append((values, kwargs))

    def active_admin_ids(self):
        return [1, 2]

    def commit(self):
        self.commit_count += 1

    def rollback(self):
        self.rollback_count += 1


def make_ticket(
    *,
    status: TicketStatusName = TicketStatusName.PENDIENTE,
    creator_id: int = 10,
    technician_id: int | None = None,
    solution: str | None = None,
) -> TicketSnapshot:
    return TicketSnapshot(
        id=15,
        codigo="INC-2026-0015",
        creator_id=creator_id,
        client_id=3,
        system_id=7,
        assigned_technician_id=technician_id,
        status=status,
        solution=solution,
    )


def test_create_ticket_uses_client_context_and_one_transaction():
    uow = FakeTicketUnitOfWork()

    ticket_id = CreateTicket(uow).execute(
        CreateTicketCommand(
            actor=Actor(id=10, role=RoleName.CLIENTE, client_id=3),
            system_id=7,
            title="  Nueva mejora  ",
            description="  Detalle suficiente  ",
        )
    )

    assert ticket_id == 15
    assert uow.created == {
        "client_id": 3,
        "creator_id": 10,
        "system_id": 7,
        "title": "Nueva mejora",
        "description": "Detalle suficiente",
    }
    assert len(uow.histories) == 1
    assert len(uow.notifications) == 2
    assert uow.commit_count == 1
    assert uow.rollback_count == 0


def test_supervisor_assigns_technician_and_generates_audit_and_notification():
    uow = FakeTicketUnitOfWork(make_ticket())

    result = AssignTechnician(uow, lambda: NOW).execute(
        AssignTechnicianCommand(
            actor=Actor(id=30, role=RoleName.SUPERVISOR_TECNICO, client_id=None),
            ticket_id=15,
            technician_id=20,
        )
    )

    assert result == 15
    assert uow.assigned == (15, 20, NOW)
    assert uow.status_change == (15, TicketStatusName.ASIGNADO.value, NOW, None)
    assert [item[0][2] for item in uow.histories] == ["ASIGNACION_TECNICO", "CAMBIO_ESTADO"]
    assert len(uow.notifications) == 1
    assert uow.commit_count == 1


def test_repeated_assignment_is_idempotent_after_pending_ticket_was_promoted():
    uow = FakeTicketUnitOfWork(make_ticket())
    command = AssignTechnicianCommand(
        actor=Actor(id=30, role=RoleName.SUPERVISOR_TECNICO, client_id=None),
        ticket_id=15,
        technician_id=20,
    )
    use_case = AssignTechnician(uow, lambda: NOW)

    use_case.execute(command)
    use_case.execute(command)

    assert [item[0][2] for item in uow.histories] == ["ASIGNACION_TECNICO", "CAMBIO_ESTADO"]
    assert len(uow.notifications) == 1
    assert uow.commit_count == 1


def test_controlled_repair_of_pending_ticket_with_same_technician_does_not_notify_twice():
    uow = FakeTicketUnitOfWork(make_ticket(technician_id=20))

    AssignTechnician(uow, lambda: NOW).execute(
        AssignTechnicianCommand(
            actor=Actor(id=30, role=RoleName.SUPERVISOR_TECNICO, client_id=None),
            ticket_id=15,
            technician_id=20,
        )
    )

    assert [item[0][2] for item in uow.histories] == ["CAMBIO_ESTADO"]
    assert uow.notifications == []
    assert uow.ticket is not None
    assert uow.ticket.status is TicketStatusName.ASIGNADO


def test_reassignment_does_not_move_in_progress_ticket_back_to_assigned():
    uow = FakeTicketUnitOfWork(
        make_ticket(status=TicketStatusName.EN_PROCESO, technician_id=None)
    )

    AssignTechnician(uow, lambda: NOW).execute(
        AssignTechnicianCommand(
            actor=Actor(id=30, role=RoleName.SUPERVISOR_TECNICO, client_id=None),
            ticket_id=15,
            technician_id=20,
        )
    )

    assert uow.ticket is not None
    assert uow.ticket.status is TicketStatusName.EN_PROCESO
    assert [item[0][2] for item in uow.histories] == ["ASIGNACION_TECNICO"]


def test_technician_cannot_change_final_category():
    uow = FakeTicketUnitOfWork(make_ticket(technician_id=20))

    with pytest.raises(DomainPermissionError):
        ChangeCategory(uow, lambda: NOW).execute(
            ChangeCategoryCommand(
                actor=Actor(id=20, role=RoleName.TECNICO, client_id=None),
                ticket_id=15,
                category_id=5,
            )
        )

    assert uow.commit_count == 0
    assert uow.histories == []


def test_owner_client_closes_resolved_ticket_and_is_notified():
    uow = FakeTicketUnitOfWork(
        make_ticket(status=TicketStatusName.RESUELTO, creator_id=10, technician_id=20, solution="Solucion real")
    )

    ConfirmTicketClosure(uow, lambda: NOW).execute(
        TicketActorCommand(
            actor=Actor(id=10, role=RoleName.CLIENTE, client_id=3),
            ticket_id=15,
        )
    )

    assert uow.status_change == (15, TicketStatusName.CERRADO.value, NOW, None)
    assert len(uow.histories) == 1
    assert len(uow.notifications) == 1
    assert uow.commit_count == 1


def test_use_case_rolls_back_when_notification_fails():
    uow = FakeTicketUnitOfWork(make_ticket())
    uow.fail_notification = True

    with pytest.raises(RuntimeError, match="notification failed"):
        AssignTechnician(uow, lambda: NOW).execute(
            AssignTechnicianCommand(
                actor=Actor(id=30, role=RoleName.SUPERVISOR_TECNICO, client_id=None),
                ticket_id=15,
                technician_id=20,
            )
        )

    assert uow.commit_count == 0
    assert uow.rollback_count == 1


def test_update_status_dispatches_technician_start_without_http_or_orm():
    uow = FakeTicketUnitOfWork(make_ticket(status=TicketStatusName.ASIGNADO, technician_id=20))

    result = UpdateTicketStatus(uow, lambda: NOW).execute(
        ChangeStatusCommand(
            actor=Actor(id=20, role=RoleName.TECNICO, client_id=None),
            ticket_id=15,
            target_status=TicketStatusName.EN_PROCESO.value,
        )
    )

    assert result == 15
    assert uow.status_change == (15, TicketStatusName.EN_PROCESO.value, NOW, None)
    assert uow.commit_count == 1


def test_update_status_rejects_unknown_status_id_before_writing():
    uow = FakeTicketUnitOfWork(make_ticket())

    with pytest.raises(DomainResourceNotFoundError):
        UpdateTicketStatus(uow, lambda: NOW).execute(
            ChangeStatusCommand(
                actor=Actor(id=10, role=RoleName.CLIENTE, client_id=3),
                ticket_id=15,
                target_status="",
            ),
            status_id=999,
        )

    assert uow.commit_count == 0
    assert uow.status_change is None
