from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True, slots=True)
class AttachmentRecord:
    id: int
    ticket_id: int
    uploader_id: int
    uploader_name: str
    original_name: str
    storage_key: str
    mime_type: str
    size_bytes: int
    created_at: datetime
