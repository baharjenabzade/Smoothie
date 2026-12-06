"""mock tests

Revision ID: e2b6f1d8c3a5
Revises: d1a5e0c7b2f4
Create Date: 2026-12-01 19:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'e2b6f1d8c3a5'
down_revision: Union[str, Sequence[str], None] = 'd1a5e0c7b2f4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'mock_tests',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('status', sa.String(length=20), nullable=False),
        sa.Column('questions', sa.JSON(), nullable=False),
        sa.Column('overall_band', sa.Float(), nullable=True),
        sa.Column('bands', sa.JSON(), nullable=True),
        sa.Column('feedback', sa.JSON(), nullable=True),
        sa.Column('metrics', sa.JSON(), nullable=True),
        sa.Column('provider', sa.String(length=40), server_default='', nullable=False),
        sa.Column('model', sa.String(length=80), server_default='', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('finished_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('mock_tests', schema=None) as batch_op:
        batch_op.create_index('ix_mock_tests_user_id', ['user_id'], unique=False)
        batch_op.create_index('ix_mock_tests_created_at', ['created_at'], unique=False)
        batch_op.create_index('ix_mock_tests_finished_at', ['finished_at'], unique=False)


def downgrade() -> None:
    with op.batch_alter_table('mock_tests', schema=None) as batch_op:
        batch_op.drop_index('ix_mock_tests_finished_at')
        batch_op.drop_index('ix_mock_tests_created_at')
        batch_op.drop_index('ix_mock_tests_user_id')
    op.drop_table('mock_tests')
