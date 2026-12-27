from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True, slots=True)
class LabelProbability:
    label: str
    probability: float


@dataclass(frozen=True, slots=True)
class LabelMargin:
    label: str
    margin: float


@dataclass(frozen=True, slots=True)
class TicketPrediction:
    algorithm: str
    model_version: str
    category: str
    priority: str
    category_probabilities: tuple[LabelProbability, ...]
    priority_probabilities: tuple[LabelProbability, ...]
    technician_ranking: tuple[LabelProbability, ...]
    category_margins: tuple[LabelMargin, ...] = ()
    priority_margins: tuple[LabelMargin, ...] = ()


class TicketPredictionPort(Protocol):
    def predict(self, *, system_name: str, title: str, description: str) -> TicketPrediction: ...
