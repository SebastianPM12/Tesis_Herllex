import logging
from pathlib import Path
from uuid import uuid4

from app.application.ports.file_storage import StoredFile


logger = logging.getLogger("herlles.attachments")


class LocalFileStorageAdapter:
    def __init__(self, root: str | Path) -> None:
        self.root = Path(root).resolve()

    def _path(self, storage_key: str) -> Path:
        candidate = (self.root / storage_key).resolve()
        if candidate != self.root and self.root not in candidate.parents:
            raise ValueError("Clave de almacenamiento no valida.")
        return candidate

    def save(self, ticket_id: int, extension: str, content: bytes) -> StoredFile:
        internal_name = f"{uuid4().hex}{extension.lower()}"
        storage_key = f"{ticket_id}/{internal_name}"
        path = self._path(storage_key)
        path.parent.mkdir(parents=True, exist_ok=True)
        temp_path = path.with_name(f".{internal_name}.{uuid4().hex}.tmp")
        try:
            temp_path.write_bytes(content)
            temp_path.replace(path)
        except Exception:
            try:
                temp_path.unlink(missing_ok=True)
            except OSError:
                logger.exception("No se pudo limpiar el archivo temporal de un adjunto fallido")
            raise
        return StoredFile(storage_key=storage_key, internal_name=internal_name)

    def read(self, storage_key: str) -> bytes:
        return self._path(storage_key).read_bytes()

    def delete(self, storage_key: str) -> None:
        path = self._path(storage_key)
        path.unlink(missing_ok=True)
        try:
            path.parent.rmdir()
        except OSError:
            pass
