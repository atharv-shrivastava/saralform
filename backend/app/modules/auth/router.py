from typing import Optional
from fastapi import APIRouter, Depends, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr, Field, model_validator
from sqlalchemy.orm import Session
from app.api.deps import get_auth_context, get_current_active_user
from app.core.envelope import success_response
from app.core.rate_limit import rate_limit_auth
from app.database.session import get_db
from app.models.user import User, UserSession
from app.modules.auth.service import (
    _serialize_user,
    authenticate_user,
    create_extension_handoff,
    exchange_extension_handoff,
    logout_session,
    register_user,
)
from app.modules.privacy.service import record_audit_event

router = APIRouter(prefix="/auth", tags=["Authentication"])


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=255)
    email: EmailStr
    phone_number: Optional[str] = Field(default=None, max_length=40)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: Optional[EmailStr] = None
    username: Optional[str] = None
    password: str = Field(..., min_length=1, max_length=128)

    @model_validator(mode="after")
    def validate_identifier(self):
        identifier = self.email or self.username
        if not identifier or not identifier.strip():
            raise ValueError("Either email or username must be provided")
        return self

    @property
    def identifier(self) -> str:
        return (self.email or self.username or "").strip().lower()


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ExtensionExchangeRequest(BaseModel):
    handoffCode: str = Field(..., min_length=6, max_length=128)


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_auth)],
)
def register(
    payload: RegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    result = register_user(
        db,
        full_name=payload.full_name,
        email=payload.email,
        password=payload.password,
        phone_number=payload.phone_number,
        user_agent=request.headers.get("user-agent"),
    )
    return success_response(request, result, status_code=status.HTTP_201_CREATED)


@router.post("/login", dependencies=[Depends(rate_limit_auth)])
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    result = authenticate_user(
        db,
        identifier=payload.identifier,
        password=payload.password,
        user_agent=request.headers.get("user-agent"),
    )
    return success_response(request, result)


@router.post("/token", dependencies=[Depends(rate_limit_auth)])
def login_oauth2_form(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    result = authenticate_user(
        db,
        identifier=form_data.username,
        password=form_data.password,
        user_agent=request.headers.get("user-agent"),
    )
    return result


@router.post("/logout")
def logout(
    request: Request,
    auth_ctx: tuple[User, UserSession] = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    user, session = auth_ctx
    return success_response(request, logout_session(db, user, session))


@router.get("/me")
def read_auth_me(
    request: Request,
    current_user: User = Depends(get_current_active_user),
):
    return success_response(request, _serialize_user(current_user))


@router.post("/forgot-password", dependencies=[Depends(rate_limit_auth)])
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    normalized = payload.email.strip().lower()
    user = db.query(User).filter(User.email == normalized).first()
    if user:
        record_audit_event(
            db,
            user_id=user.id,
            event_type="PASSWORD_RESET_REQUESTED",
            resource_type="user",
            resource_id=user.id,
            metadata_safe={"delivery": "simulated_dev"},
        )
    return success_response(
        request,
        {
            "message": "If an account exists with that email address, recovery instructions have been dispatched.",
        },
    )


@router.post("/extension-handoff")
def issue_extension_handoff(
    request: Request,
    auth_ctx: tuple[User, UserSession] = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    user, _ = auth_ctx
    return success_response(request, create_extension_handoff(db, user))


@router.post("/extension-exchange", dependencies=[Depends(rate_limit_auth)])
def exchange_extension_code(
    payload: ExtensionExchangeRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    result = exchange_extension_handoff(
        db,
        handoff_code=payload.handoffCode,
        user_agent=request.headers.get("user-agent") or "Chrome Extension",
    )
    return success_response(request, result)
