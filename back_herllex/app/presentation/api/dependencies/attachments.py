from fastapi import Depends
from sqlalchemy.orm import Session

from app.application.attachments.use_cases import AttachmentRules
from app.infrastructure.config import settings
from app.presentation.api.dependencies.database import get_db
from app.infrastructure.attachments.local_file_storage import LocalFileStorageAdapter
from app.infrastructure.attachments.sqlalchemy_uow import SqlAlchemyAttachmentUnitOfWork


def get_attachment_uow(db: Session = Depends(get_db)) -> SqlAlchemyAttachmentUnitOfWork:
    return SqlAlchemyAttachmentUnitOfWork(db)


def get_file_storage() -> LocalFileStorageAdapter:
    return LocalFileStorageAdapter(settings.attachment_storage_path)


def get_attachment_rules() -> AttachmentRules:
    return AttachmentRules(max_size_bytes=settings.attachment_max_size_bytes)
