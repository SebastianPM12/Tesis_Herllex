from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True, slots=True)
class LabelProbability:
    label: str
    probability: float


@dataclass(frozen=True, slots=True)
class TicketPrediction:
    algorithm: str
    model_version: str
    category: str
    priority: str
    category_probabilities: tuple[LabelProbability, ...]
    priority_probabilities: tuple[LabelProbability, ...]
    technician_ranking: tuple[LabelProbability, ...]


class TicketPredictionPort(Protocol):
    def predict(self, *, system_name: str, title: str, description: str) -> TicketPrediction: ...
