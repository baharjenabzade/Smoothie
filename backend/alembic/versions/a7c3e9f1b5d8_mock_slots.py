"""mock tests with a teacher: times, bookings, payment and the evaluation file

Revision ID: a7c3e9f1b5d8
Revises: e8a2b6d4f1c5
Create Date: 2026-12-26 21:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a7c3e9f1b5d8'
down_revision: Union[str, Sequence[str], None] = 'e8a2b6d4f1c5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'mock_slots',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('teacher_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=True),
        sa.Column('starts_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('minutes', sa.Integer(), nullable=False),
        sa.Column('status', sa.String(length=10), nullable=False),
        sa.Column('held_until', sa.DateTime(timezone=True), nullable=True),
        sa.Column('link', sa.String(length=500), nullable=False, server_default=''),
        sa.Column('bands', sa.JSON(), nullable=True),
        sa.Column('file_name', sa.String(length=160), nullable=False, server_default=''),
        sa.Column('file_mime', sa.String(length=100), nullable=False, server_default=''),
        sa.Column('file_data', sa.LargeBinary(), nullable=True),
        sa.Column('evaluated_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('doc_id', sa.Integer(), sa.ForeignKey('knowledge_docs.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index('ix_mock_slots_user_id', 'mock_slots', ['user_id'])
    op.create_index('ix_mock_slots_starts_at', 'mock_slots', ['starts_at'])
    with op.batch_alter_table('payments', schema=None) as batch_op:
        batch_op.add_column(sa.Column('slot_id', sa.Integer(), nullable=True))
        batch_op.create_index('ix_payments_slot_id', ['slot_id'], unique=False)
        batch_op.create_foreign_key('fk_payments_slot_id', 'mock_slots', ['slot_id'], ['id'], ondelete='SET NULL')


def downgrade() -> None:
    with op.batch_alter_table('payments', schema=None) as batch_op:
        batch_op.drop_constraint('fk_payments_slot_id', type_='foreignkey')
        batch_op.drop_index('ix_payments_slot_id')
        batch_op.drop_column('slot_id')
    op.drop_table('mock_slots')
