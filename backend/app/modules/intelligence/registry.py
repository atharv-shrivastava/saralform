from typing import Callable, Optional
from sqlalchemy.orm import Session
from app.modules.intelligence.contracts import (
    IntelligenceService,
    ProfileReader,
    SqlAlchemyProfileReader,
)
from app.modules.intelligence.service import SaralFormIntelligenceService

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
    return SaralFormIntelligenceService(profile_reader)
