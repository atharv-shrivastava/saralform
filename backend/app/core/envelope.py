from typing import Any, Optional
from fastapi import Request
from fastapi.responses import JSONResponse
from app.contracts import ERROR_CODES


class ApiError(Exception):
    """Domain/API exception serialized using the frozen PRD Section 7.1 error envelope."""

    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 400,
        details: Optional[list[Any]] = None,
        headers: Optional[dict[str, str]] = None,
    ):
        self.code = code if code in ERROR_CODES else "INTERNAL_ERROR"
        self.message = message
        self.status_code = status_code
        self.details = details or []
        self.headers = headers or {}
        super().__init__(message)


def get_request_id(request: Request) -> str:
    return getattr(request.state, "request_id", "req_unknown")


def success_response(request: Request, data: Any, status_code: int = 200) -> JSONResponse:
    request_id = get_request_id(request)
    return JSONResponse(
        status_code=status_code,
        content={"data": data, "requestId": request_id},
        headers={"X-Request-Id": request_id},
    )


def error_response(
    request: Request,
    code: str,
    message: str,
    status_code: int = 400,
    details: Optional[list[Any]] = None,
    headers: Optional[dict[str, str]] = None,
) -> JSONResponse:
    request_id = get_request_id(request)
    safe_code = code if code in ERROR_CODES else "INTERNAL_ERROR"
    resp_headers = {"X-Request-Id": request_id}
    if headers:
        resp_headers.update(headers)
    return JSONResponse(
        status_code=status_code,
        content={
            "error": {
                "code": safe_code,
                "message": message,
                "details": details or [],
            },
            "requestId": request_id,
        },
        headers=resp_headers,
    )
