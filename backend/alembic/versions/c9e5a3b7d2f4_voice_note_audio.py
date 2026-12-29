"""keep club voice recordings in the database

Revision ID: c9e5a3b7d2f4
Revises: b8d4f2a6c1e7
Create Date: 2026-12-29 21:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c9e5a3b7d2f4'
down_revision: Union[str, Sequence[str], None] = 'b8d4f2a6c1e7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('room_messages', sa.Column('audio_data', sa.LargeBinary(), nullable=True))


def downgrade() -> None:
    op.drop_column('room_messages', 'audio_data')
