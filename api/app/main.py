from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.routing import APIRoute

from .auth import TokenVerifier
from .config import Settings
from .db import Database
from .routers import health, jobs, profile
from .routers import settings as settings_router


def _operation_id(route: APIRoute) -> str:
    return route.name


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app.state.database.open()
        yield
        app.state.database.close()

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
    app.state.verifier = TokenVerifier.for_supabase(settings.auth_url)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
        expose_headers=["Content-Disposition"],
    )
    for router in (health.router, profile.router, jobs.router, settings_router.router):
        app.include_router(router, prefix="/api")
    return app
