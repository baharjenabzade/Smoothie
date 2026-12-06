"""answer retry link and speaking metrics

Revision ID: d1a5e0c7b2f4
Revises: cea0afee1a46
Create Date: 2026-12-01 19:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd1a5e0c7b2f4'
down_revision: Union[str, Sequence[str], None] = 'cea0afee1a46'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('answers', schema=None) as batch_op:
        batch_op.add_column(sa.Column('retry_of_id', sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column('metrics', sa.JSON(), nullable=True))
        batch_op.create_index('ix_answers_retry_of_id', ['retry_of_id'], unique=False)
        batch_op.create_foreign_key('fk_answers_retry_of_id', 'answers', ['retry_of_id'], ['id'], ondelete='SET NULL')


def downgrade() -> None:
    with op.batch_alter_table('answers', schema=None) as batch_op:
        batch_op.drop_constraint('fk_answers_retry_of_id', type_='foreignkey')
        batch_op.drop_index('ix_answers_retry_of_id')
        batch_op.drop_column('metrics')
        batch_op.drop_column('retry_of_id')
