from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.dependencies.auth import get_current_user, require_admin, require_staff
from app.models.user import User
from app.schemas.ticket import (
    TicketAssignmentUpdate,
    TicketClassificationUpdate,
    TicketCreate,
    TicketDetail,
    TicketListResponse,
    TicketPriorityUpdate,
    TicketStatusUpdate,
)
from app.schemas.ticket_history import TicketHistoryRead
from app.schemas.ticket_message import TicketMessageCreate, TicketMessageRead
from app.services.ticket_service import TicketService, build_paginated_response, serialize_message, serialize_ticket


router = APIRouter(prefix="/tickets", tags=["tickets"])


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
):
    ticket = TicketService(db).create_ticket(payload, current_user)
    return serialize_ticket(ticket, include_history=True, include_messages=True, current_user=current_user)


@router.get("/{ticket_id}", response_model=TicketDetail, summary="Obtener detalle de ticket")
def get_ticket_detail(ticket_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return TicketService(db).get_ticket_detail(ticket_id, current_user)


@router.patch("/{ticket_id}/asignacion", response_model=TicketDetail, summary="Asignar tecnico")
def assign_ticket_endpoint(
    ticket_id: int,
    payload: TicketAssignmentUpdate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ticket = TicketService(db).assign_ticket(ticket_id, payload, current_user)
    return serialize_ticket(ticket, include_history=True, include_messages=True, current_user=current_user)


@router.patch("/{ticket_id}/estado", response_model=TicketDetail, summary="Cambiar estado de ticket")
def update_ticket_status_endpoint(
    ticket_id: int,
    payload: TicketStatusUpdate,
    current_user: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    ticket = TicketService(db).update_ticket_status(ticket_id, payload, current_user)
    return serialize_ticket(ticket, include_history=True, include_messages=True, current_user=current_user)


@router.patch("/{ticket_id}/clasificacion", response_model=TicketDetail, summary="Validar clasificacion final")
def update_ticket_classification_endpoint(
    ticket_id: int,
    payload: TicketClassificationUpdate,
    current_user: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    ticket = TicketService(db).update_ticket_classification(ticket_id, payload, current_user)
    return serialize_ticket(ticket, include_history=True, include_messages=True, current_user=current_user)


@router.patch("/{ticket_id}/prioridad", response_model=TicketDetail, summary="Cambiar prioridad final")
def update_ticket_priority_endpoint(
    ticket_id: int,
    payload: TicketPriorityUpdate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ticket = TicketService(db).update_ticket_priority(ticket_id, payload, current_user)
    return serialize_ticket(ticket, include_history=True, include_messages=True, current_user=current_user)


@router.get("/{ticket_id}/mensajes", response_model=list[TicketMessageRead], summary="Listar mensajes de ticket")
def list_ticket_messages(ticket_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return TicketService(db).list_ticket_messages(ticket_id, current_user)


@router.post("/{ticket_id}/mensajes", response_model=TicketMessageRead, status_code=status.HTTP_201_CREATED, summary="Crear mensaje de ticket")
def create_ticket_message_endpoint(
    ticket_id: int,
    payload: TicketMessageCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    message = TicketService(db).create_ticket_message(ticket_id, payload, current_user)
    return serialize_message(message)


@router.get("/{ticket_id}/historial", response_model=list[TicketHistoryRead], summary="Listar historial de ticket")
def list_ticket_history(ticket_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return TicketService(db).list_ticket_history(ticket_id, current_user)
