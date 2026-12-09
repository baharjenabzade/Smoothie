"""club post replies and like/dislike reactions

Revision ID: a4d8e1f2b6c3
Revises: c6d2e8f4a1b7
Create Date: 2026-12-08 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a4d8e1f2b6c3'
down_revision: Union[str, Sequence[str], None] = 'c6d2e8f4a1b7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('club_posts', schema=None) as batch_op:
        batch_op.add_column(sa.Column('parent_id', sa.Integer(), nullable=True))
        batch_op.create_index(batch_op.f('ix_club_posts_parent_id'), ['parent_id'], unique=False)
        batch_op.create_foreign_key('fk_club_posts_parent_id', 'club_posts', ['parent_id'], ['id'], ondelete='CASCADE')
    op.create_table(
        'post_reactions',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('post_id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('value', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['post_id'], ['club_posts.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('post_id', 'user_id', name='uq_post_reaction'),
    )
    op.create_index(op.f('ix_post_reactions_post_id'), 'post_reactions', ['post_id'], unique=False)
    op.create_index(op.f('ix_post_reactions_user_id'), 'post_reactions', ['user_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_post_reactions_user_id'), table_name='post_reactions')
    op.drop_index(op.f('ix_post_reactions_post_id'), table_name='post_reactions')
    op.drop_table('post_reactions')
    with op.batch_alter_table('club_posts', schema=None) as batch_op:
        batch_op.drop_constraint('fk_club_posts_parent_id', type_='foreignkey')
        batch_op.drop_index(batch_op.f('ix_club_posts_parent_id'))
        batch_op.drop_column('parent_id')
