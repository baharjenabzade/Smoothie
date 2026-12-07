"""writing mistakes in insights, AI coach reports

Revision ID: c6d2e8f4a1b7
Revises: b4e8d1f6a2c9
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'c6d2e8f4a1b7'
down_revision: Union[str, Sequence[str], None] = 'b4e8d1f6a2c9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("grammar_issues") as b:
        b.alter_column("answer_id", existing_type=sa.Integer(), nullable=True)
        b.add_column(sa.Column("writing_answer_id", sa.Integer(), nullable=True))
        b.add_column(sa.Column("source", sa.String(10), nullable=False, server_default="speaking"))
        b.create_foreign_key("fk_grammar_issues_writing_answer", "writing_answers", ["writing_answer_id"], ["id"], ondelete="CASCADE")
        b.create_index("ix_grammar_issues_writing_answer_id", ["writing_answer_id"])
    op.create_table(
        "coach_reports",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("content", sa.JSON(), nullable=False),
        sa.Column("language", sa.String(5), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_coach_reports_user_id", "coach_reports", ["user_id"])
    op.create_index("ix_coach_reports_created_at", "coach_reports", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_coach_reports_created_at", "coach_reports")
    op.drop_index("ix_coach_reports_user_id", "coach_reports")
    op.drop_table("coach_reports")
    with op.batch_alter_table("grammar_issues") as b:
        b.drop_index("ix_grammar_issues_writing_answer_id")
        b.drop_constraint("fk_grammar_issues_writing_answer", type_="foreignkey")
        b.drop_column("source")
        b.drop_column("writing_answer_id")
        b.alter_column("answer_id", existing_type=sa.Integer(), nullable=False)
