import hashlib
import json
import logging
from functools import lru_cache
from math import isfinite
from pathlib import Path

import joblib

from app.application.exceptions import ServiceUnavailableError
from app.application.ports.ml_prediction import LabelMargin, TicketPrediction
from app.infrastructure.config import BASE_DIR


logger = logging.getLogger("herlles.ml")
MODEL_DIR = BASE_DIR / "app" / "infrastructure" / "ml" / "models"
EXPECTED_HASHES = {
    "metadata_modelos_produccion_v1.json": "edd7df82fe020e6c8d5f59e10b67a7f51f61f6422151ce8c1ebfd1893a98ab8f",
    "modelo_svm_categorizacion_produccion_v1.joblib": "5a58c90af65495711b83f35fe429f878cb0c0df3b535e0428c47ed6446a48699",
    "modelo_svm_priorizacion_produccion_v1.joblib": "ca85d14cccc7724cea552892caac40d1c6c3f969239d3f173ad8dcdc4225aa0b",
    "modelo_svm_asignacion_produccion_v1.joblib": "160fe590f62871f67f4d5dcc934d6cba560e861dc1f43fdf2b290e1217342647",
}
MODEL_FILES = {
    "categorizacion": "modelo_svm_categorizacion_produccion_v1.joblib",
    "priorizacion": "modelo_svm_priorizacion_produccion_v1.joblib",
    "asignacion": "modelo_svm_asignacion_produccion_v1.joblib",
}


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
        metadata = json.loads(_checked_file("metadata_modelos_produccion_v1.json").read_text(encoding="utf-8"))
        if metadata.get("version") != "v1":
            raise ValueError("Version de modelos no reconocida")
        loaded = {name: joblib.load(_checked_file(filename)) for name, filename in MODEL_FILES.items()}
        for name, model in loaded.items():
            expected = set(metadata["models"][name]["classes"])
            if set(map(str, model.classes_)) != expected or not hasattr(model, "decision_function"):
                raise ValueError(f"Clases o interfaz invalidas para {name}")
        return metadata["algorithm"], metadata["version"], loaded
    except Exception as exc:
        logger.exception("No se pudieron cargar los modelos ML controlados")
        raise ServiceUnavailableError("Los modelos de gestion automatica no estan disponibles.") from exc


def _margins(model, text: str) -> tuple[LabelMargin, ...]:
    values = model.decision_function([text])[0]
    result = tuple(LabelMargin(str(label), float(value)) for label, value in zip(model.classes_, values))
    if len(result) != len(model.classes_) or not all(isfinite(item.margin) for item in result):
        raise ServiceUnavailableError("La prediccion automatica no produjo resultados validos.")
    return result


class JoblibTicketPredictor:
    def predict(self, *, system_name: str, title: str, description: str) -> TicketPrediction:
        algorithm, version, models = _models()
        text = f"{title.strip()} {description.strip()}"
        assignment_text = f"{system_name.strip()} {text}"
        try:
            category = str(models["categorizacion"].predict([text])[0])
            priority = str(models["priorizacion"].predict([text])[0])
            category_margins = _margins(models["categorizacion"], text)
            priority_margins = _margins(models["priorizacion"], text)
            ranking = tuple(sorted(_margins(models["asignacion"], assignment_text), key=lambda item: item.margin, reverse=True))
            if category not in {item.label for item in category_margins} or priority not in {item.label for item in priority_margins}:
                raise ValueError("Prediccion fuera de las clases del modelo")
            return TicketPrediction(algorithm, version, category, priority, category_margins, priority_margins, ranking)
        except ServiceUnavailableError:
            raise
        except Exception as exc:
            logger.exception("Fallo la inferencia ML")
            raise ServiceUnavailableError("La prediccion automatica no esta disponible.") from exc
