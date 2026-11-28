import logging
import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
import app.models  # noqa: F401
from app.api.routes import api_router
from app.core.config import settings
from app.core.envelope import ApiError, error_response, success_response
from app.core.logging_middleware import RequestContextMiddleware
from app.database.session import SessionLocal, init_db

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    init_db()
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="FormSaathi / SaralForm Core Platform API (Workstream 1)",
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    docs_url=f"{settings.API_V1_STR}/docs",
    redoc_url=f"{settings.API_V1_STR}/redoc",
    lifespan=lifespan,
)

app.add_middleware(RequestContextMiddleware)

if settings.BACKEND_CORS_ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.BACKEND_CORS_ORIGINS,
        allow_origin_regex=r"^chrome-extension://[a-p]{32}$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )


@app.exception_handler(ApiError)
async def handle_api_error(request: Request, exc: ApiError):
    return error_response(
        request,
        code=exc.code,
        message=exc.message,
        status_code=exc.status_code,
        details=exc.details,
        headers=exc.headers,
    )


@app.exception_handler(RequestValidationError)
async def handle_validation_error(request: Request, exc: RequestValidationError):
    for err in exc.errors():
        loc = err.get("loc", ())
        msg = str(err.get("msg", ""))
        if "UNSUPPORTED_PAGE_CONTEXT" in msg or ("inputType" in loc and "excluded" in msg.lower()):
            return error_response(
                request,
                code="UNSUPPORTED_PAGE_CONTEXT",
                message=msg,
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                details=[{"loc": list(loc), "msg": msg}],
            )
    return error_response(
        request,
        code="VALIDATION_ERROR",
        message="Request validation failed.",
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        details=[
            {"loc": list(e.get("loc", [])), "msg": str(e.get("msg", "")), "type": e.get("type", "")}
            for e in exc.errors()
        ],
    )


@app.exception_handler(HTTPException)
async def handle_http_exception(request: Request, exc: HTTPException):
    code = "INTERNAL_ERROR"
    if exc.status_code == 401:
        code = "UNAUTHENTICATED"
    elif exc.status_code == 403:
        code = "FORBIDDEN"
    elif exc.status_code == 404:
        code = "NOT_FOUND"
    elif exc.status_code == 429:
        code = "RATE_LIMITED"
    return error_response(
        request,
        code=code,
        message=str(exc.detail),
        status_code=exc.status_code,
        headers=exc.headers,
    )


@app.exception_handler(Exception)
async def handle_unexpected_exception(request: Request, _exc: Exception):
    return error_response(
        request,
        code="INTERNAL_ERROR",
        message="An unexpected server error occurred.",
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )


app.include_router(api_router, prefix=settings.API_V1_STR)


@app.get("/")
def root(request: Request):
    return success_response(
        request,
        {
            "app": settings.PROJECT_NAME,
            "version": settings.VERSION,
            "status": "online",
            "apiBase": settings.API_V1_STR,
            "docs": f"{settings.API_V1_STR}/docs",
        },
    )


@app.get(f"{settings.API_V1_STR}/health")
def health_check(request: Request):
    db_status = "connected"
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
    except Exception:
        db_status = "error"

    storage_ok = os.path.isdir(settings.UPLOAD_DIR)
    return success_response(
        request,
        {
            "status": "healthy" if db_status == "connected" else "degraded",
            "database": db_status,
            "storage": "ready" if storage_ok else "initializing",
            "dialect": "sqlite" if settings.DATABASE_URL.startswith("sqlite") else "postgresql",
            "intelligenceProvider": "configured" if settings.GEMINI_API_KEY else "workstream2-stub",
            "environment": settings.ENVIRONMENT,
        },
    )
