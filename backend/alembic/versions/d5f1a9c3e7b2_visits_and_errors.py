"""page views and error events

Revision ID: d5f1a9c3e7b2
Revises: b7e2c9f4a1d3
Create Date: 2026-12-24 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd5f1a9c3e7b2'
down_revision: Union[str, Sequence[str], None] = 'b7e2c9f4a1d3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'page_views',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('day', sa.Date(), nullable=False),
        sa.Column('path', sa.String(60), nullable=False),
        sa.Column('visitor', sa.String(16), nullable=False),
        sa.Column('referrer', sa.String(100), server_default='', nullable=False),
    )
    op.create_index('ix_page_views_day', 'page_views', ['day'])
    op.create_table(
        'error_events',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('fingerprint', sa.String(32), nullable=False),
        sa.Column('source', sa.String(10), nullable=False),
        sa.Column('title', sa.String(300), nullable=False),
        sa.Column('path', sa.String(120), nullable=False),
        sa.Column('detail', sa.Text(), nullable=False),
        sa.Column('count', sa.Integer(), nullable=False),
        sa.Column('first_seen', sa.DateTime(timezone=True), nullable=False),
        sa.Column('last_seen', sa.DateTime(timezone=True), nullable=False),
        sa.Column('fixed', sa.Boolean(), server_default='0', nullable=False),
    )
    op.create_index('ix_error_events_fingerprint', 'error_events', ['fingerprint'], unique=True)
    op.create_index('ix_error_events_last_seen', 'error_events', ['last_seen'])


def downgrade() -> None:
    op.drop_table('error_events')
    op.drop_table('page_views')
