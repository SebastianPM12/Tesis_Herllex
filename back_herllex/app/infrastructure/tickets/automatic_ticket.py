from collections.abc import Sequence
from datetime import datetime
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.application.analytics.definitions import TECHNICIAN_WORKLOAD_STATUSES
from app.application.exceptions import ServiceUnavailableError
from app.application.ports.automatic_ticket import TechnicianCandidate
from app.application.ports.ml_prediction import TicketPrediction
from app.domain.tickets.enums import TicketStatusName
from app.domain.users.roles import RoleName
from app.infrastructure.database.models.category import Category
from app.infrastructure.database.models.priority import Priority
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.ticket_ml_prediction import TicketMlPrediction
from app.infrastructure.database.models.ticket_status import TicketStatus
from app.infrastructure.database.models.user import User


class SqlAlchemyAutomaticTicketAdapter:
    def __init__(self, db: Session) -> None:
        self.db = db

    def system_name(self, system_id: int) -> str | None:
        system = self.db.get(System, system_id)
        return system.nombre if system and system.activo else None

    def active_category_id(self, name: str) -> int | None:
        return self.db.scalar(
            select(Category.id).where(func.upper(Category.nombre) == name.upper(), Category.activo.is_(True))
        )

    def priority_id(self, name: str) -> int | None:
        return self.db.scalar(select(Priority.id).where(func.upper(Priority.nombre) == name.upper()))

    def technician_candidates(self) -> list[TechnicianCandidate]:
        users = list(self.db.scalars(
            select(User)
            .join(Role, User.rol_id == Role.id)
            .where(Role.nombre == RoleName.TECNICO.value)
            .order_by(User.id)
            .with_for_update(of=User)
        ).all())
        loads = dict(self.db.execute(
            select(Ticket.tecnico_asignado_id, func.count(Ticket.id))
            .join(TicketStatus, Ticket.estado_id == TicketStatus.id)
            .where(
                Ticket.tecnico_asignado_id.is_not(None),
                Ticket.es_historico.is_(False),
                TicketStatus.nombre.in_(TECHNICIAN_WORKLOAD_STATUSES),
            )
            .group_by(Ticket.tecnico_asignado_id)
        ).all())
        return [
            TechnicianCandidate(user.id, f"{user.nombres} {user.apellidos}".strip(), user.activo, int(loads.get(user.id, 0)))
            for user in users
        ]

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
    ) -> None:
        ticket = self.db.get(Ticket, ticket_id)
        assigned = self.db.scalar(select(TicketStatus).where(TicketStatus.nombre == TicketStatusName.ASIGNADO.value))
        if ticket is None or ticket.estado.nombre != TicketStatusName.PENDIENTE.value or ticket.tecnico_asignado_id is not None or assigned is None:
            raise RuntimeError("El ticket no esta listo para asignacion automatica.")
        ticket.categoria_predicha_id = category_id
        ticket.categoria_final_id = category_id
        ticket.prioridad_sugerida_id = priority_id
        ticket.prioridad_final_id = priority_id
        ticket.tecnico_sugerido_id = suggested_technician_id
        ticket.tecnico_asignado_id = assigned_technician_id
        uses_margins = bool(prediction.category_margins and prediction.priority_margins)
        if uses_margins:
            if prediction.category_probabilities or prediction.priority_probabilities or not any(
                item.label == prediction.category for item in prediction.category_margins
            ) or not any(item.label == prediction.priority for item in prediction.priority_margins):
                raise ServiceUnavailableError("La prediccion automatica no produjo resultados validos.")
            # LinearSVC no entrega probabilidades calibradas: no publicar un margen como confianza.
            ticket.confianza_clasificacion = None
        else:
            category_probability = next(
                (item.probability for item in prediction.category_probabilities if item.label == prediction.category), None
            )
            if category_probability is None or prediction.category_margins or prediction.priority_margins:
                raise ServiceUnavailableError("La prediccion automatica no produjo una categoria valida.")
            ticket.confianza_clasificacion = Decimal(str(category_probability)).quantize(Decimal("0.0001"))
        ticket.estado_id = assigned.id
        ticket.fecha_clasificacion = predicted_at
        ticket.fecha_asignacion = predicted_at
        ticket.fecha_actualizacion = predicted_at
        self.db.add(TicketMlPrediction(
            ticket_id=ticket_id,
            modelo_version=prediction.model_version,
            fecha_prediccion=predicted_at,
            margenes={
                "modelo": prediction.algorithm,
                "tipo": "mixto" if uses_margins else "predict_proba",
                "tipos": {"categoria": "decision_function", "prioridad": "decision_function", "tecnicos": "predict_proba"} if uses_margins else None,
                "categoria": ([{"etiqueta": item.label, "margen": item.margin} for item in prediction.category_margins]
                              if uses_margins else [{"etiqueta": item.label, "probabilidad": item.probability} for item in prediction.category_probabilities]),
                "prioridad": ([{"etiqueta": item.label, "margen": item.margin} for item in prediction.priority_margins]
                              if uses_margins else [{"etiqueta": item.label, "probabilidad": item.probability} for item in prediction.priority_probabilities]),
                "tecnicos": [{"etiqueta": item.label, "probabilidad": item.probability} for item in prediction.technician_ranking],
                "asignacion_inicial": {
                    "tecnico_id": assigned_technician_id,
                    "criterio": "ranking_ml_con_brecha_carga_1",
                    "candidatos": [
                        {"tecnico_id": item.id, "activo": item.active, "carga_activa": item.active_load}
                        for item in ranked_candidates
                    ],
                },
            },
        ))
        self.db.flush()
