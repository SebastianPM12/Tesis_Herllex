from dataclasses import dataclass

from app.domain.users.roles import RoleName


@dataclass(frozen=True, slots=True)
class Actor:
    id: int
    role: RoleName
    client_id: int | None


@dataclass(frozen=True, slots=True)
class CreateTicketCommand:
    actor: Actor
    system_id: int
    title: str
    description: str
    client_id: int | None = None


@dataclass(frozen=True, slots=True)
class TicketActorCommand:
    actor: Actor
    ticket_id: int


@dataclass(frozen=True, slots=True)
class AssignTechnicianCommand(TicketActorCommand):
    technician_id: int


@dataclass(frozen=True, slots=True)
class ChangeCategoryCommand(TicketActorCommand):
    category_id: int


@dataclass(frozen=True, slots=True)
class ChangePriorityCommand(TicketActorCommand):
    priority_id: int


@dataclass(frozen=True, slots=True)
class ReviewMlDecisionCommand(TicketActorCommand):
    category_id: int
    priority_id: int
    technician_id: int


@dataclass(frozen=True, slots=True)
class ResolveTicketCommand(TicketActorCommand):
    solution: str


@dataclass(frozen=True, slots=True)
class ChangeStatusCommand(TicketActorCommand):
    target_status: str
    solution: str | None = None
