from sqlalchemy import func, select

from app.application.exceptions import ServiceUnavailableError
from app.application.ports.ml_prediction import LabelMargin, TicketPrediction
from app.infrastructure.database.models.category import Category
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.priority import Priority
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.ticket_history import TicketHistory
from app.infrastructure.database.models.ticket_ml_prediction import TicketMlPrediction
from app.infrastructure.database.models.ticket_ml_review import TicketMlReview
from app.infrastructure.database.models.ticket_status import TicketStatus
from app.infrastructure.database.models.notification import Notification
from app.infrastructure.database.models.user import User
from app.infrastructure.ml import joblib_predictor
from app.infrastructure.ml.joblib_predictor import JoblibTicketPredictor
from app.main import app
from app.presentation.api.dependencies.ml import get_managed_ticket_creator, get_ticket_predictor
from conftest import TestingSessionLocal, auth_headers, get_first_system


LABELS = ("Angel Garc\u00eda", "Miguel Guti\u00e9rrez", "Dario Espinoza")


class FakePredictor:
    def predict(self, *, system_name: str, title: str, description: str) -> TicketPrediction:
        assert system_name == "Sistema Automotriz"
        return TicketPrediction(
            algorithm="Linear SVM + TF-IDF",
            model_version="v1",
            category="ERROR",
            priority="MEDIA",
            category_margins=(LabelMargin("ERROR", 0.7), LabelMargin("MEJORA", -0.2)),
            priority_margins=(LabelMargin("MEDIA", 0.4), LabelMargin("ALTA", -0.1)),
            technician_ranking=(
                LabelMargin(LABELS[0], 0.9),
                LabelMargin(LABELS[1], 0.1),
                LabelMargin(LABELS[2], -0.5),
            ),
        )


def _enable_auto() -> None:
    app.dependency_overrides.pop(get_managed_ticket_creator, None)
    app.dependency_overrides[get_ticket_predictor] = lambda: FakePredictor()


def _seed_model_technicians() -> dict[str, int]:
    db = TestingSessionLocal()
    try:
        role = db.scalar(select(Role).where(Role.nombre == "TECNICO"))
        assert role is not None
        for index, label in enumerate(LABELS):
            first, last = label.split(" ", 1)
            db.add(User(
                cliente_id=None, rol_id=role.id, nombres=first, apellidos=last,
                correo=f"modelo{index}@example.com", password_hash="not-used-in-this-test", activo=True,
            ))
        db.commit()
        return {
            f"{user.nombres} {user.apellidos}": user.id
            for user in db.scalars(select(User).where(User.correo.like("modelo%@example.com"))).all()
        }
    finally:
        db.close()


def _create(client):
    return client.post(
        "/api/tickets",
        headers=auth_headers(client, "cliente@demo.com"),
        json={"sistema_id": get_first_system(), "titulo": "Error al guardar factura", "descripcion": "La factura no se puede guardar."},
    )


def test_bundled_models_load_and_rank_real_decision_margins():
    prediction = JoblibTicketPredictor().predict(
        system_name="OptyFab ERP", title="Error al guardar factura", description="No se puede guardar la factura."
    )
    assert prediction.model_version == "v1"
    assert prediction.algorithm == "Linear SVM + TF-IDF"
    assert prediction.category in {"CONFIGURACION", "DOCUMENTACION", "ERROR", "MEJORA", "RENDIMIENTO", "REQUERIMIENTO", "SEGURIDAD"}
    assert prediction.priority in {"BAJA", "MEDIA", "ALTA", "CRITICA"}
    assert {item.label for item in prediction.technician_ranking} == set(LABELS)
    assert len(prediction.technician_ranking) == 3
    assert list(prediction.technician_ranking) == sorted(prediction.technician_ranking, key=lambda item: item.margin, reverse=True)
    assert any(item.margin < 0 for item in prediction.technician_ranking)


def test_auto_creation_persists_prediction_and_supervisor_can_correct_final_values(client):
    ids = _seed_model_technicians()
    _enable_auto()
    created = _create(client)
    assert created.status_code == 201, created.text
    ticket = created.json()
    assert ticket["estado"] == "ASIGNADO"
    assert ticket["tecnico_asignado_id"] == ids[LABELS[0]]
    assert ticket["tecnico_sugerido_id"] == ids[LABELS[0]]
    assert ticket["categoria_predicha"] == ticket["categoria_final"] == "ERROR"
    assert ticket["prioridad_sugerida"] == ticket["prioridad_final"] == "MEDIA"
    assert ticket["confianza_clasificacion"] is None

    db = TestingSessionLocal()
    try:
        stored = db.scalar(select(TicketMlPrediction).where(TicketMlPrediction.ticket_id == ticket["id"]))
        assert stored is not None and stored.modelo_version == "v1" and stored.fecha_prediccion is not None
        assert stored.margenes["tipo"] == "decision_function"
        assert stored.margenes["modelo"] == "Linear SVM + TF-IDF"
        assert stored.margenes["asignacion_inicial"]["tecnico_id"] == ids[LABELS[0]]
        assert [item["etiqueta"] for item in stored.margenes["tecnicos"]] == list(LABELS)
        assert db.scalar(select(func.count(TicketHistory.id)).where(TicketHistory.ticket_id == ticket["id"])) == 4
        consulta_id = db.scalar(select(Category.id).where(Category.nombre == "CONSULTA"))
        alta_id = db.scalar(select(Priority.id).where(Priority.nombre == "ALTA"))
    finally:
        db.close()

    customer = auth_headers(client, "cliente@demo.com")
    technician = auth_headers(client, "tecnico@herlles.com")
    admin = auth_headers(client, "admin@herlles.com")
    corrections = (
        ("clasificacion", {"categoria_final_id": consulta_id}),
        ("prioridad", {"prioridad_final_id": alta_id}),
        ("asignacion", {"tecnico_asignado_id": ids[LABELS[2]]}),
    )
    for headers in (customer, technician, admin):
        for endpoint, payload in corrections:
            assert client.patch(f"/api/tickets/{ticket['id']}/{endpoint}", headers=headers, json=payload).status_code == 403
    unchanged = client.get(f"/api/tickets/{ticket['id']}", headers=admin).json()
    assert unchanged["categoria_final"] == "ERROR"
    assert unchanged["prioridad_final"] == "MEDIA"
    assert unchanged["tecnico_asignado_id"] == ids[LABELS[0]]
    assert len(unchanged["historial"]) == 4
    supervisor = auth_headers(client, "supervisor@herlles.com")
    assert client.patch(f"/api/tickets/{ticket['id']}/clasificacion", headers=supervisor, json={"categoria_final_id": consulta_id}).status_code == 200
    assert client.patch(f"/api/tickets/{ticket['id']}/prioridad", headers=supervisor, json={"prioridad_final_id": alta_id}).status_code == 200
    reassigned = client.patch(f"/api/tickets/{ticket['id']}/asignacion", headers=supervisor, json={"tecnico_asignado_id": ids[LABELS[2]]})
    assert reassigned.status_code == 200
    final = reassigned.json()
    assert final["categoria_predicha"] == "ERROR" and final["categoria_final"] == "CONSULTA"
    assert final["prioridad_sugerida"] == "MEDIA" and final["prioridad_final"] == "ALTA"
    assert final["tecnico_sugerido_id"] == ids[LABELS[0]] and final["tecnico_asignado_id"] == ids[LABELS[2]]
    audit = client.get(f"/api/tickets/{ticket['id']}/revisiones-ml", headers=supervisor)
    assert audit.status_code == 200
    assert [row["resultado"] for row in audit.json()] == ["CORREGIDO", "CORREGIDO", "CORREGIDO"]
    assert [row["categoria_final_nombre"] for row in audit.json()] == ["CONSULTA", "CONSULTA", "CONSULTA"]
    assert [row["prioridad_final_nombre"] for row in audit.json()] == ["MEDIA", "ALTA", "ALTA"]
    assert [row["tecnico_final_id"] for row in audit.json()] == [ids[LABELS[0]], ids[LABELS[0]], ids[LABELS[2]]]
    db = TestingSessionLocal()
    try:
        prediction_after_corrections = db.scalar(select(TicketMlPrediction).where(TicketMlPrediction.ticket_id == ticket["id"]))
        assert prediction_after_corrections.modelo_version == "v1"
        assert prediction_after_corrections.margenes["asignacion_inicial"]["tecnico_id"] == ids[LABELS[0]]
        assert [item["etiqueta"] for item in prediction_after_corrections.margenes["tecnicos"]] == list(LABELS)
        event_types = set(db.scalars(select(TicketHistory.tipo_evento).where(TicketHistory.ticket_id == ticket["id"])).all())
        assert {"PREDICCION_ML", "CLASIFICACION_VALIDADA", "CAMBIO_PRIORIDAD", "ASIGNACION_TECNICO"} <= event_types
    finally:
        db.close()


def test_supervisor_can_confirm_ml_values_without_changing_prediction_or_operational_flow(client):
    ids = _seed_model_technicians()
    _enable_auto()
    ticket = _create(client).json()
    payload = {
        "categoria_final_id": ticket["categoria_final_id"],
        "prioridad_final_id": ticket["prioridad_final_id"],
        "tecnico_asignado_id": ids[LABELS[0]],
    }
    for email in ("admin@herlles.com", "tecnico@herlles.com", "cliente@demo.com"):
        response = client.post(f"/api/tickets/{ticket['id']}/revision-ml", headers=auth_headers(client, email), json=payload)
        assert response.status_code == 403
        assert client.get(f"/api/tickets/{ticket['id']}/revisiones-ml", headers=auth_headers(client, email)).status_code == 403

    supervisor = auth_headers(client, "supervisor@herlles.com")
    confirmed = client.post(f"/api/tickets/{ticket['id']}/revision-ml", headers=supervisor, json=payload)
    assert confirmed.status_code == 200, confirmed.text
    assert confirmed.json()["categoria_predicha_id"] == ticket["categoria_predicha_id"]
    assert confirmed.json()["tecnico_sugerido_id"] == ticket["tecnico_sugerido_id"]
    reviews = [event for event in confirmed.json()["historial"] if event["tipo_evento"].startswith("REVISION_ML_")]
    assert len(reviews) == 1
    assert reviews[0]["tipo_evento"] == "REVISION_ML_VALIDADA"
    assert reviews[0]["usuario_id"] is not None and reviews[0]["fecha"]
    listed = client.get(f"/api/tickets/{ticket['id']}/revisiones-ml", headers=supervisor)
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    review = listed.json()[0]
    assert review["resultado"] == "VALIDADO"
    assert review["supervisor_nombre"] == "Sofia Supervisora"
    assert review["categoria_final_id"] == ticket["categoria_final_id"]
    assert review["prioridad_final_id"] == ticket["prioridad_final_id"]
    assert review["tecnico_final_id"] == ids[LABELS[0]]
    assert review["fecha"]

    malformed = client.post(f"/api/tickets/{ticket['id']}/revision-ml", headers=supervisor, json={"rol_id": 1})
    assert malformed.status_code == 422

    db = TestingSessionLocal()
    try:
        db.get(User, ids[LABELS[1]]).activo = False
        db.commit()
    finally:
        db.close()
    inactive = client.post(f"/api/tickets/{ticket['id']}/revision-ml", headers=supervisor, json={**payload, "tecnico_asignado_id": ids[LABELS[1]]})
    assert inactive.status_code == 422
    assert client.get(f"/api/tickets/{ticket['id']}", headers=supervisor).json()["tecnico_asignado_id"] == ids[LABELS[0]]


def test_ml_review_keeps_immutable_snapshots_across_validation_and_multiple_corrections(client):
    ids = _seed_model_technicians()
    _enable_auto()
    ticket = _create(client).json()
    db = TestingSessionLocal()
    try:
        category_id = db.scalar(select(Category.id).where(Category.nombre == "CONFIGURACION"))
        priority_id = db.scalar(select(Priority.id).where(Priority.nombre == "ALTA"))
        original_prediction = db.scalar(select(TicketMlPrediction).where(TicketMlPrediction.ticket_id == ticket["id"]))
        original_metadata = dict(original_prediction.margenes)
        original_version = original_prediction.modelo_version
    finally:
        db.close()

    supervisor = auth_headers(client, "supervisor@herlles.com")
    base = {
        "categoria_final_id": ticket["categoria_final_id"],
        "prioridad_final_id": ticket["prioridad_final_id"],
        "tecnico_asignado_id": ids[LABELS[0]],
    }
    first = client.post(f"/api/tickets/{ticket['id']}/revision-ml", headers=supervisor, json=base)
    assert first.status_code == 200, first.text
    second = client.post(f"/api/tickets/{ticket['id']}/revision-ml", headers=supervisor, json={**base, "categoria_final_id": category_id, "prioridad_final_id": priority_id})
    assert second.status_code == 200, second.text
    third = client.post(f"/api/tickets/{ticket['id']}/revision-ml", headers=supervisor, json={**base, "categoria_final_id": category_id, "prioridad_final_id": priority_id, "tecnico_asignado_id": ids[LABELS[2]]})
    assert third.status_code == 200, third.text
    assert third.json()["categoria_predicha_id"] == ticket["categoria_predicha_id"]
    assert third.json()["prioridad_sugerida_id"] == ticket["prioridad_sugerida_id"]
    assert third.json()["tecnico_sugerido_id"] == ids[LABELS[0]]
    assert third.json()["tecnico_asignado_id"] == ids[LABELS[2]]

    response = client.get(f"/api/tickets/{ticket['id']}/revisiones-ml", headers=supervisor)
    assert response.status_code == 200
    rows = response.json()
    assert [row["resultado"] for row in rows] == ["VALIDADO", "CORREGIDO", "CORREGIDO"]
    assert [(row["categoria_anterior_id"], row["categoria_final_id"]) for row in rows] == [
        (ticket["categoria_final_id"], ticket["categoria_final_id"]),
        (ticket["categoria_final_id"], category_id),
        (category_id, category_id),
    ]
    assert [(row["tecnico_anterior_id"], row["tecnico_final_id"]) for row in rows] == [
        (ids[LABELS[0]], ids[LABELS[0]]),
        (ids[LABELS[0]], ids[LABELS[0]]),
        (ids[LABELS[0]], ids[LABELS[2]]),
    ]
    assert rows[0]["categoria_final_nombre"] == "ERROR"
    assert rows[1]["categoria_final_nombre"] == "CONFIGURACION"
    assert rows[2]["tecnico_anterior_nombre"] == LABELS[0]
    assert rows[2]["tecnico_final_nombre"] == LABELS[2]
    assert all(row["supervisor_nombre"] == "Sofia Supervisora" and row["fecha"] for row in rows)
    history = third.json()["historial"]
    assert sum(item["tipo_evento"] == "REVISION_ML_VALIDADA" for item in history) == 1
    assert sum(item["tipo_evento"] == "REVISION_ML_CORREGIDA" for item in history) == 2
    assert any(item["tipo_evento"] == "ASIGNACION_TECNICO" for item in history)

    db = TestingSessionLocal()
    try:
        prediction = db.scalar(select(TicketMlPrediction).where(TicketMlPrediction.ticket_id == ticket["id"]))
        assert prediction.modelo_version == original_version
        assert prediction.margenes == original_metadata
        assert db.scalar(select(func.count(TicketMlReview.id)).where(TicketMlReview.ticket_id == ticket["id"])) == 3
    finally:
        db.close()



def test_ml_review_rejects_ticket_without_prediction(client):
    ticket = _create(client).json()
    assert ticket["categoria_predicha_id"] is None
    response = client.post(
        f"/api/tickets/{ticket['id']}/revision-ml",
        headers=auth_headers(client, "supervisor@herlles.com"),
        json={"categoria_final_id": 1, "prioridad_final_id": 1, "tecnico_asignado_id": 1},
    )
    assert response.status_code == 422
    assert "prediccion ML" in response.json()["detail"]

def test_supervisor_ml_review_corrects_all_values_atomically_and_keeps_original_prediction(client, monkeypatch):
    from app.infrastructure.tickets.sqlalchemy_uow import SqlAlchemyTicketUnitOfWork

    ids = _seed_model_technicians()
    _enable_auto()
    ticket = _create(client).json()
    db = TestingSessionLocal()
    try:
        category_id = db.scalar(select(Category.id).where(Category.nombre == "CONFIGURACION"))
        priority_id = db.scalar(select(Priority.id).where(Priority.nombre == "ALTA"))
    finally:
        db.close()
    payload = {
        "categoria_final_id": category_id,
        "prioridad_final_id": priority_id,
        "tecnico_asignado_id": ids[LABELS[2]],
    }
    supervisor = auth_headers(client, "supervisor@herlles.com")
    corrected = client.post(f"/api/tickets/{ticket['id']}/revision-ml", headers=supervisor, json=payload)
    assert corrected.status_code == 200, corrected.text
    final = corrected.json()
    assert final["categoria_final"] == "CONFIGURACION" and final["categoria_predicha"] == "ERROR"
    assert final["prioridad_final"] == "ALTA" and final["prioridad_sugerida"] == "MEDIA"
    assert final["tecnico_asignado_id"] == ids[LABELS[2]] and final["tecnico_sugerido_id"] == ids[LABELS[0]]
    assert final["estado"] == "ASIGNADO"
    assert sum(item["tipo_evento"] == "REVISION_ML_CORREGIDA" for item in final["historial"]) == 1

    db = TestingSessionLocal()
    try:
        original = db.scalar(select(TicketMlPrediction).where(TicketMlPrediction.ticket_id == ticket["id"]))
        assert original.margenes["asignacion_inicial"]["tecnico_id"] == ids[LABELS[0]]
    finally:
        db.close()

    second = _create(client).json()
    db = TestingSessionLocal()
    try:
        initial_history_count = db.scalar(select(func.count(TicketHistory.id)).where(TicketHistory.ticket_id == second["id"]))
    finally:
        db.close()
    old_add_history = SqlAlchemyTicketUnitOfWork.add_history

    def fail_review_history(self, ticket_id, actor_id, event, description, *args):
        if event == "REVISION_ML_CORREGIDA":
            raise RuntimeError("audit unavailable")
        return old_add_history(self, ticket_id, actor_id, event, description, *args)

    monkeypatch.setattr(SqlAlchemyTicketUnitOfWork, "add_history", fail_review_history)
    try:
        client.post(f"/api/tickets/{second['id']}/revision-ml", headers=supervisor, json=payload)
    except RuntimeError as exc:
        assert str(exc) == "audit unavailable"
    else:
        raise AssertionError("The audit failure did not propagate")
    db = TestingSessionLocal()
    try:
        stored = db.get(Ticket, second["id"])
        assert stored.categoria_final_id == second["categoria_final_id"]
        assert stored.prioridad_final_id == second["prioridad_final_id"]
        assert stored.tecnico_asignado_id == second["tecnico_asignado_id"]
        assert db.scalar(select(func.count(TicketHistory.id)).where(TicketHistory.ticket_id == second["id"])) == initial_history_count
        assert db.scalar(select(func.count(TicketMlReview.id)).where(TicketMlReview.ticket_id == second["id"])) == 0
    finally:
        db.close()


def test_failed_ml_review_snapshot_rolls_back_ticket_and_history(client, monkeypatch):
    from app.infrastructure.tickets.sqlalchemy_uow import SqlAlchemyTicketUnitOfWork

    ids = _seed_model_technicians()
    _enable_auto()
    ticket = _create(client).json()
    db = TestingSessionLocal()
    try:
        category_id = db.scalar(select(Category.id).where(Category.nombre == "CONFIGURACION"))
        original_history_count = db.scalar(select(func.count(TicketHistory.id)).where(TicketHistory.ticket_id == ticket["id"]))
        original_notification_count = db.scalar(select(func.count(Notification.id)).where(Notification.ticket_id == ticket["id"]))
    finally:
        db.close()

    def fail_snapshot(*args, **kwargs):
        raise RuntimeError("review snapshot unavailable")

    monkeypatch.setattr(SqlAlchemyTicketUnitOfWork, "add_ml_review", fail_snapshot)
    try:
        client.post(
            f"/api/tickets/{ticket['id']}/revision-ml",
            headers=auth_headers(client, "supervisor@herlles.com"),
            json={"categoria_final_id": category_id, "prioridad_final_id": ticket["prioridad_final_id"], "tecnico_asignado_id": ids[LABELS[2]]},
        )
    except RuntimeError as exc:
        assert str(exc) == "review snapshot unavailable"
    else:
        raise AssertionError("The snapshot failure did not propagate")

    db = TestingSessionLocal()
    try:
        stored = db.get(Ticket, ticket["id"])
        assert stored.categoria_final_id == ticket["categoria_final_id"]
        assert stored.prioridad_final_id == ticket["prioridad_final_id"]
        assert stored.tecnico_asignado_id == ticket["tecnico_asignado_id"]
        assert db.scalar(select(func.count(TicketMlReview.id)).where(TicketMlReview.ticket_id == ticket["id"])) == 0
        assert db.scalar(select(func.count(TicketHistory.id)).where(TicketHistory.ticket_id == ticket["id"])) == original_history_count
        assert db.scalar(select(func.count(Notification.id)).where(Notification.ticket_id == ticket["id"])) == original_notification_count
    finally:
        db.close()


def test_technician_can_start_assigned_ticket_before_any_ml_review(client):
    _seed_model_technicians()
    _enable_auto()
    ticket = _create(client).json()
    db = TestingSessionLocal()
    try:
        technician = db.scalar(select(User).where(User.correo == "tecnico@herlles.com"))
        db.get(Ticket, ticket["id"]).tecnico_asignado_id = technician.id
        in_progress = db.scalar(select(TicketStatus).where(TicketStatus.nombre == "EN_PROCESO"))
        in_progress_id = in_progress.id
        db.commit()
    finally:
        db.close()
    response = client.patch(
        f"/api/tickets/{ticket['id']}/estado",
        headers=auth_headers(client, "tecnico@herlles.com"),
        json={"estado_id": in_progress_id},
    )
    assert response.status_code == 200, response.text
    assert response.json()["estado"] == "EN_PROCESO"
    db = TestingSessionLocal()
    try:
        assert db.scalar(select(func.count(TicketMlReview.id)).where(TicketMlReview.ticket_id == ticket["id"])) == 0
    finally:
        db.close()


def test_auto_assignment_uses_only_active_states_for_load(client):
    ids = _seed_model_technicians()
    _enable_auto()
    first = _create(client)
    second = _create(client)
    assert first.status_code == second.status_code == 201
    assert first.json()["tecnico_asignado_id"] == ids[LABELS[0]]
    # With a one-ticket load gap, the highest ML-ranked technician still wins.
    assert second.json()["tecnico_asignado_id"] == ids[LABELS[0]]

    db = TestingSessionLocal()
    try:
        in_progress_id = db.scalar(select(TicketStatus.id).where(TicketStatus.nombre == "EN_PROCESO"))
        resolved_id = db.scalar(select(TicketStatus.id).where(TicketStatus.nombre == "RESUELTO"))
        first_row = db.get(Ticket, first.json()["id"])
        first_row.estado_id = in_progress_id
        db.commit()
    finally:
        db.close()
    third = _create(client)
    assert third.status_code == 201
    # A gap of two active tickets excludes the first rank; the next ML rank wins.
    assert third.json()["tecnico_asignado_id"] == ids[LABELS[1]]

    db = TestingSessionLocal()
    try:
        first_row = db.get(Ticket, first.json()["id"])
        first_row.estado_id = resolved_id
        db.commit()
    finally:
        db.close()
    fourth = _create(client)
    assert fourth.status_code == 201
    assert fourth.json()["tecnico_asignado_id"] == ids[LABELS[0]]


def test_equal_load_uses_ml_ranking_as_tiebreaker(client):
    ids = _seed_model_technicians()
    _enable_auto()
    created = _create(client)
    assert created.status_code == 201
    assert created.json()["tecnico_asignado_id"] == ids[LABELS[0]]


def test_late_notification_failure_rolls_back_ticket_and_prediction(client, monkeypatch):
    from app.infrastructure.tickets.sqlalchemy_uow import SqlAlchemyTicketUnitOfWork

    _seed_model_technicians()
    _enable_auto()

    def fail_notification(*args, **kwargs):
        raise RuntimeError("notification failure")

    monkeypatch.setattr(SqlAlchemyTicketUnitOfWork, "add_notification", fail_notification)
    try:
        _create(client)
    except RuntimeError as exc:
        assert str(exc) == "notification failure"
    else:
        raise AssertionError("The notification failure did not propagate")

    db = TestingSessionLocal()
    try:
        assert db.scalar(select(func.count(Ticket.id))) == 0
        assert db.scalar(select(func.count(TicketMlPrediction.id))) == 0
        assert db.scalar(select(func.count(TicketHistory.id))) == 0
        assert db.scalar(select(func.count(Notification.id))) == 0
    finally:
        db.close()


def test_inactive_predicted_technician_is_not_assigned(client):
    ids = _seed_model_technicians()
    db = TestingSessionLocal()
    try:
        db.get(User, ids[LABELS[0]]).activo = False
        db.commit()
    finally:
        db.close()
    _enable_auto()
    response = _create(client)
    assert response.status_code == 201
    assert response.json()["tecnico_sugerido_id"] == ids[LABELS[0]]
    assert response.json()["tecnico_asignado_id"] == ids[LABELS[1]]


def test_admin_creation_uses_automatic_flow_for_selected_client(client):
    _seed_model_technicians()
    _enable_auto()
    db = TestingSessionLocal()
    try:
        client_id = db.scalar(select(Client.id))
    finally:
        db.close()
    response = client.post(
        "/api/tickets", headers=auth_headers(client, "admin@herlles.com"),
        json={
            "cliente_id": client_id,
            "sistema_id": get_first_system(),
            "titulo": "Falla de acceso al sistema",
            "descripcion": "No se puede iniciar sesion en la plataforma.",
        },
    )
    assert response.status_code == 201
    assert response.json()["cliente_id"] == client_id
    assert response.json()["estado"] == "ASIGNADO"


def test_client_cannot_create_automatic_ticket_for_unrelated_system(client):
    db = TestingSessionLocal()
    try:
        other = System(nombre="Sistema no asociado", activo=True)
        db.add(other)
        db.commit()
        other_id = other.id
    finally:
        db.close()
    _enable_auto()
    response = client.post(
        "/api/tickets", headers=auth_headers(client, "cliente@demo.com"),
        json={"sistema_id": other_id, "titulo": "Error en otro sistema", "descripcion": "No debe permitirse este ticket."},
    )
    assert response.status_code == 404
    db = TestingSessionLocal()
    try:
        assert db.scalar(select(func.count(Ticket.id))) == 0
    finally:
        db.close()


def test_missing_model_label_returns_503_and_rolls_back_ticket(client):
    _enable_auto()
    response = _create(client)
    assert response.status_code == 503
    db = TestingSessionLocal()
    try:
        assert db.scalar(select(func.count(Ticket.id))) == 0
        assert db.scalar(select(func.count(TicketMlPrediction.id))) == 0
    finally:
        db.close()


def test_ambiguous_model_label_is_not_assigned(client):
    _seed_model_technicians()
    db = TestingSessionLocal()
    try:
        role = db.scalar(select(Role).where(Role.nombre == "TECNICO"))
        db.add(User(
            cliente_id=None, rol_id=role.id, nombres="Angel", apellidos="Garc\u00eda",
            correo="angel.duplicado@example.com", password_hash="not-used-in-this-test", activo=True,
        ))
        db.commit()
    finally:
        db.close()
    _enable_auto()
    assert _create(client).status_code == 503
    db = TestingSessionLocal()
    try:
        assert db.scalar(select(func.count(Ticket.id))) == 0
    finally:
        db.close()


def test_prediction_failure_rolls_back_ticket(client):
    class FailingPredictor:
        def predict(self, **kwargs):
            raise ServiceUnavailableError("Los modelos no estan disponibles.")

    _enable_auto()
    app.dependency_overrides[get_ticket_predictor] = lambda: FailingPredictor()
    response = _create(client)
    assert response.status_code == 503
    db = TestingSessionLocal()
    try:
        assert db.scalar(select(func.count(Ticket.id))) == 0
        assert db.scalar(select(func.count(TicketHistory.id))) == 0
    finally:
        db.close()


def test_missing_artifact_returns_controlled_error(monkeypatch, tmp_path):
    joblib_predictor._models.cache_clear()
    monkeypatch.setattr(joblib_predictor, "MODEL_DIR", tmp_path)
    try:
        try:
            JoblibTicketPredictor().predict(system_name="Sistema", title="Error", description="Descripcion")
        except ServiceUnavailableError:
            pass
        else:
            raise AssertionError("Faltaba un modelo y no se rechazo la inferencia")
    finally:
        joblib_predictor._models.cache_clear()
