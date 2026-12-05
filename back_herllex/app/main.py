from contextlib import asynccontextmanager
import logging
import asyncio
from contextlib import suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.infrastructure.config import settings
from app.presentation.api.error_handlers import register_exception_handlers
from app.infrastructure.logging_config import configure_logging
from app.presentation.api.dependencies.database import get_db
from app.infrastructure.tickets.auto_close_scheduler import auto_close_loop
from app.presentation.api.routers import admin_audit, auth, catalogs, clients, dashboard, health, notifications, reports, systems, tickets, users


configure_logging(settings.environment)
logger = logging.getLogger("herlles.api")


@asynccontextmanager
async def lifespan(application: FastAPI):
    logger.info("Iniciando Herlles Support API")
    task = None if get_db in application.dependency_overrides else asyncio.create_task(auto_close_loop())
    try:
        yield
    finally:
        if task is not None:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task


app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

register_exception_handlers(app)

allowed_origins = [settings.frontend_url]
if settings.frontend_url == "http://localhost:5173":
    allowed_origins.append("http://127.0.0.1:5173")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix=settings.api_prefix)
app.include_router(auth.router, prefix=settings.api_prefix)
app.include_router(users.router, prefix=settings.api_prefix)
app.include_router(admin_audit.router, prefix=settings.api_prefix)
app.include_router(clients.router, prefix=settings.api_prefix)
app.include_router(catalogs.router, prefix=settings.api_prefix)
app.include_router(systems.router, prefix=settings.api_prefix)
app.include_router(tickets.router, prefix=settings.api_prefix)
app.include_router(notifications.router, prefix=settings.api_prefix)
app.include_router(dashboard.router, prefix=settings.api_prefix)
app.include_router(reports.router, prefix=settings.api_prefix)
