"""ai draft replies

The reply the AI wrote for a Review First chat, waiting for a human agent.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-31 18:00:00+00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0003'
down_revision: Union[str, Sequence[str], None] = '0002'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('ai_reply_attempts', sa.Column('reply', sa.Text(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('ai_reply_attempts', 'reply')
