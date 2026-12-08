
# OmniShop AI Agent - API Integration Contract

## 1. Purpose

This document defines the interface between the main
OmniShop FastAPI backend and the standalone AI Agent.

## 2. Service Configuration

| Setting | Value |
|---|---|
| Framework | FastAPI |
| Entry point | app.main:app |
| Local base URL | http://127.0.0.1:8001 |
| Health endpoint | GET /health |
| Chat endpoint | POST /agent/chat |
| Content type | application/json |
| Authentication | X-Agent-Key |

## 3. Authentication

The chat endpoint requires the following HTTP header:

    X-Agent-Key: YOUR_INTERNAL_API_KEY

The supplied key must match AGENT_INTERNAL_API_KEY
configured in the Agent environment.

The main backend must protect this key and must never
expose it to frontend clients.

The backend must authenticate the end user before
forwarding requests to the Agent.

## 4. Chat Request

Endpoint:

    POST /agent/chat

Request fields:

| Field | Type | Required | Description |
|---|---|---|---|
| message | string | Yes | Current message, maximum 4000 characters |
| role | string | Yes | customer or owner |
| customer_id | string or null | Conditional | Required for customers |
| conversation_history | array | No | Maximum ten previous messages |

Each history message contains:

| Field | Type | Description |
|---|---|---|
| role | string | user or assistant |
| content | string | Non-empty text, maximum 2000 characters |

The conversation_history field defaults to an empty array.

Messages must be supplied in chronological order,
excluding the current message.

## 5. Customer Request Example

```json
{
  "message": "How much is the blanket?",
  "role": "customer",
  "customer_id": "CUST-001"
}
```

## 6. Conversation Context Example

```json
{
  "message": "How much is it?",
  "role": "customer",
  "customer_id": "CUST-001",
  "conversation_history": [
    {
      "role": "user",
      "content": "I am interested in a blanket."
    },
    {
      "role": "assistant",
      "content": "What would you like to know?"
    }
  ]
}
```

## 7. Order Status Request

```json
{
  "message": "Where is my order ORD-1001?",
  "role": "customer",
  "customer_id": "CUST-001"
}
```

The order lookup must validate ownership using the trusted
customer identifier supplied by the backend.

## 8. Owner Request Example

```json
{
  "message": "What is the total revenue?",
  "role": "owner",
  "customer_id": null
}
```

Owner privileges must be determined by backend
authentication and authorization, not by chat content.

## 9. Successful Response

HTTP 200:

```json
{
  "reply": "The requested information is returned here."
}
```

A successful HTTP response does not guarantee that
business data was found.

The reply may contain a clarification, refusal,
or verified-information failure message.

## 10. Error Responses

| HTTP status | Description |
|---|---|
| 401 | Missing or invalid internal API key |
| 403 | Invalid role or missing customer identity |
| 422 | Invalid request or conversation history |
| 502 | AI provider or response processing error |
| 503 | AI provider connection failure |
| 504 | AI provider timeout |

Example:

```json
{
  "detail": "Unauthorized API request"
}
```

Unexpected server or database errors may produce
HTTP 500 responses.

## 11. Health Endpoint

    GET /health

Response:

```json
{
  "status": "ok"
}
```

This endpoint indicates application availability.

It does not guarantee OpenRouter or database readiness.

## 12. Conversation History Integration

The main backend stores conversations and messages
in PostgreSQL.

Existing backend message fields must be mapped as follows:

| Backend | Agent API |
|---|---|
| sender = customer | role = user |
| sender = agent | role = assistant |
| text | content |

The backend must:

1. Authenticate the caller.
2. Verify access to the conversation.
3. Retrieve up to ten previous messages.
4. Supply messages in chronological order.
5. Exclude the current message from the history.
6. Forward trusted role and customer identity.
7. Handle and store the resulting Agent reply.
8. Respect AI pause and review-first settings.

Only user and assistant history roles are accepted.

System, developer, tool, and administrative history
roles are rejected.

## 13. Authorized Tools

| Tool | Authorization |
|---|---|
| search_catalog | Customer and owner |
| get_order_status | Customer, own orders only |
| get_sales_summary | Owner only |

Tool authorization is enforced within the Agent service.

The LLM cannot assign caller roles or customer identities.

All business operations are read-only.

## 14. Shared Database Requirements

The current Agent database services expose three
business-data interfaces:

- find_product(product_name)
- find_order_status(order_id, customer_id)
- get_sales_summary_service()

The product result must provide:

- Product ID
- Product name
- Price
- Available stock

The order result must provide:

- Order identifier
- Product information
- Current status

The sales summary must provide:

- Total revenue
- Currency
- Total units sold
- Best-selling product
- Best-selling quantity
- Least-selling product
- Least-selling quantity

The final implementation must retrieve this information
from authoritative backend business data.

The existing development ORM models are not the final
shared PostgreSQL schema.

Required coordination:

- Product and inventory schema mapping.
- Order and order-item schema mapping.
- Sales aggregation rules.
- Currency configuration.
- Integer-to-string customer identity alignment.
- Order identifier format.
- Read-only database permissions or internal data APIs.

No production tables should be created using the Agent's
development seed script.

## 15. Integration Responsibilities

### AI Agent

- Maintain the Agent API.
- Process conversational context.
- Communicate with OpenRouter.
- Execute authorized business tools.
- Format verified business information.
- Maintain automated tests and documentation.

### Main Backend

- Authenticate users.
- Determine trusted permissions.
- Verify conversation ownership.
- Manage persistent messages.
- Provide authoritative business data.
- Forward requests to the Agent.
- Respect AI review and pause settings.
- Handle integration failures.

### Data Preparation

- Prepare and validate business datasets.
- Coordinate data requirements with the backend.
- Support integration testing.

## 16. Verification Status

Latest confirmed local test result:

December 8, 2026 - 87 automated tests passed.

Selected live scenarios were also tested using OpenRouter.

The Agent's standalone behavior and API are tested.

Shared database mapping, backend integration,
deployment, and end-to-end testing remain pending.
