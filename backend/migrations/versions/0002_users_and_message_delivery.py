"""Users for login, and delivery tracking on messages.

- users: human agents who log in (admin or agent).
- messages.status / error: whether a reply reached the customer's platform.
- messages.external_id: the platform's message ID, so a webhook delivered
  twice is stored once.
- messages.author_id: which human agent wrote a reply.
- Indexes on the foreign keys the inbox and chat queries filter by.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-05
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("email"),
    )

    # Existing rows get a status that matches who sent them: replies already
    # shown in the console count as sent, customer messages as received.
    op.add_column(
        "messages",
        sa.Column(
            "status", sa.String(length=20), nullable=False, server_default="received"
        ),
    )
    op.execute("UPDATE messages SET status = 'sent' WHERE sender <> 'customer'")
    op.alter_column("messages", "status", server_default=None)

    op.add_column("messages", sa.Column("error", sa.String(length=500), nullable=True))
    op.add_column(
        "messages", sa.Column("external_id", sa.String(length=200), nullable=True)
    )
    op.create_unique_constraint("messages_external_id_key", "messages", ["external_id"])
    op.add_column("messages", sa.Column("author_id", sa.Integer(), nullable=True))
    op.create_foreign_key(
        "messages_author_id_fkey", "messages", "users", ["author_id"], ["id"]
    )

    op.create_index("ix_messages_conversation_id", "messages", ["conversation_id"])
    op.create_index("ix_conversations_customer_id", "conversations", ["customer_id"])


def downgrade() -> None:
    op.drop_index("ix_conversations_customer_id", table_name="conversations")
    op.drop_index("ix_messages_conversation_id", table_name="messages")
    op.drop_constraint("messages_author_id_fkey", "messages", type_="foreignkey")
    op.drop_column("messages", "author_id")
    op.drop_constraint("messages_external_id_key", "messages", type_="unique")
    op.drop_column("messages", "external_id")
    op.drop_column("messages", "error")
    op.drop_column("messages", "status")
    op.drop_table("users")
