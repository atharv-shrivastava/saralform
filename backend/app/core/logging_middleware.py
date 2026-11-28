import logging
import time
import uuid
from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware

logger = logging.getLogger("saralform.api")


class RequestContextMiddleware(BaseHTTPMiddleware):
    """Assigns requestId, adds security headers, and emits PII-free structured request logs."""

    async def dispatch(self, request: Request, call_next):
        incoming_id = request.headers.get("X-Request-Id")
        request_id = incoming_id.strip()[:64] if incoming_id and incoming_id.strip() else f"req_{uuid.uuid4().hex[:16]}"
        request.state.request_id = request_id
        started = time.perf_counter()

        response = await call_next(request)
        latency_ms = round((time.perf_counter() - started) * 1000, 2)

        response.headers["X-Request-Id"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"

        logger.info(
            "request_completed requestId=%s method=%s path=%s status=%s latency_ms=%s",
            request_id,
            request.method,
            request.url.path,
            response.status_code,
            latency_ms,
        )
        return response
