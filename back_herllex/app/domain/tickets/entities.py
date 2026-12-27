from dataclasses import dataclass
from datetime import datetime

from app.domain.tickets.enums import MlReviewResult, TicketStatusName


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
    is_historical: bool = False


@dataclass(frozen=True, slots=True)
class TicketDecisionSnapshot:
    user_id: int | None
    decision: str
    reason: str | None
    decided_at: datetime


@dataclass(frozen=True, slots=True)
class MlReviewSnapshot:
    id: int
    ticket_id: int
    supervisor_id: int
    supervisor_name: str
    result: MlReviewResult
    category_before_id: int | None
    category_before_name: str | None
    category_after_id: int
    category_after_name: str
    priority_before_id: int | None
    priority_before_name: str | None
    priority_after_id: int
    priority_after_name: str
    technician_before_id: int | None
    technician_before_name: str | None
    technician_after_id: int
    technician_after_name: str
    reviewed_at: datetime
