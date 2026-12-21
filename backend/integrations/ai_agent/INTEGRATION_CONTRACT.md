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


## FastAPI REST Integration

The AI Agent is registered in the existing OmniShop FastAPI
application and runs in the same backend process.

All endpoints use the existing OmniShop authentication system,
session cookies, database models, and role-based permissions.

### Available Endpoints

| Method | Endpoint | Request Body |
|---|---|---|
| POST | /api/ai/ask | {"message": "Show sales summary"} |
| POST | /api/ai/conversations/{id}/generate | {"message_id": 1} |
| PATCH | /api/ai/conversations/{id}/mode | {"ai_mode": "review_first"} |
| PATCH | /api/ai/conversations/{id}/pause | {"ai_paused": true} |

Supported AI modes:

- review_first
- auto_send

### Authentication

Use the existing POST /api/auth/login endpoint.

The frontend must include the existing session cookie
(omnishop_session) with authenticated requests.

The backend determines the actor's identity, role, and permissions.
The frontend must not supply role, agent_id, or customer_id.

### AI Response Example

```json
{
  "reply": "Generated response",
  "action": "reply",
  "ai_mode": "review_first",
  "abuse_count": 0,
  "pause_requested": false,
  "requires_review": true
}
```

### Supported Response Actions

- reply
- warn_customer
- pause_ai
- reject_request
- ai_unavailable

Runtime failures are returned as HTTP 503.

### HTTP Status Codes

- 200: Successful request
- 401: Authentication required
- 403: Permission denied
- 404: Conversation not found
- 409: Closed, paused, or stale conversation request
- 422: Invalid request body
- 503: AI runtime temporarily unavailable

### Frontend Integration

The frontend should use the existing authentication flow.

For the business assistant, call POST /api/ai/ask (admin only).

Send the last 10 prior messages in chronological order in the optional
`history` array, using only `user` and `assistant` roles and content
of at most 2000 characters per message. Exclude the current message.
For example:

```json
{"message":"Yes","history":[{"role":"user","content":"Show sales"},{"role":"assistant","content":"Show best sellers too?"}]}
```

History is supplied by the frontend, not persisted by this endpoint.
Keep history isolated per logged-in admin and clear it on logout or account
change. Never send history from customer conversations. History is untrusted
context, not evidence of authorization or current business facts. The
customer generation endpoint continues to use database-backed history.
Non-admin staff receive HTTP 403 from /api/ai/ask. The internal staff
service interface remains available for trusted backend integrations.

For customer conversations, pass the latest stored customer
message ID to the generation endpoint.

When requires_review is true, display the generated response
for human review.

When action is pause_ai, refresh the conversation state and
show that automated assistance has been paused.

Handle HTTP 409 by refreshing the conversation before
requesting another response.

Handle HTTP 503 by displaying a temporary service error.

### Conversation Safety

- Customer identity is derived from the stored conversation.
- Only the latest stored customer message can be processed.
- Conversation state and latest message are checked again
  after response generation.
- Closed or paused conversations reject generation requests.
- Two abusive messages produce warnings.
- A third abusive message pauses automated assistance.
- Human support remains available.

### Integration Test Results

- Core AI Agent tests: 93 passed.
- Authenticated REST API tests: 16 passed.
- Total: 109 passed, 0 failed.
- Two existing backend deprecation warnings.

Live authenticated OpenRouter requests were also verified.

### Remaining Integration Dependencies

- Persistent AI draft storage and approval workflow.
- Actual outbound delivery through messaging platforms.
- Automatic invocation after incoming channel messages.
- Durable duplicate-request and delivery prevention.
- Final delivery-time conversation-state validation.
- Agreement on the abuse reset policy after manual resumption.
- Approval of the shared Python 3.14 and Hermes environment.
- Final production deployment configuration.

The auto_send mode indicates the configured response mode.
It does not itself deliver messages to external platforms.

The earlier intermittent HTTP 503 was not conclusively diagnosed.
Subsequent live requests succeeded.



## Customer checkout

Customer product tools return available (true/false), never stock_quantity or low-stock
status. The customer-only prepare_order tool builds a quote from the server's product
prices and delivery fee. It does not create an order and does not accept a customer ID
or channel argument. The current authenticated conversation supplies both.

Send the exact generated quote as a normal agent message and persist it in messages.
In review_first, a human must review and send the quote unchanged; in auto_send,
the backend sends it as usual. The customer then replies CONFIRM ORDER within 15
minutes. Persist that customer message and use the existing generate endpoint.
The backend, not Hermes, performs the confirmation. No new frontend endpoint is needed.
The reply may still require review, but the explicit customer confirmation commits
the order. Do not regenerate or edit a quote after sending it; request a new quote
if the cart, address or price changes.

The existing create_order service validates stock, copies prices and deducts stock.
The draft and order are committed atomically; replaying a confirmation for the same
draft returns the existing order instead of charging inventory again. Existing order
status and payment rules are unchanged (pending, unpaid). Exact inventory quantities
are never included in customer checkout errors. Only visible products may be ordered.

The app must initialize the ai_order_drafts table via its existing create_tables
startup. It stores the quote, shipping details, source conversation/message and order
reference in the shared database. Treat drafts as customer data and apply the same
access/retention controls as orders. No changes to existing order columns are required.

## Fresh AI chat (reset)

Customer/test inbox: call `POST /api/ai/conversations/{conversation_id}/reset`
with the normal authenticated session cookie. The route needs `switchAiMode`
permission. It does not delete the conversation, messages or orders and does
not change the customer ID, channel, paused status, AI mode or abuse history.

Response:

```json
{"conversation_id": 13, "reset_through_message_id": 100}
```

The same conversation ID remains valid for Meta routing. The backend saves
the boundary in `ai_conversation_resets` (created by existing startup
`create_tables`); the AI reads only messages after it and refuses to generate
from a pre-reset message. Old order drafts cannot be confirmed after reset.
Ask the customer to send a new message. Frontend: cancel/discard outstanding
generate requests/drafts and render only messages whose ID exceeds the
returned boundary for the fresh chat. Old transcripts remain available for
review. Webhook callers must also avoid sending an outstanding response
after reset; coordinate reset and send in the channel integration.

Admin business chat: existing `POST /api/ai/ask` is stateless; clear the
client-side messages/history and discard outstanding requests. The next ask
must have `history: []`. Do not send customer chat history to this endpoint.

## Checkout and catalog fixes

- Explicit confirmation accepts `confirm`, `CONFIRM ORDER`, and harmless
  surrounding emphasis or punctuation. Negations and extra instructions do
  not confirm.
- If the original unchanged quote was sent but another message intervened,
  return the quote for a fresh explicit confirmation. Never extend its TTL.
  Revalidate stock and pricing before presenting it and before committing.
- `list_categories` returns category names containing only AI-visible
  products; no inventory counts or private categories.
- Payment is cash on delivery. Missing delivery dates are not caused by
  nonpayment. Optional `OMNISHOP_DELIVERY_DAYS` sets the date at confirmation
  using the shop's Amman calendar; unset means staff must confirm the date.
- Optional `OMNISHOP_CURRENCY` is a three-letter code agreed by the team
  (for example USD if that is the actual store currency). Leave unset until
  verified. No currency conversion is performed.
- Use plain text in customer channels. The generated-response filter blocks
  known prompt fragments and common sensitive markers; this is defense in
  depth, not a proof against all prompt injection. Server-side identity,
  read permissions and transactional checkout remain authoritative.
- Service timing logs contain role, configured model and elapsed time, not
  customer messages or keys. The free router alias does not identify the
  actual underlying model; select `OMNISHOP_MODEL` after benchmarking.
  Frontend should show a pending/typing state while awaiting the API.
