from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.presentation.api.dependencies.database import get_db
from app.application.attachments.use_cases import (
    AttachmentDownloadQuery,
    AttachmentFileInput,
    AttachmentQuery,
    AttachmentRules,
    DownloadAttachment,
    ListAttachments,
    UploadAttachments,
    UploadAttachmentsCommand,
)
from app.application.ports.attachment_uow import AttachmentUnitOfWork
from app.application.ports.file_storage import FileStoragePort
from app.application.ports.ticket_uow import TicketUnitOfWork
from app.application.tickets.assign_technician import AssignTechnician
from app.application.tickets.change_category import ChangeCategory
from app.application.tickets.change_priority import ChangePriority
from app.application.tickets.review_ml_decision import ReviewMlDecision
from app.application.tickets.list_ml_reviews import ListMlReviews
from app.application.tickets.update_status import UpdateTicketStatus
from app.application.tickets.customer_decision import CustomerDecision
from app.application.tickets.exceptional_status import ExceptionalStatusChange
from app.application.tickets.commands import (
    Actor,
    AssignTechnicianCommand,
    ChangeCategoryCommand,
    ChangePriorityCommand,
    ChangeStatusCommand,
    CreateTicketCommand,
    TicketActorCommand,
    ReviewMlDecisionCommand,
)
from app.application.tickets.create_managed_ticket import CreateManagedTicket
from app.domain.exceptions import DomainResourceNotFoundError
from app.infrastructure.time import utc_now
from app.presentation.api.dependencies.auth import get_current_user
from app.presentation.api.dependencies.attachments import get_attachment_rules, get_attachment_uow, get_file_storage
from app.infrastructure.database.models.user import User
from app.presentation.api.dependencies.tickets import get_ticket_uow
from app.presentation.api.dependencies.ml import get_managed_ticket_creator
from app.domain.users.roles import RoleName
from app.presentation.api.schemas.ticket import (
    TicketAssignmentUpdate,
    TicketClassificationUpdate,
    TicketCreate,
    TicketDetail,
    TicketListResponse,
    TicketPriorityUpdate,
    TicketStatusUpdate,
    TicketNoConformity,
    TicketMlReview,
    TicketMlReviewRead,
)
from app.presentation.api.schemas.ticket_history import TicketHistoryRead
from app.presentation.api.schemas.ticket_attachment import TicketAttachmentRead
from app.infrastructure.services.auth_service import role_name
from app.infrastructure.services.ticket_service import TicketService, build_paginated_response


router = APIRouter(prefix="/tickets", tags=["tickets"])


def _actor(user: User) -> Actor:
    return Actor(id=user.id, role=RoleName(role_name(user)), client_id=user.cliente_id)


def _serialize_attachment(record) -> dict:
    return {
        "id": record.id,
        "ticket_id": record.ticket_id,
        "usuario_id": record.uploader_id,
        "usuario": record.uploader_name,
        "nombre_original": record.original_name,
        "tipo_mime": record.mime_type,
        "tamano_bytes": record.size_bytes,
        "fecha_creacion": record.created_at,
    }


@router.get("", response_model=TicketListResponse, summary="Listar tickets")
def get_tickets(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    estado: str | None = None,
    prioridad: str | None = None,
    categoria: str | None = None,
    cliente: str | None = None,
    sistema: str | None = None,
    tecnico: str | None = None,
    fecha: str | None = None,
    texto: str | None = None,
):
    tickets, total = TicketService(db).list_tickets(
        current_user,
        page=page,
        page_size=page_size,
        estado=estado,
        prioridad=prioridad,
        categoria=categoria,
        cliente=cliente,
        sistema=sistema,
        tecnico=tecnico,
        fecha=fecha,
        texto=texto,
    )
    return build_paginated_response(tickets, total, page, page_size)


@router.post("", response_model=TicketDetail, status_code=status.HTTP_201_CREATED, summary="Crear ticket")
def create_ticket_endpoint(
    payload: TicketCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    creator: CreateManagedTicket = Depends(get_managed_ticket_creator),
):
    ticket_id = creator.execute(
        CreateTicketCommand(
            actor=_actor(current_user),
            system_id=payload.sistema_id,
            title=payload.titulo,
            description=payload.descripcion,
            client_id=payload.cliente_id,
        )
    )
    return TicketService(db).get_ticket_detail(ticket_id, current_user)


@router.get("/{ticket_id}", response_model=TicketDetail, summary="Obtener detalle de ticket")
def get_ticket_detail(ticket_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return TicketService(db).get_ticket_detail(ticket_id, current_user)


@router.post(
    "/{ticket_id}/adjuntos",
    response_model=list[TicketAttachmentRead],
    status_code=status.HTTP_201_CREATED,
    summary="Adjuntar evidencias al ticket",
)
async def upload_ticket_attachments(
    ticket_id: int,
    files: list[UploadFile] = File(...),
    current_user: User = Depends(get_current_user),
    uow: AttachmentUnitOfWork = Depends(get_attachment_uow),
    storage: FileStoragePort = Depends(get_file_storage),
    rules: AttachmentRules = Depends(get_attachment_rules),
):
    payloads = []
    for file in files:
        content = await file.read(rules.max_size_bytes + 1)
        payloads.append(
            AttachmentFileInput(
                original_name=file.filename or "",
                mime_type=file.content_type or "application/octet-stream",
                content=content,
            )
        )
    records = UploadAttachments(uow, storage, rules, utc_now).execute(
        UploadAttachmentsCommand(actor=_actor(current_user), ticket_id=ticket_id, files=tuple(payloads))
    )
    return [_serialize_attachment(record) for record in records]


@router.get(
    "/{ticket_id}/adjuntos",
    response_model=list[TicketAttachmentRead],
    summary="Listar adjuntos del ticket",
)
def list_ticket_attachments(
    ticket_id: int,
    current_user: User = Depends(get_current_user),
    uow: AttachmentUnitOfWork = Depends(get_attachment_uow),
):
    records = ListAttachments(uow).execute(AttachmentQuery(actor=_actor(current_user), ticket_id=ticket_id))
    return [_serialize_attachment(record) for record in records]


@router.get("/{ticket_id}/adjuntos/{attachment_id}/download", summary="Descargar adjunto del ticket")
def download_ticket_attachment(
    ticket_id: int,
    attachment_id: int,
    current_user: User = Depends(get_current_user),
    uow: AttachmentUnitOfWork = Depends(get_attachment_uow),
    storage: FileStoragePort = Depends(get_file_storage),
):
    record, content = DownloadAttachment(uow, storage).execute(
        AttachmentDownloadQuery(
            actor=_actor(current_user),
            ticket_id=ticket_id,
            attachment_id=attachment_id,
        )
    )
    encoded_name = quote(record.original_name, safe="")
    return Response(
        content=content,
        media_type=record.mime_type,
        headers={"Content-Disposition": f"attachment; filename=attachment; filename*=UTF-8''{encoded_name}"},
    )


@router.patch("/{ticket_id}/asignacion", response_model=TicketDetail, summary="Asignar tecnico")
def assign_ticket_endpoint(
    ticket_id: int,
    payload: TicketAssignmentUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    uow: TicketUnitOfWork = Depends(get_ticket_uow),
):
    AssignTechnician(uow, utc_now).execute(
        AssignTechnicianCommand(
            actor=_actor(current_user),
            ticket_id=ticket_id,
            technician_id=payload.tecnico_asignado_id,
        )
    )
    return TicketService(db).get_ticket_detail(ticket_id, current_user)


@router.patch("/{ticket_id}/estado", response_model=TicketDetail, summary="Cambiar estado de ticket")
def update_ticket_status_endpoint(
    ticket_id: int,
    payload: TicketStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    uow: TicketUnitOfWork = Depends(get_ticket_uow),
):
    UpdateTicketStatus(uow, utc_now).execute(
        ChangeStatusCommand(_actor(current_user), ticket_id, payload.estado or "", payload.solucion),
        status_id=payload.estado_id,
    )
    return TicketService(db).get_ticket_detail(ticket_id, current_user)


@router.post("/{ticket_id}/conformidad", response_model=TicketDetail)
def give_conformity(ticket_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db), uow: TicketUnitOfWork = Depends(get_ticket_uow)):
    CustomerDecision(uow, utc_now).execute(TicketActorCommand(actor=_actor(current_user), ticket_id=ticket_id), conform=True)
    return TicketService(db).get_ticket_detail(ticket_id, current_user)


@router.post("/{ticket_id}/no-conformidad", response_model=TicketDetail)
def give_nonconformity(ticket_id: int, payload: TicketNoConformity, current_user: User = Depends(get_current_user), db: Session = Depends(get_db), uow: TicketUnitOfWork = Depends(get_ticket_uow)):
    CustomerDecision(uow, utc_now).execute(TicketActorCommand(actor=_actor(current_user), ticket_id=ticket_id), conform=False, reason=payload.motivo)
    return TicketService(db).get_ticket_detail(ticket_id, current_user)


@router.post("/{ticket_id}/corregir-conformidad", response_model=TicketDetail)
def correct_conformity(ticket_id: int, payload: TicketNoConformity, current_user: User = Depends(get_current_user), db: Session = Depends(get_db), uow: TicketUnitOfWork = Depends(get_ticket_uow)):
    CustomerDecision(uow, utc_now).execute(TicketActorCommand(actor=_actor(current_user), ticket_id=ticket_id), conform=False, reason=payload.motivo, correction=True)
    return TicketService(db).get_ticket_detail(ticket_id, current_user)


@router.post("/{ticket_id}/estado-excepcional", response_model=TicketDetail)
def change_exceptional_status(ticket_id: int, payload: TicketStatusUpdate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db), uow: TicketUnitOfWork = Depends(get_ticket_uow)):
    target = uow.status_name_for_id(payload.estado_id) if payload.estado_id else payload.estado
    if not target:
        raise DomainResourceNotFoundError("Estado de ticket no encontrado.")
    ExceptionalStatusChange(uow, utc_now).execute(ChangeStatusCommand(actor=_actor(current_user), ticket_id=ticket_id, target_status=target.strip().upper().replace(" ", "_"), solution=payload.solucion))
    return TicketService(db).get_ticket_detail(ticket_id, current_user)


@router.patch("/{ticket_id}/clasificacion", response_model=TicketDetail, summary="Validar clasificacion final")
def update_ticket_classification_endpoint(
    ticket_id: int,
    payload: TicketClassificationUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    uow: TicketUnitOfWork = Depends(get_ticket_uow),
):
    ChangeCategory(uow, utc_now).execute(
        ChangeCategoryCommand(
            actor=_actor(current_user),
            ticket_id=ticket_id,
            category_id=payload.categoria_final_id,
        )
    )
    return TicketService(db).get_ticket_detail(ticket_id, current_user)


@router.patch("/{ticket_id}/prioridad", response_model=TicketDetail, summary="Cambiar prioridad final")
def update_ticket_priority_endpoint(
    ticket_id: int,
    payload: TicketPriorityUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    uow: TicketUnitOfWork = Depends(get_ticket_uow),
):
    ChangePriority(uow, utc_now).execute(
        ChangePriorityCommand(
            actor=_actor(current_user),
            ticket_id=ticket_id,
            priority_id=payload.prioridad_final_id,
        )
    )
    return TicketService(db).get_ticket_detail(ticket_id, current_user)


@router.post("/{ticket_id}/revision-ml", response_model=TicketDetail, summary="Revisar decisiones automaticas")
def review_ticket_ml_decision(
    ticket_id: int,
    payload: TicketMlReview,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    uow: TicketUnitOfWork = Depends(get_ticket_uow),
):
    ReviewMlDecision(uow, utc_now).execute(
        ReviewMlDecisionCommand(
            actor=_actor(current_user),
            ticket_id=ticket_id,
            category_id=payload.categoria_final_id,
            priority_id=payload.prioridad_final_id,
            technician_id=payload.tecnico_asignado_id,
        )
    )
    return TicketService(db).get_ticket_detail(ticket_id, current_user)


@router.get("/{ticket_id}/revisiones-ml", response_model=list[TicketMlReviewRead], summary="Listar revisiones ML")
def list_ticket_ml_reviews(
    ticket_id: int,
    current_user: User = Depends(get_current_user),
    uow: TicketUnitOfWork = Depends(get_ticket_uow),
):
    reviews = ListMlReviews(uow).execute(TicketActorCommand(actor=_actor(current_user), ticket_id=ticket_id))
    return [
        TicketMlReviewRead(
            id=row.id, ticket_id=row.ticket_id, supervisor_id=row.supervisor_id,
            supervisor_nombre=row.supervisor_name, resultado=row.result.value,
            categoria_anterior_id=row.category_before_id, categoria_anterior_nombre=row.category_before_name,
            categoria_final_id=row.category_after_id, categoria_final_nombre=row.category_after_name,
            prioridad_anterior_id=row.priority_before_id, prioridad_anterior_nombre=row.priority_before_name,
            prioridad_final_id=row.priority_after_id, prioridad_final_nombre=row.priority_after_name,
            tecnico_anterior_id=row.technician_before_id, tecnico_anterior_nombre=row.technician_before_name,
            tecnico_final_id=row.technician_after_id, tecnico_final_nombre=row.technician_after_name,
            fecha=row.reviewed_at,
        ) for row in reviews
    ]


@router.get("/{ticket_id}/historial", response_model=list[TicketHistoryRead], summary="Listar historial de ticket")
def list_ticket_history(ticket_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return TicketService(db).list_ticket_history(ticket_id, current_user)
