import threading
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute

from . import clock
from .agents.groq import Groq
from .auth import TokenVerifier
from .config import Settings
from .db import Database
from .pipeline.templates import load_templates
from .routers import (
    admin,
    bin,
    copilot,
    credits,
    documents, finance, health, jobs, planner, profile, sections, syllabus, universities, visa,
)
from .routers import settings as settings_router
from .services.crypto import FieldCipher
from .services.rates import Frankfurter
from .services.storage import Storage
from .worker.handlers import Services
from .worker.runner import Worker


def _operation_id(route: APIRoute) -> str:
    return route.name


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app.state.database.open()
        stop, thread = threading.Event(), None
        if settings.run_worker:
            services = Services(
                settings, app.state.storage, app.state.templates, app.state.cipher, app.state.fx
            )
            worker = Worker(app.state.database, services)
            thread = threading.Thread(target=worker.run_forever, args=(stop,), daemon=True)
            thread.start()
        yield
        stop.set()
        if thread:
            thread.join(timeout=10)
        app.state.database.close()
        app.state.storage.close()
        app.state.groq.close()

    production = settings.environment == "production"
    app = FastAPI(
        title="Master's Portal API",
        version="0.1.0",
        lifespan=lifespan,
        docs_url=None if production else "/docs",
        redoc_url=None,
        openapi_url=None if production else "/openapi.json",
        generate_unique_id_function=_operation_id,
    )
    app.state.settings = settings
    app.state.database = Database(settings.database_url)
    app.state.storage = Storage(settings)
    app.state.fx = Frankfurter(settings.frankfurter_url)
    app.state.cipher = FieldCipher(settings.field_encryption_key.get_secret_value())
    app.state.templates = load_templates(settings.templates_dir)
    app.state.groq = Groq(settings)
    app.state.verifier = TokenVerifier.for_supabase(settings.auth_url, settings.server_url)

    # Stops an oversized upload before it is read. The exact limit is checked per file.
    largest = (settings.upload_limit_mb + 1) * 1024 * 1024

    @app.middleware("http")
    async def limit_body(request: Request, call_next):
        length = request.headers.get("content-length")
        if request.method in ("POST", "PUT", "PATCH") and (
            length is None and "transfer-encoding" in request.headers
            or (length or "").isdigit() and int(length) > largest
        ):
            detail = {"code": "file_too_large", "message": "That upload is too large."}
            return JSONResponse({"detail": detail}, status_code=413)
        return await call_next(request)

    @app.middleware("http")
    async def callers_zone(request: Request, call_next):
        clock.zone.set(request.headers.get("x-timezone"))
        return await call_next(request)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type", "X-Timezone"],
        expose_headers=["Content-Disposition"],
    )
    routers = (health, profile, sections, documents, jobs, universities, planner, finance, syllabus, visa, credits, settings_router, bin, admin, copilot)
    for module in routers:
        app.include_router(module.router, prefix="/api")
    return app
