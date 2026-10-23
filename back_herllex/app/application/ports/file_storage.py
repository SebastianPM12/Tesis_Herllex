from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True, slots=True)
class StoredFile:
    storage_key: str
    internal_name: str


class FileStoragePort(Protocol):
    def save(self, ticket_id: int, extension: str, content: bytes) -> StoredFile: ...
    def read(self, storage_key: str) -> bytes: ...
    def delete(self, storage_key: str) -> None: ...
