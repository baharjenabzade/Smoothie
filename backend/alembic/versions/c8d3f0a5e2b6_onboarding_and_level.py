"""first-visit questionnaire answers and placement level on users

Revision ID: c8d3f0a5e2b6
Revises: b7c2e9a4d1f5
"""
import sqlalchemy as sa
from alembic import op

revision = "c8d3f0a5e2b6"
down_revision = "b7c2e9a4d1f5"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("users") as b:
        b.add_column(sa.Column("exam_type", sa.String(10), nullable=True))
        b.add_column(sa.Column("weak_skill", sa.String(12), nullable=True))
        b.add_column(sa.Column("heard_from", sa.String(20), nullable=True))
        b.add_column(sa.Column("heard_other", sa.String(80), nullable=False, server_default=""))
        b.add_column(sa.Column("onboarded_at", sa.DateTime(timezone=True), nullable=True))
        b.add_column(sa.Column("level_cefr", sa.String(2), nullable=True))
        b.add_column(sa.Column("level_at", sa.DateTime(timezone=True), nullable=True))
    # people who signed up before the questionnaire existed are not asked again
    op.execute("UPDATE users SET onboarded_at = created_at")


def downgrade() -> None:
    with op.batch_alter_table("users") as b:
        for c in ("level_at", "level_cefr", "onboarded_at", "heard_other", "heard_from", "weak_skill", "exam_type"):
            b.drop_column(c)
