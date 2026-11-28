import time
from collections import defaultdict, deque
from threading import Lock
from fastapi import Request, status
from app.core.config import settings
from app.core.envelope import ApiError


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding window rate limiter returning RATE_LIMITED envelope errors."""

    def __init__(self, max_requests: int = 30, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds

        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()

            if len(bucket) >= self.max_requests:
                raise ApiError(
                    code="RATE_LIMITED",
                    message="Too many requests. Please wait a moment and try again.",
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                )
            bucket.append(now)

            if len(self._hits) > 5000:
                stale_keys = [k for k, q in self._hits.items() if not q or q[-1] < cutoff]
                for stale_key in stale_keys:
                    del self._hits[stale_key]

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


auth_rate_limiter = SlidingWindowRateLimiter(
    max_requests=settings.AUTH_RATE_LIMIT_PER_MIN, window_seconds=60
)
upload_rate_limiter = SlidingWindowRateLimiter(
    max_requests=settings.UPLOAD_RATE_LIMIT_PER_MIN, window_seconds=60
)
intelligence_rate_limiter = SlidingWindowRateLimiter(
    max_requests=settings.INTELLIGENCE_RATE_LIMIT_PER_MIN, window_seconds=60
)


def _client_key(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def rate_limit_auth(request: Request) -> None:
    auth_rate_limiter.check(f"auth:{_client_key(request)}")


def rate_limit_upload(request: Request) -> None:
    upload_rate_limiter.check(f"upload:{_client_key(request)}")


def rate_limit_intelligence(request: Request) -> None:
    intelligence_rate_limiter.check(f"intel:{_client_key(request)}")
