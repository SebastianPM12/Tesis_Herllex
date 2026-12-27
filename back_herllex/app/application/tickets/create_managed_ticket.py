import logging
from collections.abc import Callable
from datetime import datetime
from unicodedata import normalize

from app.application.exceptions import ServiceUnavailableError
from app.application.ports.automatic_ticket import AutomaticTicketPort, TechnicianCandidate
from app.application.ports.ml_prediction import TicketPredictionPort
from app.application.ports.ticket_uow import TicketUnitOfWork
from app.application.tickets.commands import CreateTicketCommand
from app.application.tickets.common import notify_technician_assignment, run_transaction
from app.domain.exceptions import DomainResourceNotFoundError, DomainValidationError
from app.domain.tickets.enums import TicketStatusName
from app.domain.tickets.policies import ensure_can_create_ticket
from app.domain.users.roles import RoleName


logger = logging.getLogger("herlles.ml")
MAX_LOAD_GAP_FOR_ML = 1


def _name_key(value: str) -> str:
    return " ".join(normalize("NFC", value).split()).casefold()


class CreateManagedTicket:
    def __init__(
        self,
        uow: TicketUnitOfWork,
        automatic: AutomaticTicketPort,
        predictor: TicketPredictionPort,
        now: Callable[[], datetime],
    ) -> None:
        self.uow = uow
        self.automatic = automatic
        self.predictor = predictor
        self.now = now

    def execute(self, command: CreateTicketCommand) -> int:
        ensure_can_create_ticket(command.actor.role)
        if command.actor.role is RoleName.CLIENTE:
            if command.client_id is not None:
                raise DomainValidationError("El cliente no puede seleccionar otra empresa.")
            client_id = command.actor.client_id
        else:
            client_id = command.client_id
        if client_id is None:
            raise DomainValidationError("Selecciona una empresa cliente.")
        if not self.uow.client_is_active(client_id):
            raise DomainResourceNotFoundError("Cliente activo no encontrado.")
        if not self.uow.client_has_active_system(client_id, command.system_id):
            raise DomainResourceNotFoundError("Sistema no encontrado para este cliente.")

        def changes() -> int:
            system_name = self.automatic.system_name(command.system_id)
            if not system_name:
                raise DomainResourceNotFoundError("Sistema no encontrado para este cliente.")
            ticket = self.uow.create_pending_ticket(
                client_id=client_id,
                creator_id=command.actor.id,
                system_id=command.system_id,
                title=command.title.strip(),
                description=command.description.strip(),
            )
            prediction = self.predictor.predict(
                system_name=system_name,
                title=command.title.strip(),
                description=command.description.strip(),
            )
            category_id = self.automatic.active_category_id(prediction.category)
            priority_id = self.automatic.priority_id(prediction.priority)
            if category_id is None or priority_id is None:
                logger.error("El catalogo no contiene las etiquetas ML %s / %s", prediction.category, prediction.priority)
                raise ServiceUnavailableError("La gestion automatica no esta disponible. Contacta a soporte.")

            ranking = sorted(prediction.technician_ranking, key=lambda item: item.probability, reverse=True)
            if not ranking or len({_name_key(item.label) for item in ranking}) != len(ranking):
                raise ServiceUnavailableError("La gestion automatica no esta disponible. Contacta a soporte.")
            candidates = self.automatic.technician_candidates()
            by_name: dict[str, list[TechnicianCandidate]] = {}
            for candidate in candidates:
                by_name.setdefault(_name_key(candidate.full_name), []).append(candidate)

            resolved: list[TechnicianCandidate] = []
            for item in ranking:
                matches = by_name.get(_name_key(item.label), [])
                if len(matches) != 1:
                    logger.error("Etiqueta de tecnico ML sin correspondencia unica: %s", item.label)
                    raise ServiceUnavailableError("La gestion automatica no esta disponible. Contacta a soporte.")
                resolved.append(matches[0])

            eligible = [candidate for candidate in resolved if candidate.active]
            if not eligible:
                raise ServiceUnavailableError("No hay tecnicos activos disponibles para la asignacion.")
            minimum_load = min(candidate.active_load for candidate in eligible)
            # A one-ticket difference preserves the ML ranking without allowing a larger workload imbalance.
            selected = next(candidate for candidate in eligible if candidate.active_load <= minimum_load + MAX_LOAD_GAP_FOR_ML)
            predicted_at = self.now()
            self.automatic.persist_initial_prediction(
                ticket_id=ticket.id,
                category_id=category_id,
                priority_id=priority_id,
                suggested_technician_id=resolved[0].id,
                assigned_technician_id=selected.id,
                ranked_candidates=resolved,
                prediction=prediction,
                predicted_at=predicted_at,
            )
            self.uow.add_history(ticket.id, command.actor.id, "TICKET_CREADO", f"Ticket {ticket.codigo} creado.")
            self.uow.add_history(
                ticket.id, None, "PREDICCION_ML", f"Prediccion automatica con modelos {prediction.model_version}."
            )
            self.uow.add_history(
                ticket.id, None, "ASIGNACION_AUTOMATICA", f"Tecnico asignado automaticamente: {selected.full_name}."
            )
            self.uow.add_history(
                ticket.id, None, "CAMBIO_ESTADO", "Estado cambiado de PENDIENTE a ASIGNADO.",
                TicketStatusName.PENDIENTE.value, TicketStatusName.ASIGNADO.value,
            )
            notify_technician_assignment(
                self.uow,
                ticket_id=ticket.id,
                ticket_code=ticket.codigo,
                previous_technician_id=None,
                new_technician_id=selected.id,
            )
            for admin_id in self.uow.active_admin_ids():
                if admin_id != command.actor.id:
                    self.uow.add_notification(
                        admin_id, "TICKET_CREADO", "Nuevo ticket creado", f"Se registro el ticket {ticket.codigo}.", ticket.id
                    )
            return ticket.id

        return run_transaction(self.uow, changes)
