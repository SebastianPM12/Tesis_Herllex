import hashlib
import importlib
import json
import logging
from functools import lru_cache
from math import isclose, isfinite
from pathlib import Path

import joblib

from app.application.exceptions import ServiceUnavailableError
from app.application.ports.ml_prediction import LabelMargin, LabelProbability, TicketPrediction
from app.infrastructure.config import BASE_DIR


logger = logging.getLogger("herlles.ml")
MODEL_DIR = BASE_DIR / "app" / "infrastructure" / "ml" / "models"
MODEL_REPORT = "informe_reentrenamiento.json"
SVM_REPORT = "auditoria_modelos.json"
MODEL_ALGORITHM = "SVM lineal + TF-IDF (categoria/prioridad); Regresion Logistica + TF-IDF (asignacion)"
MODEL_VERSION = "svm-cp-lr-a-v3"
SUPPORT_MODULE_HASH = "a1aa947cb37637b1d7eadaf138c527c621ab44cba6e58d6522e5b9dfe9d835d9"
EXPECTED_HASHES = {
    MODEL_REPORT: "9e0027e6be0a198633b61e2914a8ccbaf713e4022de0c3728990ffa292ecd6ca",
    SVM_REPORT: "93b54c55913076b5ae024048f2feabca2bfad937014f2e63fcc9c2df137a8c83",
    "modelo_svm_categorizacion_final.joblib": "66d261c4559409d67309dfe0157de2538193f53938c2ff4d7ee30e0e30b10d31",
    "modelo_svm_priorizacion_final.joblib": "0b6ee26a62f2857968c7f0b7af9dc62f5662591a04402302e41e59f89410e11f",
    "modelo_lr_asignacion_final.joblib": "73efaa599ee4204eec9a5430eedc0dd6835213da1b83c3c9af8abf7df6b49534",
}
MODEL_FILES = {
    "categorizacion": "modelo_svm_categorizacion_final.joblib",
    "priorizacion": "modelo_svm_priorizacion_final.joblib",
    "asignacion": "modelo_lr_asignacion_final.joblib",
}
MODEL_FEATURES = {"asignacion": "texto_asignacion"}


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
        svm_report = json.loads(_checked_file(SVM_REPORT).read_text(encoding="utf-8"))
        module_path = BASE_DIR / "herlles_svm.py"
        if not module_path.is_file() or module_path.is_symlink() or hashlib.sha256(module_path.read_bytes()).hexdigest() != SUPPORT_MODULE_HASH:
            raise ValueError("Preprocesamiento SVM no reconocido")
        HerllesSVM = importlib.import_module("herlles_svm").HerllesSVM
        loaded = {}
        for name in ("categorizacion", "priorizacion"):
            filename = MODEL_FILES[name]
            spec = svm_report["modelos"][name]
            if spec["sha256_final"] != EXPECTED_HASHES[filename]:
                raise ValueError(f"Artefacto no coincide con el informe: {name}")
            model = joblib.load(_checked_file(filename))
            production = spec["produccion"]
            if (
                not isinstance(model, HerllesSVM)
                or model.task != name
                or model.metadata.get("tarea") != name
                or model.metadata.get("fase") != "produccion_refit_576"
                or model.metadata.get("n_originales") != 576
                or model.metadata.get("n_sinteticos") != production["n_sinteticos"]
                or model.C != production["configuracion"]["C"]
                or model.concept_weight != production["configuracion"]["concept_weight"]
                or list(map(str, model.classes_)) != spec["prueba_tecnica"]["clases"]
                or set(model.vectorizers) != {"stem", "char", "stem_title"}
                or not callable(getattr(model, "decision_function", None))
            ):
                raise ValueError(f"Clases o interfaz invalidas para {name}")
            loaded[name] = model

        name = "asignacion"
        filename = MODEL_FILES[name]
        spec = report["modelos"][name]
        if spec["archivo"] != filename or spec["sha256"] != EXPECTED_HASHES[filename]:
            raise ValueError("Artefacto no coincide con el informe: asignacion")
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
            raise ValueError("Clases o interfaz invalidas para asignacion")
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


def _margins(model, incident: dict[str, str]) -> tuple[LabelMargin, ...]:
    values = model.decision_function([incident])
    if len(values) != 1 or len(values[0]) != len(model.classes_):
        raise ServiceUnavailableError("La prediccion automatica no produjo resultados validos.")
    result = tuple(LabelMargin(str(label), float(value)) for label, value in zip(model.classes_, values[0]))
    if not all(isfinite(item.margin) for item in result):
        raise ServiceUnavailableError("La prediccion automatica no produjo resultados validos.")
    return result


class JoblibTicketPredictor:
    def predict(self, *, system_name: str, title: str, description: str) -> TicketPrediction:
        algorithm, version, models = _models()
        text = f"{title.strip()}. {description.strip()}"
        assignment_text = f"{system_name.strip()}. {text}"
        incident = {"titulo": title.strip(), "descripcion": description.strip()}
        try:
            category = str(models["categorizacion"].predict([incident])[0])
            priority = str(models["priorizacion"].predict([incident])[0])
            category_margins = _margins(models["categorizacion"], incident)
            priority_margins = _margins(models["priorizacion"], incident)
            ranking = tuple(sorted(_probabilities(models["asignacion"], assignment_text), key=lambda item: item.probability, reverse=True))
            if category != max(category_margins, key=lambda item: item.margin).label or priority != max(
                priority_margins, key=lambda item: item.margin
            ).label:
                raise ValueError("Prediccion fuera de las clases del modelo")
            return TicketPrediction(algorithm, version, category, priority, (), (), ranking, category_margins, priority_margins)
        except ServiceUnavailableError:
            raise
        except Exception as exc:
            logger.exception("Fallo la inferencia ML")
            raise ServiceUnavailableError("La prediccion automatica no esta disponible.") from exc
