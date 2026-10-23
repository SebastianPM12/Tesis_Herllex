from app.application.ports.analytics_query import AnalyticsQueryPort, AnalyticsScope, ReportFilters
from app.application.tickets.commands import Actor
from app.domain.exceptions import DomainPermissionError, DomainValidationError
from app.domain.users.roles import RoleName


def _scope(actor: Actor) -> AnalyticsScope:
    if actor.role is RoleName.CLIENTE:
        return AnalyticsScope(client_id=actor.client_id)
    if actor.role is RoleName.TECNICO:
        return AnalyticsScope(technician_id=actor.id)
    return AnalyticsScope()


class GetDashboard:
    def __init__(self, query: AnalyticsQueryPort) -> None:
        self.query = query

    def execute(self, actor: Actor) -> dict:
        return self.query.dashboard(_scope(actor), actor.role.value)


class GetReport:
    def __init__(self, query: AnalyticsQueryPort) -> None:
        self.query = query

    def execute(self, actor: Actor, filters: ReportFilters) -> dict:
        if filters.date_from and filters.date_to and filters.date_from > filters.date_to:
            raise DomainValidationError("La fecha inicial no puede ser posterior a la fecha final.")
        if actor.role is RoleName.CLIENTE and (filters.client_id is not None or filters.technician_id is not None):
            raise DomainPermissionError("No puedes ampliar el alcance de tus reportes.")
        if actor.role is RoleName.TECNICO and filters.technician_id is not None:
            raise DomainPermissionError("No puedes consultar reportes de otro tecnico.")
        if actor.role is RoleName.SUPERVISOR_TECNICO and filters.client_id is not None:
            raise DomainPermissionError("El reporte tecnico no admite filtrar clientes.")
        return self.query.report(_scope(actor), actor.role.value, filters)
