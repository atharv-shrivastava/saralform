import os
import sys
import tempfile
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

import app.models  # noqa: F401
from app.core.config import settings
from app.core.rate_limit import (
    auth_rate_limiter,
    intelligence_rate_limiter,
    upload_rate_limiter,
)
from app.database.base import Base
from app.database.session import SessionLocal, get_db, set_background_session_factory
from app.main import app as fastapi_app
from app.modules.intelligence.registry import register_intelligence_service

SQLALCHEMY_TEST_DATABASE_URL = "sqlite://"

test_engine = create_engine(
    SQLALCHEMY_TEST_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)


@event.listens_for(test_engine, "connect")
def _enable_sqlite_fks(dbapi_connection, _connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture()
def db_session():
    Base.metadata.create_all(bind=test_engine)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=test_engine)


@pytest.fixture()
def client(db_session, monkeypatch):
    auth_rate_limiter.reset()
    upload_rate_limiter.reset()
    intelligence_rate_limiter.reset()
    register_intelligence_service(None)

    with tempfile.TemporaryDirectory() as tmp_uploads:
        monkeypatch.setattr(settings, "UPLOAD_DIR", tmp_uploads)

        def override_get_db():
            try:
                yield db_session
            finally:
                pass

        set_background_session_factory(TestingSessionLocal)
        fastapi_app.dependency_overrides[get_db] = override_get_db
        with TestClient(fastapi_app) as test_client:
            yield test_client
        fastapi_app.dependency_overrides.clear()
        set_background_session_factory(SessionLocal)
        register_intelligence_service(None)
