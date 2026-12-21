# OmniShop AI Agent

## Overview

The OmniShop AI Agent is an embedded e-commerce
assistant built using the Hermes Agent framework
and OpenRouter.

It is designed to operate within the existing
FastAPI backend process and use the shared
PostgreSQL database.

## Technologies

- Python 3.14
- Hermes Agent v1.0.4
- OpenRouter
- FastAPI
- PostgreSQL
- SQLAlchemy
- Pydantic
- pytest
- uv

## Implemented Features

- Product search and availability checking
- Product summaries
- Order status and order summaries
- Customer order history
- Customer entity summaries
- Sales analysis
- Best-selling and least-selling products
- Database-backed customer conversation memory
- Admin follow-up context supplied by the frontend (last 10 prior messages)
- Admin-only business assistant REST endpoint
- Role-based tool authorization
- Customer identity isolation
- Prompt injection detection
- Abusive customer detection
- Persistent AI pause
- Human review support
- English-language system prompts

## Architecture

Existing FastAPI Backend
    -> AI Agent Service
    -> Guardrails and Conversation Memory
    -> Hermes Agent Runtime
    -> OpenRouter LLM
    -> Authorized Business Tools
    -> Data Access Layer
    -> Shared PostgreSQL Database

## Module Responsibilities

| File | Responsibility |
|---|---|
| service.py | Main integration entry point |
| hermes_runtime.py | Hermes and OpenRouter execution |
| hermes_adapter.py | Custom tool registration |
| guardrails.py | Authorization and input validation |
| conversation_safety.py | Message verification and persistent AI pause |
| memory.py | Conversation context |
| prompts.py | System instructions |
| tools.py | Tool definitions and argument validation |
| summaries.py | Entity and business summaries |
| data_access.py | Database queries |

## Business Tools

1. search_products
2. get_product_summary
3. get_order_status
4. get_order_summary
5. get_my_orders
6. get_customer_summary
7. get_customer_order_summary
8. get_sales_summary

Tools are restricted according to the
authenticated actor's role and permissions.

## Runtime Configuration

Required environment variables:

- OPENROUTER_API_KEY
- HERMES_HOME

Optional environment variable:

- OMNISHOP_MODEL

Default model:

    openrouter/free

Use a dedicated Hermes configuration containing:

    tools:
      tool_search:
        enabled: "off"

The dedicated configuration must be established
before importing and initializing Hermes.

## Deployment Notes

The combined runtime was tested on Ubuntu WSL
using Python 3.14.

Hermes Agent v1.0.4 and the existing backend
dependencies were resolved together using uv
and Hermes' dependency overrides.

See DEPLOYMENT.md for environment setup.

Production deployment requires coordination
with the backend maintainer.

## Testing

The implementation includes unit tests,
service tests, PostgreSQL integration tests,
Hermes registry tests, and runtime security tests.

Database integration tests require an isolated
database named omnishop_agent_test.

Never execute destructive integration fixtures
against a production database.

## Security and Integration Limitations

- ActorContext must be created by trusted backend code.
- Customer identities must never be accepted directly
  from untrusted request payloads.
- General-purpose Hermes tools must not be exposed.
- Prompt-based restrictions are not security guarantees.
- Abuse detection uses rule-based matching.
- The current runtime serializes AI requests.
- Currency is not assumed when it is not established.
- Backend authentication and frontend wiring remain
  integration responsibilities.
- Production concurrency and comprehensive security
  testing remain necessary.

Customer product tools expose availability only, not inventory counts or low-stock status.
Customer checkout uses the existing order service and a new ai_order_drafts table
in the same PostgreSQL database, registered automatically at app startup.
No separate database is required. See INTEGRATION_CONTRACT.md for checkout requirements.


### Customer-chat regression fixes

The agent now lists visible categories, uses cash-on-delivery policy, avoids
customer Markdown, accepts clear checkout confirmations, and checks generated
responses for recognizable internal instructions. A reset boundary preserves
old messages and orders while starting fresh AI memory in the same inbox.
See INTEGRATION_CONTRACT.md for the authenticated reset endpoint and the
frontend/channel integration requirements.

Set OMNISHOP_CURRENCY and OMNISHOP_DELIVERY_DAYS only after the shop confirms
its currency and delivery SLA. Leave them unset otherwise. Timing is logged
without message contents; OMNISHOP_MODEL selects a fixed model when configured.
