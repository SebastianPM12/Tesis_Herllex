from dataclasses import dataclass
from datetime import datetime

from app.domain.tickets.enums import TicketStatusName


@dataclass(frozen=True, slots=True)
class TicketSnapshot:
    id: int
    codigo: str
    creator_id: int
    client_id: int
    system_id: int
    assigned_technician_id: int | None
    status: TicketStatusName
    solution: str | None
    creator_is_client: bool = True
    resolved_at: datetime | None = None
    closed_at: datetime | None = None
    final_category_id: int | None = None
    final_priority_id: int | None = None


@dataclass(frozen=True, slots=True)
class TicketDecisionSnapshot:
    user_id: int | None
    decision: str
    reason: str | None
    decided_at: datetime
