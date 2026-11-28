"""Widen document extraction metadata and processing errors.

Revision ID: 6c3e1a9b7d42
Revises: 0e26492943a1
Create Date: 2026-11-29
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "6c3e1a9b7d42"
down_revision: Union[str, None] = "0e26492943a1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # OCR metadata contains a JSON quality report and a text preview (up to 800 chars).
    # Warning messages can also exceed 500 characters across multi-page documents.
    op.alter_column(
        "document_extractions",
        "raw_text_ref",
        existing_type=sa.String(length=500),
        type_=sa.Text(),
        existing_nullable=True,
    )
    op.alter_column(
        "document_extractions",
        "error_message",
        existing_type=sa.String(length=500),
        type_=sa.Text(),
        existing_nullable=True,
    )
    op.alter_column(
        "processing_jobs",
        "error_message",
        existing_type=sa.String(length=500),
        type_=sa.Text(),
        existing_nullable=True,
    )


def downgrade() -> None:
    # Intentionally retain TEXT columns on downgrade so longer OCR metadata and
    # error messages are never truncated or rejected during a rollback.
    pass
