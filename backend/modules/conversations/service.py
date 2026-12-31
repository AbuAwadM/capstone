"""The channels a conversation can use. The AI's own replies: integrations/ai_agent/auto_reply.py."""

from integrations.channels import facebook, instagram, whatsapp

# The channels staff can reply on: how to send, and the name shown in errors.
CHANNELS = {
    "whatsapp": (whatsapp, "WhatsApp"),
    "facebook": (facebook, "Messenger"),
    "instagram": (instagram, "Instagram"),
}

TEST_CUSTOMER_ID = "test-customer"  # the Test Customer's platform_user_id
