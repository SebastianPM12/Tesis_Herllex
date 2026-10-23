from collections.abc import Sequence
from datetime import datetime
from typing import Protocol

from app.domain.attachments.entities import AttachmentRecord
from app.domain.tickets.entities import TicketSnapshot


class AttachmentUnitOfWork(Protocol):
    def get_ticket(self, ticket_id: int) -> TicketSnapshot | None: ...
    def add_attachment(
        self,
        *,
        ticket_id: int,
        uploader_id: int,
        original_name: str,
        internal_name: str,
        storage_key: str,
        mime_type: str,
        size_bytes: int,
        created_at: datetime,
    ) -> AttachmentRecord: ...
    def list_attachments(self, ticket_id: int) -> Sequence[AttachmentRecord]: ...
    def get_attachment(self, ticket_id: int, attachment_id: int) -> AttachmentRecord | None: ...
    def add_history(self, ticket_id: int, actor_id: int, description: str) -> None: ...
    def commit(self) -> None: ...
    def rollback(self) -> None: ...
