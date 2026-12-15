# OmniShop AI Agent Integration Contract

## Entry Point

    integrations.ai_agent.service.ask_agent

The service is synchronous and should be called
from an appropriate backend worker thread rather
than blocking an asynchronous event loop.

## Customer Integration

    from integrations.ai_agent.guardrails import ActorContext
    from integrations.ai_agent.service import ask_agent

    actor = ActorContext(
        role="customer",
        customer_id=authenticated_customer_id,
    )

    result = ask_agent(
        actor=actor,
        message=stored_message_text,
        conversation_id=conversation_id,
        current_message_id=stored_message_id,
    )

The backend must authenticate the customer and
persist the incoming message before calling
the AI Agent.

The service verifies message ownership
and stored message content.

## Admin Integration

    actor = ActorContext(
        role="admin",
        agent_id=authenticated_admin_id,
    )

    result = ask_agent(
        actor=actor,
        message="Give me a sales summary.",
    )

The admin role must be derived from the existing
backend authentication system.

## Human Agent Integration

    actor = ActorContext(
        role="agent",
        agent_id=authenticated_agent_id,
        permissions=frozenset(verified_permissions),
    )

    result = ask_agent(
        actor=actor,
        message="Find available shirts.",
    )

Permissions must come from the existing
backend authorization mechanism.

## Response Structure

    {
        "reply": "Generated response",
        "action": "reply",
        "ai_mode": "review_first",
        "abuse_count": 0,
        "pause_requested": false,
        "requires_review": true
    }

## Response Actions

| Action | Meaning |
|---|---|
| reply | Normal generated response |
| warn_customer | Abuse warning |
| pause_ai | AI pause persisted |
| reject_request | Request rejected by guardrails |
| ai_unavailable | AI disabled or conversation unavailable |
| runtime_error | Runtime failed safely |

## Human Review

When requires_review is true, the backend should
present the response as a draft for human review.

When automatic sending is enabled, the backend
may deliver an authorized response according to
the existing conversation workflow.

The AI service does not send messages directly.

## Abuse Policy

- First detected abusive message: warning.
- Second detected abusive message: warning.
- Third detected abusive message: pause AI.

The pause is persisted in Conversation.ai_paused.
The conversation remains available for human support.

The final abuse threshold and reactivation policy
require agreement with the backend maintainer.

## Sales Definition

Sales calculations include paid and delivered orders.

Product revenue uses the stored order-item
price multiplied by quantity.

Best-selling and least-selling products are ranked
by units sold among products with recorded sales.

Total collected includes applicable delivery fees.

## Integration Responsibilities

The backend maintainer is responsible for:

- Authenticating actors.
- Resolving customer and staff identities.
- Deriving verified permissions.
- Persisting incoming messages.
- Preventing duplicate message processing.
- Handling generated responses and review workflows.
- Applying final state checks before sending replies.
- Managing deployment and environment secrets.

The AI Agent does not introduce a separate
public authentication endpoint.

