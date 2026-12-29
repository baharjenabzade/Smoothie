"""teacher's own band, and whether feedback was helpful

Revision ID: d1f6b4c8e3a5
Revises: c9e5a3b7d2f4
Create Date: 2026-12-30 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd1f6b4c8e3a5'
down_revision: Union[str, Sequence[str], None] = 'c9e5a3b7d2f4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('teacher_notes', sa.Column('band', sa.Float(), nullable=True))
    op.add_column('answers', sa.Column('helpful', sa.Boolean(), nullable=True))
    op.add_column('writing_answers', sa.Column('helpful', sa.Boolean(), nullable=True))


def downgrade() -> None:
    op.drop_column('writing_answers', 'helpful')
    op.drop_column('answers', 'helpful')
    op.drop_column('teacher_notes', 'band')
