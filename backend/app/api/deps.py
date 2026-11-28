from typing import Optional
from fastapi import Depends, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session, joinedload
from app.core.envelope import ApiError
from app.core.security import decode_access_token, ensure_aware, utcnow
from app.database.session import get_db
from app.models.user import User, UserSession

bearer_scheme = HTTPBearer(auto_error=False)


def _unauthenticated(message: str = "Missing, expired, or invalid authentication session.") -> ApiError:
    return ApiError(
        code="UNAUTHENTICATED",
        message=message,
        status_code=status.HTTP_401_UNAUTHORIZED,
        headers={"WWW-Authenticate": "Bearer"},
    )


def resolve_user_and_session(
    token: str,
    db: Session,
) -> tuple[User, UserSession]:
    payload = decode_access_token(token)
    if not payload:
        raise _unauthenticated()

    user_id = payload.get("sub")
    session_id = payload.get("jti")
    if not user_id or not isinstance(user_id, str) or not session_id or not isinstance(session_id, str):
        raise _unauthenticated()

    session = (
        db.query(UserSession)
        .filter(UserSession.id == session_id, UserSession.user_id == user_id)
        .first()
    )
    if not session or session.revoked_at is not None:
        raise _unauthenticated("Session has been revoked or does not exist.")

    expires_at = ensure_aware(session.expires_at)
    if expires_at is not None and expires_at <= utcnow():
        raise _unauthenticated("Session has expired. Please sign in again.")

    user = (
        db.query(User)
        .options(joinedload(User.profile))
        .filter(User.id == user_id)
        .first()
    )
    if not user:
        raise _unauthenticated()

    if not user.is_active:
        raise ApiError(
            code="FORBIDDEN",
            message="User account is inactive.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    session.last_seen_at = utcnow()
    db.commit()
    return user, session


def get_auth_context(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> tuple[User, UserSession]:
    if not credentials or not credentials.credentials:
        raise _unauthenticated()
    user, session = resolve_user_and_session(credentials.credentials, db)
    request.state.user_id = user.id
    request.state.session_id = session.id
    return user, session


def get_current_active_user(
    auth_ctx: tuple[User, UserSession] = Depends(get_auth_context),
) -> User:
    return auth_ctx[0]
