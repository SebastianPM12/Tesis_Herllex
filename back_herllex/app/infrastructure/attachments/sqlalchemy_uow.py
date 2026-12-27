from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.domain.attachments.entities import AttachmentRecord
from app.domain.tickets.entities import TicketSnapshot
from app.domain.tickets.enums import TicketStatusName
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.ticket_attachment import TicketAttachment
from app.infrastructure.database.models.ticket_history import TicketHistory
from app.infrastructure.services.auth_service import user_full_name


class SqlAlchemyAttachmentUnitOfWork:
    def __init__(self, db: Session) -> None:
        self.db = db

    @staticmethod
    def _ticket_snapshot(ticket: Ticket) -> TicketSnapshot:
        return TicketSnapshot(
            id=ticket.id,
            codigo=ticket.codigo,
            creator_id=ticket.usuario_creador_id,
            client_id=ticket.cliente_id,
            system_id=ticket.sistema_id,
            assigned_technician_id=ticket.tecnico_asignado_id,
            status=TicketStatusName(ticket.estado.nombre),
            solution=ticket.solucion,
            final_category_id=ticket.categoria_final_id,
            final_priority_id=ticket.prioridad_final_id,
            is_historical=ticket.es_historico,
        )

    @staticmethod
    def _record(row: TicketAttachment) -> AttachmentRecord:
        return AttachmentRecord(
            id=row.id,
            ticket_id=row.ticket_id,
            uploader_id=row.usuario_id,
            uploader_name=user_full_name(row.usuario),
            original_name=row.nombre_original,
            storage_key=row.clave_almacenamiento,
            mime_type=row.tipo_mime,
            size_bytes=row.tamano_bytes,
            created_at=row.fecha_creacion,
        )

    def get_ticket(self, ticket_id: int) -> TicketSnapshot | None:
        ticket = self.db.scalar(select(Ticket).options(selectinload(Ticket.estado)).where(Ticket.id == ticket_id))
        return self._ticket_snapshot(ticket) if ticket else None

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
    ) -> AttachmentRecord:
        row = TicketAttachment(
            ticket_id=ticket_id,
            usuario_id=uploader_id,
            nombre_original=original_name,
            nombre_interno=internal_name,
            clave_almacenamiento=storage_key,
            tipo_mime=mime_type,
            tamano_bytes=size_bytes,
            fecha_creacion=created_at,
        )
        self.db.add(row)
        self.db.flush()
        self.db.refresh(row, attribute_names=["usuario"])
        return self._record(row)

    def list_attachments(self, ticket_id: int) -> list[AttachmentRecord]:
        rows = self.db.scalars(
            select(TicketAttachment)
            .options(selectinload(TicketAttachment.usuario))
            .where(TicketAttachment.ticket_id == ticket_id)
            .order_by(TicketAttachment.fecha_creacion.desc(), TicketAttachment.id.desc())
        ).all()
        return [self._record(row) for row in rows]

    def get_attachment(self, ticket_id: int, attachment_id: int) -> AttachmentRecord | None:
        row = self.db.scalar(
            select(TicketAttachment)
            .options(selectinload(TicketAttachment.usuario))
            .where(TicketAttachment.id == attachment_id, TicketAttachment.ticket_id == ticket_id)
        )
        return self._record(row) if row else None

    def add_history(self, ticket_id: int, actor_id: int, description: str) -> None:
        self.db.add(
            TicketHistory(
                ticket_id=ticket_id,
                usuario_id=actor_id,
                tipo_evento="ADJUNTO_AGREGADO",
                descripcion=description,
            )
        )
        self.db.flush()

    def commit(self) -> None:
        self.db.commit()

    def rollback(self) -> None:
        self.db.rollback()
