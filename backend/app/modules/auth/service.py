import datetime as dt
import uuid
from typing import Optional
from fastapi import status
from sqlalchemy.orm import Session
from app.core.envelope import ApiError
from app.core.security import (
    create_access_token,
    ensure_aware,
    generate_handoff_code,
    get_password_hash,
    hash_token,
    iso_utc,
    utcnow,
    verify_password,
)
from app.models.profile import ProfileFieldValue, UserProfile
from app.models.user import ExtensionHandoffCode, User, UserSession
from app.modules.privacy.service import record_audit_event


def _serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "fullName": user.full_name,
        "full_name": user.full_name,
        "phoneNumber": user.phone_number,
        "phone_number": user.phone_number,
        "isActive": user.is_active,
        "is_active": user.is_active,
        "isVerified": user.is_verified,
        "is_verified": user.is_verified,
        "createdAt": iso_utc(user.created_at),
        "created_at": iso_utc(user.created_at),
    }


def _split_full_name_suggestion(full_name: str) -> tuple[Optional[str], Optional[str], Optional[str]]:
    parts = [p for p in full_name.strip().split() if p]
    if not parts:
        return None, None, None
    if len(parts) == 1:
        return parts[0], None, None
    if len(parts) == 2:
        return parts[0], None, parts[1]
    return parts[0], " ".join(parts[1:-1]), parts[-1]


def _create_session_and_token(
    db: Session,
    user: User,
    *,
    client_type: str = "web",
    user_agent: Optional[str] = None,
) -> tuple[UserSession, str]:
    session_id = str(uuid.uuid4())
    token, expires_at = create_access_token(
        subject=user.id,
        session_id=session_id,
        extra_claims={"email": user.email, "client_type": client_type},
    )
    session = UserSession(
        id=session_id,
        user_id=user.id,
        client_type=client_type,
        user_agent=(user_agent or "")[:250] or None,
        expires_at=expires_at,
    )
    db.add(session)
    db.flush()
    return session, token


def register_user(
    db: Session,
    *,
    full_name: str,
    email: str,
    password: str,
    phone_number: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> dict:
    normalized_email = email.strip().lower()
    existing = db.query(User).filter(User.email == normalized_email).first()
    if existing:
        raise ApiError(
            code="CONFLICT",
            message="An account with this email address already exists.",
            status_code=status.HTTP_409_CONFLICT,
        )

    cleaned_name = full_name.strip()
    cleaned_phone = phone_number.strip() if phone_number and phone_number.strip() else None

    user = User(
        email=normalized_email,
        password_hash=get_password_hash(password),
        full_name=cleaned_name,
        phone_number=cleaned_phone,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    db.flush()

    first, middle, last = _split_full_name_suggestion(cleaned_name)
    profile = UserProfile(
        user_id=user.id,
        full_name=cleaned_name,
        first_name=first,
        middle_name=middle,
        last_name=last,
        email=normalized_email,
        phone=cleaned_phone,
    )
    db.add(profile)

    # Seed user-entered canonical general profile fields for full_name and email (keep full_name intact!)
    db.add(
        ProfileFieldValue(
            user_id=user.id,
            canonical_key="full_name",
            value_json=cleaned_name,
            display_value=cleaned_name,
            verification_status="USER_VERIFIED",
            source_type="USER_ENTERED",
            source_label="Account registration",
            aliases_json=["applicant name", "name"],
        )
    )
    db.add(
        ProfileFieldValue(
            user_id=user.id,
            canonical_key="email",
            value_json=normalized_email,
            display_value=normalized_email,
            verification_status="USER_VERIFIED",
            source_type="USER_ENTERED",
            source_label="Account registration",
            aliases_json=["email address", "email id"],
        )
    )
    if cleaned_phone:
        db.add(
            ProfileFieldValue(
                user_id=user.id,
                canonical_key="phone",
                value_json=cleaned_phone,
                display_value=cleaned_phone,
                verification_status="USER_VERIFIED",
                source_type="USER_ENTERED",
                source_label="Account registration",
                aliases_json=["mobile", "phone number"],
            )
        )

    session, token = _create_session_and_token(
        db, user, client_type="web", user_agent=user_agent
    )
    record_audit_event(
        db,
        user_id=user.id,
        event_type="USER_REGISTERED",
        resource_type="user",
        resource_id=user.id,
        metadata_safe={"clientType": "web"},
        commit=False,
    )
    db.commit()
    db.refresh(user)

    return {
        "access_token": token,
        "token_type": "bearer",
        "session_id": session.id,
        "user": _serialize_user(user),
    }


def authenticate_user(
    db: Session,
    *,
    identifier: str,
    password: str,
    user_agent: Optional[str] = None,
) -> dict:
    normalized_email = identifier.strip().lower()
    user = db.query(User).filter(User.email == normalized_email).first()
    if not user or not verify_password(password, user.password_hash):
        raise ApiError(
            code="UNAUTHENTICATED",
            message="Invalid email or password. Please check your credentials and try again.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise ApiError(
            code="FORBIDDEN",
            message="This account is currently deactivated.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    session, token = _create_session_and_token(
        db, user, client_type="web", user_agent=user_agent
    )
    record_audit_event(
        db,
        user_id=user.id,
        event_type="USER_SIGNED_IN",
        resource_type="user_session",
        resource_id=session.id,
        metadata_safe={"clientType": "web"},
        commit=False,
    )
    db.commit()

    return {
        "access_token": token,
        "token_type": "bearer",
        "session_id": session.id,
        "user": _serialize_user(user),
    }


def logout_session(db: Session, user: User, session: UserSession) -> dict:
    if session.revoked_at is None:
        session.revoked_at = utcnow()
        record_audit_event(
            db,
            user_id=user.id,
            event_type="USER_SIGNED_OUT",
            resource_type="user_session",
            resource_id=session.id,
            metadata_safe={"clientType": session.client_type},
            commit=False,
        )
        db.commit()
    return {"signedOut": True, "sessionId": session.id}


def create_extension_handoff(db: Session, user: User) -> dict:
    """Issue a one-time short-lived code for browser extension pairing (AUTH-04)."""
    raw_code = generate_handoff_code()
    expires_at = utcnow() + dt.timedelta(minutes=5)
    record = ExtensionHandoffCode(
        user_id=user.id,
        code_hash=hash_token(raw_code),
        expires_at=expires_at,
    )
    db.add(record)
    record_audit_event(
        db,
        user_id=user.id,
        event_type="EXTENSION_HANDOFF_CREATED",
        resource_type="extension_handoff_code",
        resource_id=record.id,
        metadata_safe={"ttlSeconds": 300},
        commit=False,
    )
    db.commit()
    return {
        "handoffCode": raw_code,
        "expiresAt": iso_utc(expires_at),
        "instructions": "Paste this one-time pairing code inside the FormSaathi / SaralForm browser extension popup within 5 minutes. Never share this code.",
    }


def exchange_extension_handoff(
    db: Session,
    *,
    handoff_code: str,
    user_agent: Optional[str] = None,
) -> dict:
    hashed = hash_token(handoff_code.strip())
    record = (
        db.query(ExtensionHandoffCode)
        .filter(ExtensionHandoffCode.code_hash == hashed)
        .first()
    )
    if not record or record.used_at is not None:
        raise ApiError(
            code="UNAUTHENTICATED",
            message="Invalid or already-used extension pairing code.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )
    expires_at = ensure_aware(record.expires_at)
    if expires_at is not None and expires_at <= utcnow():
        raise ApiError(
            code="UNAUTHENTICATED",
            message="Extension pairing code has expired. Generate a new code from the web app.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    user = db.query(User).filter(User.id == record.user_id).first()
    if not user or not user.is_active:
        raise ApiError(
            code="UNAUTHENTICATED",
            message="Account unavailable for extension sign-in.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    record.used_at = utcnow()
    session, token = _create_session_and_token(
        db, user, client_type="extension", user_agent=user_agent
    )
    record_audit_event(
        db,
        user_id=user.id,
        event_type="EXTENSION_SIGNED_IN",
        resource_type="user_session",
        resource_id=session.id,
        metadata_safe={"clientType": "extension"},
        commit=False,
    )
    db.commit()

    return {
        "access_token": token,
        "token_type": "bearer",
        "session_id": session.id,
        "user": _serialize_user(user),
    }
