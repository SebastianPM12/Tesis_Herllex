from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol

from app.application.ports.ml_prediction import TicketPrediction


@dataclass(frozen=True, slots=True)
class TechnicianCandidate:
    id: int
    full_name: str
    active: bool
    active_load: int


class AutomaticTicketPort(Protocol):
    def system_name(self, system_id: int) -> str | None: ...
    def active_category_id(self, name: str) -> int | None: ...
    def priority_id(self, name: str) -> int | None: ...
    def technician_candidates(self) -> Sequence[TechnicianCandidate]: ...
    def persist_initial_prediction(
        self,
        *,
        ticket_id: int,
        category_id: int,
        priority_id: int,
        suggested_technician_id: int,
        assigned_technician_id: int,
        ranked_candidates: Sequence[TechnicianCandidate],
        prediction: TicketPrediction,
        predicted_at: datetime,
    ) -> None: ...
