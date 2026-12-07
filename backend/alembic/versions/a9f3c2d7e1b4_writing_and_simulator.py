"""writing answers and exam simulator attempts

Revision ID: a9f3c2d7e1b4
Revises: c7a1d5e2f9b3
Create Date: 2026-12-08 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a9f3c2d7e1b4'
down_revision: Union[str, Sequence[str], None] = 'c7a1d5e2f9b3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'writing_answers',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('prompt_id', sa.String(length=60), nullable=False),
        sa.Column('task', sa.Integer(), nullable=False),
        sa.Column('mode', sa.String(length=10), nullable=False),
        sa.Column('text', sa.Text(), nullable=False),
        sa.Column('word_count', sa.Integer(), nullable=False),
        sa.Column('seconds', sa.Integer(), nullable=False),
        sa.Column('overall_band', sa.Float(), nullable=False),
        sa.Column('bands', sa.JSON(), nullable=False),
        sa.Column('feedback', sa.JSON(), nullable=False),
        sa.Column('provider', sa.String(length=40), nullable=False),
        sa.Column('model', sa.String(length=80), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('writing_answers', schema=None) as b:
        b.create_index(b.f('ix_writing_answers_user_id'), ['user_id'], unique=False)
        b.create_index(b.f('ix_writing_answers_prompt_id'), ['prompt_id'], unique=False)
        b.create_index(b.f('ix_writing_answers_created_at'), ['created_at'], unique=False)
    op.create_table(
        'sim_attempts',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('test_slug', sa.String(length=60), nullable=False),
        sa.Column('skill', sa.String(length=20), nullable=False),
        sa.Column('mode', sa.String(length=10), nullable=False),
        sa.Column('answers', sa.JSON(), nullable=False),
        sa.Column('score', sa.Integer(), nullable=False),
        sa.Column('total', sa.Integer(), nullable=False),
        sa.Column('band', sa.Float(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('sim_attempts', schema=None) as b:
        b.create_index(b.f('ix_sim_attempts_user_id'), ['user_id'], unique=False)
        b.create_index(b.f('ix_sim_attempts_test_slug'), ['test_slug'], unique=False)
        b.create_index(b.f('ix_sim_attempts_created_at'), ['created_at'], unique=False)


def downgrade() -> None:
    op.drop_table('sim_attempts')
    op.drop_table('writing_answers')
