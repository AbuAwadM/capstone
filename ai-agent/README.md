
# OmniShop AI Agent

## Overview

OmniShop AI Agent is an English-language conversational
sales assistant developed as part of the OmniShop
graduation project.

The Agent uses OpenRouter, tool calling, conversation
context, and database services to provide shopping
assistance and retrieve verified business information.

## Features

- Professional conversational sales assistance.
- English-language communication.
- Product catalog search.
- Product price and stock inquiries.
- Customer order status tracking.
- Owner sales analysis.
- Best-selling and least-selling product identification.
- Conversation context and follow-up understanding.
- Business scope control.
- Role-based tool authorization.
- Customer order ownership validation.
- Prompt injection safeguards.
- Unverified business information filtering.

The Agent operates in read-only mode and does not create
orders, modify inventory, or process payments.

## Technology Stack

| Technology | Purpose |
|---|---|
| Python 3.12 | Programming language |
| FastAPI | REST API |
| OpenRouter | LLM provider |
| OpenAI SDK | Model communication |
| SQLAlchemy | Database access |
| Pydantic | Data validation |
| SQLite | Local development database |
| PostgreSQL | Target shared database |
| Psycopg | PostgreSQL driver |
| uv | Dependency management |
| Pytest | Automated testing |

## Architecture

User / Messaging Channel
    -> Main FastAPI Backend
    -> AI Agent API
    -> Agent Service
    -> Authorized Tools
    -> Database Services
    -> Database

The main backend is responsible for authentication,
conversation storage, customer identification, and
authorized request forwarding.

## Project Structure

    ai-agent/
    |-- app/
    |   |-- agent/
    |   |   `-- service.py
    |   |-- api/
    |   |   `-- routes.py
    |   |-- db/
    |   |   |-- database.py
    |   |   |-- models.py
    |   |   |-- schemas.py
    |   |   `-- services.py
    |   |-- tools/
    |   |   `-- tools.py
    |   `-- main.py
    |-- tests/
    |-- data/
    |-- scripts/
    |-- .env.example
    |-- .gitignore
    |-- pyproject.toml
    |-- uv.lock
    |-- requirements.txt
    |-- API_CONTRACT.md
    `-- README.md

## Installation

From the repository root:

    cd ai-agent
    uv sync --locked --python 3.12

Create a local environment configuration:

    Copy-Item .env.example .env

Configure the following environment variables:

    OPENROUTER_API_KEY=your_openrouter_api_key
    OPENROUTER_MODEL=openrouter/free
    AGENT_INTERNAL_API_KEY=your_secure_internal_key

Never commit actual credentials.

## Running the Agent

    uv run --locked python -m uvicorn app.main:app --host 127.0.0.1 --port 8001

Local endpoints:

- API: http://127.0.0.1:8001
- Swagger: http://127.0.0.1:8001/docs
- Health: http://127.0.0.1:8001/health

## API Usage

Endpoint:

    POST /agent/chat

Required header:

    X-Agent-Key: YOUR_INTERNAL_API_KEY

Example request:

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

Example response using development data:

```json
{
  "reply": "Linen throw blanket costs $68.00. Available stock: 14 units."
}
```

See API_CONTRACT.md for the complete integration contract.

## Conversation Memory

The Agent accepts up to ten previous conversation messages.

Conversation history allows the Agent to understand
product references, shopping preferences, budgets,
and order-related follow-up questions.

The main backend is responsible for persistent conversation
storage and verifying conversation ownership.

Historical messages are not trusted as authorization
instructions or authoritative business data.

## Authorized Tools

| Tool | Customer | Owner |
|---|---|---|
| search_catalog | Yes | Yes |
| get_order_status | Yes, own orders only | No |
| get_sales_summary | No | Yes |

## Database Integration

The current standalone implementation uses a local SQLite
development database through SQLAlchemy.

JSON files and the seed script are development fixtures,
not production runtime data sources.

PostgreSQL connectivity is supported through Psycopg.

The final shared database integration requires alignment
with the main backend's product, inventory, order,
and sales data structures.

Do not execute the development seed script against
the shared project or production database.

## Automated Testing

Run the test suite:

    uv run --locked python -m pytest tests -v

Latest verified local result, December 8, 2026:

    87 passed in 1.25 seconds

Test coverage includes:

- Conversational behavior.
- Authorized tool execution.
- Product information retrieval.
- Customer order ownership.
- Sales information restrictions.
- Prompt injection safeguards.
- Conversation history validation.
- Contextual product lookup.
- Budget follow-up handling.
- API authentication.
- Regression testing.

Live OpenRouter tests have also verified selected
shopping, authorization, and conversation-context scenarios.

## Security

- Internal API-key authentication.
- Application-enforced tool permissions.
- Customer identity requirements.
- Order ownership filtering.
- Validated conversation history.
- Environment-based secret configuration.
- Conservative response validation.

The shared internal key authenticates the calling service,
not individual customers.

The backend must provide trusted roles and customer IDs.

Prompt-based safeguards and response filters do not
guarantee complete protection against hallucinations
or prompt injection.

## Implementation Status

Completed and tested:

- Standalone AI Agent API.
- OpenRouter integration.
- Three business tools.
- Conversational sales behavior.
- Conversation context processing.
- Authorization safeguards.
- Automated test suite.
- PostgreSQL driver configuration.

Pending integration:

- Final shared PostgreSQL schema mapping.
- Backend authentication and identity propagation.
- Persistent conversation history integration.
- Frontend and messaging-channel integration.
- Deployment and end-to-end testing.

The standalone Agent is ready for integration handover,
but the complete system is not yet production-ready.
