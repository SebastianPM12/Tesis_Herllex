"""Import the reviewed 2026 pretest workbook as read-only visible tickets.

Dry-run by default. The source workbook remains outside the repository.
Run Alembic to head before --apply. No ML inference or notifications are emitted.
"""

import argparse
import hashlib
import json
import secrets
import unicodedata
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import func, select, text

from app.infrastructure.database.models.admin_audit import AdminAudit
from app.infrastructure.database.models.category import Category
from app.infrastructure.database.models.client import Client
from app.infrastructure.database.models.client_system import ClientSystem
from app.infrastructure.database.models.priority import Priority
from app.infrastructure.database.models.role import Role
from app.infrastructure.database.models.system import System
from app.infrastructure.database.models.ticket import Ticket
from app.infrastructure.database.models.ticket_history import TicketHistory
from app.infrastructure.database.models.ticket_status import TicketStatus
from app.infrastructure.database.models.user import User
from app.infrastructure.database.session import SessionLocal
from app.infrastructure.security import get_password_hash
from app.infrastructure.time import utc_now


EXPECTED_SHA256 = "3c4197c759431d62686b42411fd26f895be7cd8e8fa89ee0137b46c3d7f05457"
EXPECTED_HEADERS = (
    "N°", "Cliente", "Producto / Sistema", "Módulo", "Título / Asunto",
    "Descripción", "Tipo / Categoría", "Prioridad sugerida",
    "Técnico que atendió", "Solución", "Fecha de Registro",
    "Fecha/hora resolución", "ID interno",
)
SOURCE_CLIENTS = {
    "HERLLES INDUSTRIES (equipo de desarrollo)": "HERLLES INDUSTRIES S.A.C.",
    "HERLLES INDUSTRIES (uso propio de su plataforma)": "HERLLES INDUSTRIES S.A.C.",
    "MOS BROKERS (cliente piloto)": "MOS BROKERS",
    "INCAMET PERÚ (hoy C y C Aranda)": "C&C Aranda",
    "": "C&C Aranda",  # Confirmed for the 38 OptyFab ERP rows without client.
}
IMPORT_EMAILS = {
    "C&C Aranda": "importacion.ccaranda@herlles.com",
    "MOS BROKERS": "importacion.mosbrokers@herlles.com",
    "HERLLES INDUSTRIES S.A.C.": "importacion.herllesindustries@herlles.com",
}
LIMA_TIME = timezone(timedelta(hours=-5))
MAIN_XML = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"


def name_key(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value)
    return " ".join("".join(c for c in normalized if not unicodedata.combining(c)).casefold().split())


def excel_utc(value: str) -> datetime:
    # The source uses Excel's 1900 date system; the user confirmed local Lima time.
    local = datetime(1899, 12, 30) + timedelta(seconds=round(float(value) * 86400))
    return local.replace(tzinfo=LIMA_TIME).astimezone(timezone.utc).replace(tzinfo=None)


@dataclass(frozen=True)
class SourceRow:
    excel_row: int
    number: int
    client_source: str
    client_name: str
    system: str
    module: str
    title: str
    description: str
    category: str
    priority: str
    technician: str
    solution: str
    created_at: datetime
    resolved_at: datetime | None
    original_code: str

    @property
    def code(self) -> str:
        return f"PRE-2026-{self.number:04d}"


def read_workbook(path: Path) -> tuple[list[SourceRow], str]:
    source_bytes = path.read_bytes()
    digest = hashlib.sha256(source_bytes).hexdigest()
    if digest != EXPECTED_SHA256:
        raise RuntimeError("El Excel cambió respecto al archivo revisado; detener importación.")
    with zipfile.ZipFile(path) as workbook:
        strings = [
            "".join(item.itertext())
            for item in ET.fromstring(workbook.read("xl/sharedStrings.xml")).findall(f"{{{MAIN_XML}}}si")
        ]
        sheet = ET.fromstring(workbook.read("xl/worksheets/sheet1.xml"))
        raw_rows = []
        for row in sheet.findall(f".//{{{MAIN_XML}}}sheetData/{{{MAIN_XML}}}row"):
            values: dict[str, str] = {}
            for cell in row.findall(f"{{{MAIN_XML}}}c"):
                column = "".join(character for character in cell.attrib["r"] if character.isalpha())
                node = cell.find(f"{{{MAIN_XML}}}v")
                inline = cell.find(f"{{{MAIN_XML}}}is")
                value = node.text if node is not None else ("".join(inline.itertext()) if inline is not None else "")
                if cell.attrib.get("t") == "s" and value:
                    value = strings[int(value)]
                values[column] = value or ""
            raw_rows.append((int(row.attrib["r"]), values))
    if len(raw_rows) != 577 or tuple(raw_rows[0][1].get(chr(65 + i), "") for i in range(13)) != EXPECTED_HEADERS:
        raise RuntimeError("Estructura del pretest inesperada.")
    records: list[SourceRow] = []
    for excel_row, values in raw_rows[1:]:
        try:
            number = int(values["A"])
            client_source = values.get("B", "").strip()
            client_name = SOURCE_CLIENTS[client_source]
            created_at = excel_utc(values["K"])
            resolved_at = excel_utc(values["L"]) if values.get("L", "").strip() else None
            solution = values.get("J", "").strip()
            row = SourceRow(
                excel_row=excel_row, number=number,
                client_source=client_source, client_name=client_name,
                system=values["C"].strip(), module=values.get("D", "").strip(),
                title=values["E"].strip(), description=values["F"].strip(),
                category=values["G"].strip().upper(), priority=values["H"].strip().upper(),
                technician=values["I"].strip(), solution=solution,
                created_at=created_at, resolved_at=resolved_at,
                original_code=values["M"].strip(),
            )
        except (KeyError, ValueError) as exc:
            raise RuntimeError(f"Fila {excel_row} incompatible con el contrato revisado.") from exc
        if (
            not row.title or len(row.title) > 200 or not row.description or not row.original_code
            or not row.system or not row.technician or row.created_at.year != 2026
            or (row.resolved_at is not None and (row.resolved_at < row.created_at or not row.solution))
        ):
            raise RuntimeError(f"Fila {excel_row} contiene datos faltantes o fechas incompatibles.")
        if not client_source and row.system != "OptyFab ERP":
            raise RuntimeError(f"Fila {excel_row} sin cliente fuera de OptyFab ERP.")
        records.append(row)
    if len(records) != 576 or sorted(row.number for row in records) != list(range(1, 577)):
        raise RuntimeError("Los números de fila no cubren exactamente las 576 incidencias.")
    if sum(not row.client_source for row in records) != 38:
        raise RuntimeError("Cambió la cantidad de filas sin cliente.")
    if Counter(bool(row.resolved_at) for row in records) != {True: 483, False: 93}:
        raise RuntimeError("Cambió la distribución de resoluciones.")
    if sum(bool(row.solution) and row.resolved_at is None for row in records) != 3:
        raise RuntimeError("Cambió la cantidad de soluciones sin fecha.")
    return records, digest


def catalogs(db, records: list[SourceRow]):
    clients = {row.razon_social: row for row in db.scalars(select(Client)).all()}
    systems = {row.nombre: row for row in db.scalars(select(System)).all()}
    categories = {row.nombre.upper(): row for row in db.scalars(select(Category)).all()}
    priorities = {row.nombre.upper(): row for row in db.scalars(select(Priority)).all()}
    statuses = {row.nombre: row for row in db.scalars(select(TicketStatus)).all()}
    technicians = {}
    for user in db.scalars(select(User).join(Role).where(Role.nombre == "TECNICO")).all():
        key = name_key(f"{user.nombres} {user.apellidos}")
        if key in technicians:
            raise RuntimeError(f"Hay técnicos indistinguibles: {key}")
        technicians[key] = user
    if set(clients) != set(IMPORT_EMAILS) or set(systems) != {row.system for row in records}:
        raise RuntimeError("Clientes o sistemas cambiaron desde la revisión.")
    if set(categories) != {row.category for row in records} or set(priorities) != {row.priority for row in records}:
        raise RuntimeError("Los catálogos de categoría o prioridad no coinciden con el Excel.")
    if not {"ASIGNADO", "RESUELTO"}.issubset(statuses):
        raise RuntimeError("Faltan estados ASIGNADO o RESUELTO.")
    if len(technicians) != 3 or {name_key(row.technician) for row in records} != set(technicians):
        raise RuntimeError("Los tres técnicos no coinciden con el Excel.")
    if any(not technician.activo for technician in technicians.values()):
        raise RuntimeError("Hay un técnico del pretest inactivo.")
    pairs = {(link.cliente_id, link.sistema_id) for link in db.scalars(select(ClientSystem)).all()}
    for row in records:
        if (clients[row.client_name].id, systems[row.system].id) not in pairs:
            raise RuntimeError(f"Falta asociación histórica cliente-sistema en fila {row.excel_row}.")
    return clients, systems, categories, priorities, statuses, technicians


def preflight(db, records: list[SourceRow]):
    db.execute(text("LOCK TABLE tickets, usuarios, ticket_historial IN SHARE ROW EXCLUSIVE MODE"))
    if db.scalar(select(func.count()).select_from(Ticket)) != 0:
        raise RuntimeError("La base ya tiene tickets; se cancela la importación para evitar duplicados.")
    if db.scalar(select(User.id).where(User.correo.in_(IMPORT_EMAILS.values()))) is not None:
        raise RuntimeError("Ya existen cuentas de importación.")
    return catalogs(db, records)


def apply_import(db, records: list[SourceRow], digest: str, actor_id: int) -> dict:
    actor = db.get(User, actor_id)
    if actor is None or not actor.activo or actor.rol.nombre != "ADMINISTRADOR":
        raise RuntimeError("El actor de importación debe ser un administrador activo.")
    clients, systems, categories, priorities, statuses, technicians = preflight(db, records)
    role = db.scalar(select(Role).where(Role.nombre == "CLIENTE"))
    if role is None:
        raise RuntimeError("Falta el rol CLIENTE.")
    importers = {}
    for client_name, email in IMPORT_EMAILS.items():
        account = User(
            cliente_id=clients[client_name].id, rol_id=role.id,
            nombres="Registro", apellidos="Historico", correo=email,
            password_hash=get_password_hash(secrets.token_urlsafe(32)),
            activo=False, debe_cambiar_password=True,
        )
        db.add(account)
        importers[client_name] = account
    db.flush()
    imported_at = utc_now()
    tickets = []
    for row in records:
        resolved = row.resolved_at is not None
        tickets.append(Ticket(
            codigo=row.code, cliente_id=clients[row.client_name].id,
            usuario_creador_id=importers[row.client_name].id,
            sistema_id=systems[row.system].id,
            titulo=row.title, descripcion=row.description,
            es_historico=True,
            categoria_predicha_id=None, categoria_final_id=categories[row.category].id,
            prioridad_sugerida_id=None, prioridad_final_id=priorities[row.priority].id,
            confianza_clasificacion=None,
            tecnico_asignado_id=technicians[name_key(row.technician)].id,
            tecnico_sugerido_id=None,
            estado_id=statuses["RESUELTO" if resolved else "ASIGNADO"].id,
            solucion=row.solution if resolved else None,
            fecha_creacion=row.created_at, fecha_clasificacion=None,
            fecha_asignacion=None, fecha_primera_respuesta=None,
            fecha_resolucion=row.resolved_at, fecha_cierre=None,
            fecha_actualizacion=imported_at,
        ))
    db.add_all(tickets)
    db.flush()
    for row, ticket in zip(records, tickets):
        details = (
            f"Importado de pre-test.xlsx (fila {row.excel_row}, N° {row.number}). "
            f"ID interno original: {row.original_code}. "
            f"Módulo original: {row.module or 'no indicado'}. "
            f"Cliente en la hoja: {row.client_source or 'no indicado; mapeado a C&C Aranda por confirmación del usuario'}. "
            "El creador individual y la fecha de cierre no figuran en la fuente."
        )
        if row.resolved_at is None:
            details += " La resolución no está documentada; ASIGNADO es un estado de representación, no prueba de que siga abierto."
        if row.solution and row.resolved_at is None:
            details += f" Texto de solución sin fecha de resolución: {row.solution}"
        db.add(TicketHistory(
            ticket_id=ticket.id, usuario_id=actor.id,
            tipo_evento="IMPORTACION_PRETEST", descripcion=details,
            valor_anterior=None, valor_nuevo=None, fecha=imported_at,
        ))
    db.add(AdminAudit(
        actor_id=actor.id, accion="IMPORTAR", recurso="PRETEST", recurso_id=0,
        antes=None,
        despues={"archivo_sha256": digest, "filas": len(records), "resueltos": 483, "sin_resolucion": 93},
        fecha=imported_at,
    ))
    db.flush()
    if db.scalar(select(func.count()).select_from(Ticket).where(Ticket.es_historico.is_(True))) != 576:
        raise RuntimeError("La importación no quedó completa.")
    if db.scalar(select(func.count()).select_from(TicketHistory).where(TicketHistory.tipo_evento == "IMPORTACION_PRETEST")) != 576:
        raise RuntimeError("La trazabilidad de importación no quedó completa.")
    return {"tickets": 576, "resueltos": 483, "sin_resolucion": 93, "cuentas_inactivas_creadas": 3}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Archivo pre-test.xlsx revisado")
    parser.add_argument("--apply", action="store_true", help="Aplicar en una sola transacción")
    parser.add_argument("--actor-id", type=int, help="ID del administrador que autoriza la importación")
    args = parser.parse_args()
    records, digest = read_workbook(args.source)
    summary = {
        "sha256": digest, "filas": len(records),
        "resueltos": sum(row.resolved_at is not None for row in records),
        "sin_resolucion": sum(row.resolved_at is None for row in records),
        "clientes_sin_indicar_mapeados_a_cc_aranda": sum(not row.client_source for row in records),
        "codigos_originales_repetidos": sum(count > 1 for count in Counter(row.original_code for row in records).values()),
    }
    if args.apply and args.actor_id is None:
        parser.error("--apply requiere --actor-id")
    with SessionLocal.begin() as db:
        if args.apply:
            result = apply_import(db, records, digest, args.actor_id)
        else:
            preflight(db, records)
            result = {"dry_run": True}
    print(json.dumps({**summary, **result}, ensure_ascii=True, indent=2))


if __name__ == "__main__":
    main()
