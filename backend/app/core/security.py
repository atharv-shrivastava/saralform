import datetime as dt
import hashlib
import hmac
import secrets
from typing import Any, Optional, Union
import bcrypt
from jose import JWTError, jwt
from app.core.config import settings


def utcnow() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


def ensure_aware(value: Optional[dt.datetime]) -> Optional[dt.datetime]:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=dt.timezone.utc)
    return value


def iso_utc(value: Optional[dt.datetime]) -> Optional[str]:
    aware = ensure_aware(value)
    if aware is None:
        return None
    return aware.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    if not plain_password or not hashed_password:
        return False
    return bcrypt.checkpw(
        plain_password.encode("utf-8"),
        hashed_password.encode("utf-8"),
    )


def get_password_hash(password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def hash_token(raw_value: str) -> str:
    return hashlib.sha256(raw_value.encode("utf-8")).hexdigest()


def generate_handoff_code() -> str:
    return f"FS-{secrets.token_urlsafe(12)}"


def create_access_token(
    subject: Union[str, Any],
    session_id: str,
    expires_delta: Optional[dt.timedelta] = None,
    extra_claims: Optional[dict[str, Any]] = None,
) -> tuple[str, dt.datetime]:
    now = utcnow()
    expire = now + (
        expires_delta or dt.timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode: dict[str, Any] = {
        "exp": expire,
        "iat": now,
        "sub": str(subject),
        "jti": session_id,
    }
    if extra_claims:
        to_encode.update(extra_claims)
    token = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return token, expire


def decode_access_token(token: str) -> Optional[dict[str, Any]]:
    try:
        return jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
        )
    except JWTError:
        return None


def create_signed_document_token(
    user_id: str,
    document_id: str,
    ttl_seconds: Optional[int] = None,
) -> tuple[str, dt.datetime]:
    ttl = ttl_seconds or settings.SIGNED_URL_TTL_SECONDS
    expires_at = utcnow() + dt.timedelta(seconds=ttl)
    exp_ts = int(expires_at.timestamp())
    payload = f"{user_id}:{document_id}:{exp_ts}"
    sig = hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return f"{exp_ts}.{sig}", expires_at


def verify_signed_document_token(
    token: str,
    user_id: str,
    document_id: str,
) -> bool:
    try:
        exp_str, sig = token.split(".", 1)
        exp_ts = int(exp_str)
    except (ValueError, AttributeError):
        return False

    if exp_ts < int(utcnow().timestamp()):
        return False

    payload = f"{user_id}:{document_id}:{exp_ts}"
    expected_sig = hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(sig, expected_sig)
