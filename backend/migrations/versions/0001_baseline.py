"""Baseline: the tables that existed before migrations.

Before Alembic, the app made its tables with create_all on startup, so a
database may already have some or all of them (Neon has them). Each table is
created only if it's missing, which lets the same migration run on a new
database and on one made by create_all.

Revision ID: 0001
Revises:
Create Date: 2026-12-05
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _missing(table: str) -> bool:
    return not sa.inspect(op.get_bind()).has_table(table)


def upgrade() -> None:
    if _missing("customers"):
        op.create_table(
            "customers",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("name", sa.String(length=100), nullable=False),
            sa.Column("profile_picture_url", sa.String(length=500), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )

    if _missing("customer_identities"):
        op.create_table(
            "customer_identities",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column(
                "customer_id", sa.Integer(), sa.ForeignKey("customers.id"), nullable=False
            ),
            sa.Column("platform", sa.String(length=20), nullable=False),
            sa.Column("platform_user_id", sa.String(length=100), nullable=False),
            sa.Column("username", sa.String(length=100), nullable=True),
            sa.UniqueConstraint("platform", "platform_user_id"),
        )
        op.create_index(
            "ix_customer_identities_customer_id", "customer_identities", ["customer_id"]
        )

    if _missing("conversations"):
        op.create_table(
            "conversations",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column(
                "customer_id", sa.Integer(), sa.ForeignKey("customers.id"), nullable=False
            ),
            sa.Column("title", sa.String(length=200), nullable=False),
            sa.Column("platform", sa.String(length=20), nullable=False),
            sa.Column("status", sa.String(length=20), nullable=False),
            sa.Column("ai_mode", sa.String(length=20), nullable=False),
            sa.Column("ai_paused", sa.Boolean(), nullable=False),
            sa.Column("last_message_at", sa.DateTime(timezone=True), nullable=False),
        )

    if _missing("messages"):
        op.create_table(
            "messages",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column(
                "conversation_id",
                sa.Integer(),
                sa.ForeignKey("conversations.id"),
                nullable=False,
            ),
            sa.Column("sender", sa.String(length=20), nullable=False),
            sa.Column("text", sa.Text(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )


def downgrade() -> None:
    op.drop_table("messages")
    op.drop_table("conversations")
    op.drop_index("ix_customer_identities_customer_id", table_name="customer_identities")
    op.drop_table("customer_identities")
    op.drop_table("customers")
