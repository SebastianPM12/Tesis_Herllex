from fastapi import Depends
from sqlalchemy.orm import Session

from app.presentation.api.dependencies.database import get_db
from app.infrastructure.analytics.sqlalchemy_query import SqlAlchemyAnalyticsQuery


def get_analytics_query(db: Session = Depends(get_db)) -> SqlAlchemyAnalyticsQuery:
    return SqlAlchemyAnalyticsQuery(db)
