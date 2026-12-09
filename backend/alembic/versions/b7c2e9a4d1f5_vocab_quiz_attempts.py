"""weekly vocabulary quiz attempts

Revision ID: b7c2e9a4d1f5
Revises: a4d8e1f2b6c3
Create Date: 2026-12-09
"""
import sqlalchemy as sa
from alembic import op

revision = "b7c2e9a4d1f5"
down_revision = "a4d8e1f2b6c3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "vocab_quiz_attempts",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("week", sa.String(length=10), nullable=False),
        sa.Column("answers", sa.JSON(), nullable=False),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("correct", sa.Integer(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="fk_vocab_quiz_attempts_user_id", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "week", name="uq_vocab_quiz_user_week"),
    )
    op.create_index("ix_vocab_quiz_attempts_user_id", "vocab_quiz_attempts", ["user_id"])
    op.create_index("ix_vocab_quiz_attempts_week", "vocab_quiz_attempts", ["week"])


def downgrade() -> None:
    op.drop_index("ix_vocab_quiz_attempts_week", table_name="vocab_quiz_attempts")
    op.drop_index("ix_vocab_quiz_attempts_user_id", table_name="vocab_quiz_attempts")
    op.drop_table("vocab_quiz_attempts")
