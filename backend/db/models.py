"""Imports every model, so Base.metadata knows all tables.

SQLAlchemy resolves relationships by class name (e.g. Conversation.customer ->
"Customer") only once every model is imported. The app, Alembic and the seed
script import this module instead of listing the model modules themselves.
"""

import modules.auth.models  # noqa: F401
import modules.conversations.models  # noqa: F401
import modules.customers.models  # noqa: F401
