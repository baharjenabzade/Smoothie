"""teacher notes

Revision ID: e8a2b6d4f1c5
Revises: d5f1a9c3e7b2
Create Date: 2026-12-24 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'e8a2b6d4f1c5'
down_revision: Union[str, Sequence[str], None] = 'd5f1a9c3e7b2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

WORK = {'answer_id': 'answers', 'writing_answer_id': 'writing_answers', 'mock_test_id': 'mock_tests', 'sim_attempt_id': 'sim_attempts'}


def upgrade() -> None:
    op.create_table(
        'teacher_notes',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('teacher_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('text', sa.Text(), nullable=False),
        *[sa.Column(c, sa.Integer(), sa.ForeignKey(f'{t}.id', ondelete='CASCADE'), nullable=True) for c, t in WORK.items()],
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    )
    for c in ('user_id', *WORK):
        op.create_index(f'ix_teacher_notes_{c}', 'teacher_notes', [c])


def downgrade() -> None:
    op.drop_table('teacher_notes')
