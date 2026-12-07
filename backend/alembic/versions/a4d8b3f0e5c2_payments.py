"""payments

Revision ID: a4d8b3f0e5c2
Revises: f3c7a2e9d4b1
Create Date: 2026-12-06 11:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a4d8b3f0e5c2'
down_revision: Union[str, Sequence[str], None] = 'f3c7a2e9d4b1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'payments',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('provider', sa.String(length=20), nullable=False),
        sa.Column('interval', sa.String(length=10), nullable=False),
        sa.Column('amount', sa.Integer(), nullable=False),
        sa.Column('currency', sa.String(length=8), nullable=False),
        sa.Column('discount_code_id', sa.Integer(), nullable=True),
        sa.Column('authority', sa.String(length=64), nullable=False),
        sa.Column('status', sa.String(length=12), nullable=False),
        sa.Column('ref_id', sa.String(length=64), server_default='', nullable=False),
        sa.Column('card_pan', sa.String(length=32), server_default='', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('paid_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['discount_code_id'], ['discount_codes.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('payments', schema=None) as batch_op:
        batch_op.create_index('ix_payments_user_id', ['user_id'], unique=False)
        batch_op.create_index('ix_payments_authority', ['authority'], unique=True)
        batch_op.create_index('ix_payments_created_at', ['created_at'], unique=False)


def downgrade() -> None:
    with op.batch_alter_table('payments', schema=None) as batch_op:
        batch_op.drop_index('ix_payments_created_at')
        batch_op.drop_index('ix_payments_authority')
        batch_op.drop_index('ix_payments_user_id')
    op.drop_table('payments')
