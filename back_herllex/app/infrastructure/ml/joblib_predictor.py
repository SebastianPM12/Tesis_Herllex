import hashlib
import json
import logging
from functools import lru_cache
from math import isclose, isfinite
from pathlib import Path

import joblib

from app.application.exceptions import ServiceUnavailableError
from app.application.ports.ml_prediction import LabelProbability, TicketPrediction
from app.infrastructure.config import BASE_DIR


logger = logging.getLogger("herlles.ml")
MODEL_DIR = BASE_DIR / "app" / "infrastructure" / "ml" / "models"
MODEL_REPORT = "informe_reentrenamiento.json"
MODEL_ALGORITHM = "Logistic Regression + TF-IDF"
MODEL_VERSION = "lr-final-v2"
EXPECTED_HASHES = {
    MODEL_REPORT: "9e0027e6be0a198633b61e2914a8ccbaf713e4022de0c3728990ffa292ecd6ca",
    "modelo_lr_categorizacion_final.joblib": "f9f481ee00bfffa8bfe714d7c32a834b1dff8cbb99c46ef8ab8d9de589a6f355",
    "modelo_lr_priorizacion_final.joblib": "23f03a66194ca911c78e180a12812911183f03aebb849107520bda7434e1a130",
    "modelo_lr_asignacion_final.joblib": "73efaa599ee4204eec9a5430eedc0dd6835213da1b83c3c9af8abf7df6b49534",
}
MODEL_FILES = {
    "categorizacion": "modelo_lr_categorizacion_final.joblib",
    "priorizacion": "modelo_lr_priorizacion_final.joblib",
    "asignacion": "modelo_lr_asignacion_final.joblib",
}
MODEL_FEATURES = {"categorizacion": "texto", "priorizacion": "texto", "asignacion": "texto_asignacion"}


def _checked_file(name: str) -> Path:
    path = MODEL_DIR / name
    if MODEL_DIR.is_symlink() or path.is_symlink() or not path.is_file() or path.resolve().parent != MODEL_DIR.resolve():
        raise FileNotFoundError(name)
    if hashlib.sha256(path.read_bytes()).hexdigest() != EXPECTED_HASHES[name]:
        raise ValueError(f"Checksum incorrecto para {name}")
    return path


@lru_cache(maxsize=1)
def _models():
    try:
        report = json.loads(_checked_file(MODEL_REPORT).read_text(encoding="utf-8"))
        if report.get("n_registros") != 576 or report.get("uso") != "implementacion" or report.get("evaluacion_independiente_final") is not False:
            raise ValueError("Informe de modelos no reconocido")
        loaded = {}
        for name, filename in MODEL_FILES.items():
            spec = report["modelos"][name]
            if spec["archivo"] != filename or spec["sha256"] != EXPECTED_HASHES[filename]:
                raise ValueError(f"Artefacto no coincide con el informe: {name}")
            bundle = joblib.load(_checked_file(filename))
            model = bundle["model"]
            expected = spec["clases"]
            if (
                bundle["tarea"] != name
                or bundle["feature"] != MODEL_FEATURES[name]
                or bundle["dataset_sha256"] != report["dataset_sha256"]
                or bundle["n_train"] != 576
                or bundle["n_test"] != 0
                or list(map(str, bundle["labels"])) != expected
                or list(map(str, model.classes_)) != expected
                or not callable(getattr(model, "predict_proba", None))
            ):
                raise ValueError(f"Clases o interfaz invalidas para {name}")
            loaded[name] = model
        return MODEL_ALGORITHM, MODEL_VERSION, loaded
    except Exception as exc:
        logger.exception("No se pudieron cargar los modelos ML controlados")
        raise ServiceUnavailableError("Los modelos de gestion automatica no estan disponibles.") from exc


def _probabilities(model, text: str) -> tuple[LabelProbability, ...]:
    values = model.predict_proba([text])
    if len(values) != 1 or len(values[0]) != len(model.classes_):
        raise ServiceUnavailableError("La prediccion automatica no produjo resultados validos.")
    result = tuple(LabelProbability(str(label), float(value)) for label, value in zip(model.classes_, values[0]))
    if not all(isfinite(item.probability) and 0 <= item.probability <= 1 for item in result) or not isclose(
        sum(item.probability for item in result), 1.0, abs_tol=1e-6
    ):
        raise ServiceUnavailableError("La prediccion automatica no produjo resultados validos.")
    return result


class JoblibTicketPredictor:
    def predict(self, *, system_name: str, title: str, description: str) -> TicketPrediction:
        algorithm, version, models = _models()
        text = f"{title.strip()}. {description.strip()}"
        assignment_text = f"{system_name.strip()}. {text}"
        try:
            category = str(models["categorizacion"].predict([text])[0])
            priority = str(models["priorizacion"].predict([text])[0])
            category_probabilities = _probabilities(models["categorizacion"], text)
            priority_probabilities = _probabilities(models["priorizacion"], text)
            ranking = tuple(sorted(_probabilities(models["asignacion"], assignment_text), key=lambda item: item.probability, reverse=True))
            if category != max(category_probabilities, key=lambda item: item.probability).label or priority != max(
                priority_probabilities, key=lambda item: item.probability
            ).label:
                raise ValueError("Prediccion fuera de las clases del modelo")
            return TicketPrediction(algorithm, version, category, priority, category_probabilities, priority_probabilities, ranking)
        except ServiceUnavailableError:
            raise
        except Exception as exc:
            logger.exception("Fallo la inferencia ML")
            raise ServiceUnavailableError("La prediccion automatica no esta disponible.") from exc
