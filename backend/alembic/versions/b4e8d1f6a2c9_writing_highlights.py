"""writing answer highlights

Revision ID: b4e8d1f6a2c9
Revises: a9f3c2d7e1b4
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'b4e8d1f6a2c9'
down_revision: Union[str, Sequence[str], None] = 'a9f3c2d7e1b4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("writing_answers") as b:
        b.add_column(sa.Column("highlights", sa.JSON(), nullable=False, server_default="[]"))


def downgrade() -> None:
    with op.batch_alter_table("writing_answers") as b:
        b.drop_column("highlights")
