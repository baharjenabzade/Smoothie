"""learners' own sticky notes

Revision ID: b8d4f2a6c1e7
Revises: a7c3e9f1b5d8
Create Date: 2026-12-28 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b8d4f2a6c1e7'
down_revision: Union[str, Sequence[str], None] = 'a7c3e9f1b5d8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'sticky_notes',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('page', sa.String(length=140), nullable=False),
        sa.Column('title', sa.String(length=200), nullable=False),
        sa.Column('quote', sa.String(length=300), nullable=False),
        sa.Column('nth', sa.Integer(), nullable=False),
        sa.Column('text', sa.Text(), nullable=False),
        sa.Column('color', sa.String(length=10), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index('ix_sticky_notes_user_page', 'sticky_notes', ['user_id', 'page'])


def downgrade() -> None:
    op.drop_table('sticky_notes')
