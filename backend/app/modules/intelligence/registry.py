from typing import Callable, Optional
from sqlalchemy.orm import Session
from app.core.config import settings
from app.modules.intelligence.contracts import (
    IntelligenceService,
    ProfileReader,
    SqlAlchemyProfileReader,
)
from app.modules.intelligence.service import SaralFormIntelligenceService
from app.modules.intelligence.remote import RemoteIntelligenceService

IntelligenceFactory = Callable[[ProfileReader], IntelligenceService]

_custom_factory: Optional[IntelligenceFactory] = None


def register_intelligence_service(factory: Optional[IntelligenceFactory]) -> None:
    """Allow tests or alternate providers to override the active IntelligenceService cleanly."""
    global _custom_factory
    _custom_factory = factory


def get_intelligence_service(db: Session) -> IntelligenceService:
    profile_reader = SqlAlchemyProfileReader(db)
    if _custom_factory is not None:
        return _custom_factory(profile_reader)

    remote_url = settings.INTELLIGENCE_SERVICE_URL.strip()
    remote_token = settings.INTELLIGENCE_INTERNAL_TOKEN.strip()
    if bool(remote_url) != bool(remote_token):
        raise RuntimeError(
            "Configure both INTELLIGENCE_SERVICE_URL and INTELLIGENCE_INTERNAL_TOKEN "
            "to enable the Node.js intelligence service."
        )
    if remote_url and remote_token:
        return RemoteIntelligenceService(profile_reader)

    # Local Python implementation remains available for development and as an explicit fallback.
    return SaralFormIntelligenceService(profile_reader)
