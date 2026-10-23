from typing import Generic, TypeVar

from sqlalchemy import select
from sqlalchemy.orm import Session


ModelType = TypeVar("ModelType")


class BaseRepository(Generic[ModelType]):
    def __init__(self, db: Session, model: type[ModelType]) -> None:
        self.db = db
        self.model = model

    def get_by_id(self, item_id: int) -> ModelType | None:
        return self.db.get(self.model, item_id)

    def list_all(self) -> list[ModelType]:
        return list(self.db.scalars(select(self.model)).all())

    def add(self, instance: ModelType) -> ModelType:
        self.db.add(instance)
        self.db.flush()
        return instance

    def refresh(self, instance: ModelType) -> ModelType:
        self.db.refresh(instance)
        return instance
