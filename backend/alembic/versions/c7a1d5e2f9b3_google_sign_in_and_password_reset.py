"""google sign-in and password reset

Revision ID: c7a1d5e2f9b3
Revises: b5e9c4a1f6d3
Create Date: 2026-12-07 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c7a1d5e2f9b3'
down_revision: Union[str, Sequence[str], None] = 'b5e9c4a1f6d3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.add_column(sa.Column('google_sub', sa.String(length=64), nullable=True))
        batch_op.add_column(sa.Column('email_verified', sa.Boolean(), server_default='0', nullable=False))
        batch_op.add_column(sa.Column('has_password', sa.Boolean(), server_default='1', nullable=False))
        batch_op.create_unique_constraint('uq_users_google_sub', ['google_sub'])


def downgrade() -> None:
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.drop_constraint('uq_users_google_sub', type_='unique')
        batch_op.drop_column('has_password')
        batch_op.drop_column('email_verified')
        batch_op.drop_column('google_sub')
