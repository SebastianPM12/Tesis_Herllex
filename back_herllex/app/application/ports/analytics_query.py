from dataclasses import dataclass
from datetime import date
from typing import Protocol


@dataclass(frozen=True, slots=True)
class AnalyticsScope:
    creator_id: int | None = None
    technician_id: int | None = None
    client_id: int | None = None


@dataclass(frozen=True, slots=True)
class ReportFilters:
    date_from: date | None = None
    date_to: date | None = None
    status_id: int | None = None
    priority_id: int | None = None
    category_id: int | None = None
    system_id: int | None = None
    client_id: int | None = None
    technician_id: int | None = None
    page: int = 1
    page_size: int = 10
    sort_by: str = "fecha_creacion"
    sort_direction: str = "desc"


class AnalyticsQueryPort(Protocol):
    def dashboard(self, scope: AnalyticsScope, role: str) -> dict: ...
    def report(self, scope: AnalyticsScope, role: str, filters: ReportFilters) -> dict: ...
