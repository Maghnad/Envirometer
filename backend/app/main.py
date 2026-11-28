"""Envirometer FastAPI application entry point, middleware, and routers."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.advisor.router import router as advisor_router
from app.aqi.router import router as aqi_router
from app.auth.router import router as auth_router
from app.config import get_settings
from app.database import init_db
from app.indoor.router import router as indoor_router
from app.profiles.router import router as profiles_router
from app.routines.router import router as routines_router
from app.shared.exceptions import AppError
from app.simulator.router import router as simulator_router
from app.swaps.router import router as swaps_router

logger = logging.getLogger("envirometer.api")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize relational schema cleanly on application startup."""
    await init_db()
    yield


def create_app() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = get_settings()
    app = FastAPI(
        title="Envirometer API",
        description="GenAI urban air quality assistant with deterministic telemetry.",
        version="0.1.0",
        lifespan=lifespan,
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None if settings.is_production else "/redoc",
        openapi_url=None if settings.is_production else "/openapi.json",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-CSRF-Token"],
    )

    @app.middleware("http")
    async def security_headers_middleware(
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        """Apply strict HTTP security headers and strip server fingerprints."""
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = (
            "camera=(), microphone=(), geolocation=()"
        )
        response.headers["Cross-Origin-Resource-Policy"] = "cross-origin"
        response.headers["X-Permitted-Cross-Domain-Policies"] = "none"
        response.headers["Strict-Transport-Security"] = (
            "max-age=31536000; includeSubDomains; preload"
        )
        for header_name in ("server", "x-powered-by"):
            if header_name in response.headers:
                del response.headers[header_name]
        return response

    @app.exception_handler(AppError)
    async def app_error_handler(_request: Request, exc: AppError) -> JSONResponse:
        """Convert typed domain exceptions into standardized JSON responses."""
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})

    @app.exception_handler(Exception)
    async def unhandled_error_handler(
        _request: Request, exc: Exception
    ) -> JSONResponse:
        """Return safe generic JSON on unexpected errors without leaking traces."""
        logger.exception("Unhandled server error: %s", type(exc).__name__)
        return JSONResponse(
            status_code=500, content={"detail": "Internal server error."}
        )

    @app.get("/health", tags=["Health"])
    async def health_check() -> dict[str, str]:
        """Return operational status for container and platform health probes."""
        return {"status": "ok", "service": "envirometer-api"}

    for domain_router in (
        auth_router,
        profiles_router,
        aqi_router,
        routines_router,
        indoor_router,
        swaps_router,
        advisor_router,
        simulator_router,
    ):
        app.include_router(domain_router)

    return app


app = create_app()
