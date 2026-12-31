"""Imports every module that defines tables, so Base.metadata knows all of them.

Import this before anything needs the full set of tables: the app (main.py),
Alembic (migrations/env.py) and the command-line scripts. A model module that
isn't listed here is invisible to Alembic, so its table would never be created.
"""

import integrations.ai_agent.auto_reply  # noqa: F401  (ai_reply_attempts)
import integrations.ai_agent.checkout  # noqa: F401  (ai_order_drafts)
import integrations.ai_agent.media  # noqa: F401  (ai_message_images)
import integrations.ai_agent.session_reset  # noqa: F401  (ai_conversation_resets)
import modules.agents.models  # noqa: F401
import modules.conversations.models  # noqa: F401
import modules.customers.models  # noqa: F401
import modules.orders.models  # noqa: F401
import modules.products.models  # noqa: F401
