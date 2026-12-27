from dataclasses import dataclass
from collections.abc import Callable
from datetime import datetime
from io import BytesIO
from zipfile import BadZipFile, ZipFile

from app.application.ports.attachment_uow import AttachmentUnitOfWork
from app.application.ports.file_storage import FileStoragePort
from app.application.tickets.commands import Actor
from app.domain.attachments.entities import AttachmentRecord
from app.domain.exceptions import DomainPermissionError, DomainResourceNotFoundError, DomainValidationError
from app.domain.tickets.policies import ensure_can_read_ticket
from app.domain.users.roles import RoleName


ALLOWED_MIME_TYPES: dict[str, set[str]] = {
    ".png": {"image/png"},
    ".jpg": {"image/jpeg"},
    ".jpeg": {"image/jpeg"},
    ".pdf": {"application/pdf"},
    ".txt": {"text/plain", "application/octet-stream"},
    ".log": {"text/plain", "application/octet-stream"},
    ".doc": {"application/msword", "application/octet-stream"},
    ".docx": {"application/vnd.openxmlformats-officedocument.wordprocessingml.document"},
    ".xls": {"application/vnd.ms-excel", "application/octet-stream"},
    ".xlsx": {"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"},
}


@dataclass(frozen=True, slots=True)
class AttachmentRules:
    max_size_bytes: int


@dataclass(frozen=True, slots=True)
class AttachmentFileInput:
    original_name: str
    mime_type: str
    content: bytes


@dataclass(frozen=True, slots=True)
class UploadAttachmentsCommand:
    actor: Actor
    ticket_id: int
    files: tuple[AttachmentFileInput, ...]


@dataclass(frozen=True, slots=True)
class AttachmentQuery:
    actor: Actor
    ticket_id: int


@dataclass(frozen=True, slots=True)
class AttachmentDownloadQuery(AttachmentQuery):
    attachment_id: int


def _required_ticket(uow: AttachmentUnitOfWork, ticket_id: int):
    ticket = uow.get_ticket(ticket_id)
    if ticket is None:
        raise DomainResourceNotFoundError("Ticket no encontrado.")
    return ticket


def _authorize(uow: AttachmentUnitOfWork, query: AttachmentQuery):
    ticket = _required_ticket(uow, query.ticket_id)
    ensure_can_read_ticket(
        actor_role=query.actor.role,
        actor_id=query.actor.id,
        actor_client_id=query.actor.client_id,
        ticket_client_id=ticket.client_id,
        creator_id=ticket.creator_id,
        assigned_technician_id=ticket.assigned_technician_id,
    )
    return ticket


def _validate_filename(filename: str) -> tuple[str, str]:
    clean = filename.strip()
    if not clean or len(clean) > 255 or "\x00" in clean:
        raise DomainValidationError("El nombre del archivo no es valido.")
    if "/" in clean or "\\" in clean or ".." in clean:
        raise DomainValidationError("El nombre del archivo contiene una ruta no permitida.")
    extension = f".{clean.rsplit('.', 1)[-1].lower()}" if "." in clean else ""
    if extension not in ALLOWED_MIME_TYPES:
        raise DomainValidationError("El tipo de archivo no esta permitido.")
    return clean, extension


def _looks_like_office_zip(content: bytes, extension: str) -> bool:
    try:
        with ZipFile(BytesIO(content)) as archive:
            names = set(archive.namelist())
    except (BadZipFile, OSError):
        return False
    required_prefix = "word/" if extension == ".docx" else "xl/"
    return "[Content_Types].xml" in names and any(name.startswith(required_prefix) for name in names)


def _content_matches(extension: str, content: bytes) -> bool:
    if extension == ".png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    if extension in {".jpg", ".jpeg"}:
        return content.startswith(b"\xff\xd8\xff")
    if extension == ".pdf":
        return content.startswith(b"%PDF-")
    if extension in {".doc", ".xls"}:
        return content.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1")
    if extension in {".docx", ".xlsx"}:
        return _looks_like_office_zip(content, extension)
    if extension in {".txt", ".log"}:
        if b"\x00" in content:
            return False
        try:
            content.decode("utf-8")
            return True
        except UnicodeDecodeError:
            return False
    return False


def _validate_file(file: AttachmentFileInput, rules: AttachmentRules) -> tuple[str, str, str]:
    original_name, extension = _validate_filename(file.original_name)
    mime_type = file.mime_type.split(";", 1)[0].strip().lower()
    if mime_type not in ALLOWED_MIME_TYPES[extension]:
        raise DomainValidationError(f"El contenido MIME no coincide con {extension}.")
    if not file.content:
        raise DomainValidationError("No se permiten archivos vacios.")
    if len(file.content) > rules.max_size_bytes:
        max_mb = rules.max_size_bytes // (1024 * 1024)
        raise DomainValidationError(f"El archivo supera el limite de {max_mb} MB.")
    if not _content_matches(extension, file.content):
        raise DomainValidationError("El contenido del archivo no coincide con su formato.")
    return original_name, extension, mime_type


class UploadAttachments:
    def __init__(self, uow: AttachmentUnitOfWork, storage: FileStoragePort, rules: AttachmentRules, now: Callable[[], datetime]) -> None:
        self.uow = uow
        self.storage = storage
        self.rules = rules
        self.now = now

    def execute(self, command: UploadAttachmentsCommand) -> list[AttachmentRecord]:
        if command.actor.role is not RoleName.CLIENTE:
            raise DomainPermissionError("Solo el cliente puede adjuntar evidencias.")
        if not command.files:
            raise DomainValidationError("Selecciona al menos un archivo.")
        if len(command.files) > 10:
            raise DomainValidationError("Puedes adjuntar como maximo 10 archivos por operacion.")
        ticket = _authorize(self.uow, AttachmentQuery(command.actor, command.ticket_id))
        if ticket.is_historical:
            raise DomainValidationError("Los tickets del pretest son de solo lectura.")
        validated = [(_validate_file(file, self.rules), file) for file in command.files]
        saved_keys: list[str] = []
        records: list[AttachmentRecord] = []
        try:
            for (original_name, extension, mime_type), file in validated:
                stored = self.storage.save(ticket.id, extension, file.content)
                saved_keys.append(stored.storage_key)
                records.append(
                    self.uow.add_attachment(
                        ticket_id=ticket.id,
                        uploader_id=command.actor.id,
                        original_name=original_name,
                        internal_name=stored.internal_name,
                        storage_key=stored.storage_key,
                        mime_type=mime_type,
                        size_bytes=len(file.content),
                        created_at=self.now(),
                    )
                )
                self.uow.add_history(
                    ticket.id,
                    command.actor.id,
                    f"Se adjunto el archivo {original_name}.",
                )
            self.uow.commit()
            return records
        except Exception:
            self.uow.rollback()
            for storage_key in saved_keys:
                self.storage.delete(storage_key)
            raise


class ListAttachments:
    def __init__(self, uow: AttachmentUnitOfWork) -> None:
        self.uow = uow

    def execute(self, query: AttachmentQuery) -> list[AttachmentRecord]:
        _authorize(self.uow, query)
        return list(self.uow.list_attachments(query.ticket_id))


class DownloadAttachment:
    def __init__(self, uow: AttachmentUnitOfWork, storage: FileStoragePort) -> None:
        self.uow = uow
        self.storage = storage

    def execute(self, query: AttachmentDownloadQuery) -> tuple[AttachmentRecord, bytes]:
        _authorize(self.uow, query)
        record = self.uow.get_attachment(query.ticket_id, query.attachment_id)
        if record is None:
            raise DomainResourceNotFoundError("Adjunto no encontrado.")
        try:
            content = self.storage.read(record.storage_key)
        except FileNotFoundError:
            raise DomainResourceNotFoundError("El archivo adjunto no esta disponible.") from None
        return record, content
