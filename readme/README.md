# OmniShop: start here

OmniShop is a dashboard for a small online shop. Customers write to the shop on **Facebook Messenger, Instagram and WhatsApp**. Their messages land in one inbox, the **Agent Console**, where an **AI agent** and **human agents** answer them. The AI can also take a cash-on-delivery order. Admins manage products, orders, customers and agents from the same app.

It's a capstone project: a FastAPI backend in [backend/](../backend) and a React frontend in [frontend/](../frontend).

## Read these, in this order

| File | Read it when you want to… |
|---|---|
| **README.md** (this file) | understand what the project is and how it fits together |
| [SETUP.md](SETUP.md) | run it on your own computer (every day, and the first time) |
| [META_SETUP.md](META_SETUP.md) | connect Messenger, Instagram and WhatsApp |
| [DEPLOYMENT.md](DEPLOYMENT.md) | understand CI/CD, Render, Vercel and Neon |
| [AI_AGENT.md](AI_AGENT.md) | work on the AI agent: how it decides, its endpoints, checkout |
| [TODO.md](TODO.md) | pick the next thing to work on |
| [CODE_REVIEW.md](CODE_REVIEW.md) | see what's unused, repeated or badly placed, and how to fix it |
| [DECISIONS.md](DECISIONS.md) | see what was already decided, and the specs for planned features |
| [PRIVACY_POLICY.md](PRIVACY_POLICY.md) | the privacy, terms and data-deletion text Meta asks for |

## The stack

| Part | Built with | Runs on |
|---|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router ([frontend/package.json](../frontend/package.json)) | Vercel |
| Backend | FastAPI, SQLAlchemy 2, Pydantic Settings, Alembic, Python 3.12, uv ([backend/pyproject.toml](../backend/pyproject.toml)) | Render (free plan) |
| Database | PostgreSQL 17 | Docker locally ([docker-compose.yml](../docker-compose.yml)), Neon in production |
| AI | Hermes agent runtime + a model from OpenRouter | inside the backend process, local only for now (see [TODO.md](TODO.md)) |

Production addresses: frontend https://capstone-gray-seven.vercel.app, backend https://omnishop-api.onrender.com (from the old README and [frontend/vercel.json](../frontend/vercel.json); I didn't check whether they're live).

## How it fits together

```
 Customer on Messenger / Instagram / WhatsApp
        │  Meta calls our webhook
        ▼
 POST /api/webhooks/{facebook|instagram|whatsapp}      backend/modules/conversations/webhooks.py
        │  checks the X-Hub-Signature-256 signature, skips repeats,
        │  saves customer + conversation + message, answers 200 straight away
        ▼
 auto_reply (background)                               backend/modules/conversations/service.py
        │  only if the conversation is in Auto-Send, not paused, not closed, not a comment
        ▼
 AI agent                                              backend/integrations/ai_agent/
        │  or a human replies in the Agent Console
        ▼
 Meta Send API                                         backend/integrations/channels/
        ▼
 Customer gets the reply
```

The browser only talks to `/api/...` on its own address. Locally, Vite forwards `/api` to the backend on port 8000 ([vite.config.ts](../frontend/vite.config.ts)). In production, Vercel forwards it to Render ([vercel.json](../frontend/vercel.json)). Login is an httpOnly cookie (`omnishop_session`, [core/security.py](../backend/core/security.py)).

## Where things are

```
capstone/
├── backend/
│   ├── main.py              creates the app, adds the routers under /api, and /health
│   ├── core/                settings from .env (config.py), passwords + login tokens (security.py), body-size limit
│   ├── db/                  engine + session (database.py), models.py lists every table module, seed.py (sample catalog)
│   ├── migrations/          Alembic: one file per database change
│   ├── modules/             one folder per feature: models, schemas, service, router
│   │   ├── auth/            login, logout, /me, accept invite, permission checks (dependencies.py)
│   │   ├── agents/          human agents (invite, edit, deactivate), create_admin.py
│   │   ├── conversations/   inbox, replies, Test Customer, webhooks.py, auto_reply
│   │   ├── customers/       read-only customer list (customers come only from channels)
│   │   ├── orders/          orders, status changes, stock
│   │   ├── products/        products, categories, product images
│   │   ├── dashboard/       empty, not built yet
│   │   └── settings/        empty, not built yet
│   ├── integrations/
│   │   ├── ai_agent/        the AI agent (see AI_AGENT.md)
│   │   └── channels/        sending to Messenger, Instagram, WhatsApp (telegram.py is empty)
│   ├── scripts/simulate_webhook.py   fake, correctly signed Meta events for local testing
│   └── tests/               pytest
├── frontend/src/
│   ├── api/                 one file per backend area; client.ts wraps fetch
│   ├── pages/               one folder per page (AgentConsole, Products, Orders, ...)
│   ├── components/          layout/ (sidebar, tables) and ui/ (buttons, badges, ...)
│   ├── routes/              AppRouter, paths, access.ts (who can open which page)
│   ├── data/                dummy JSON still used by Dashboard, Settings and AI agents
│   └── context/ hooks/ types/ utils/ constants/
├── readme/                  all the documentation
├── docker-compose.yml       local Postgres 17
├── render.yaml              Render setup for the backend
└── .github/workflows/       ci.yml (every PR), deploy.yml (every merge to main)
```

## What works and what doesn't

Checked in the code on 2026-12-25.

**Works**
- Login for human agents, invite links, Admin and Agent roles. Every `/api` route except login needs a login ([tests/modules/test_access.py](../backend/tests/modules/test_access.py) checks every route).
- Agent Console: inbox, replies, customer info, the AI Assistant (admins) and the Test Customer chat.
- Products (with categories and image upload), Orders (status changes move stock), Customers, human agents.
- Messenger and Instagram DMs both ways. Tested with real Meta events through a tunnel on 19 December 2026 (from the old README).
- WhatsApp: receiving works. Human replies call the WhatsApp API ([channels/whatsapp.py](../backend/integrations/channels/whatsapp.py)), but the AI never sends on WhatsApp (`STORE_ONLY` in [conversations/service.py](../backend/modules/conversations/service.py)).
- The AI agent on your own computer: auto-replies, the admin assistant, and checkout to a cash-on-delivery order.
- CI on every pull request, deploy on merge to `main` ([DEPLOYMENT.md](DEPLOYMENT.md)).

**Not built, or still dummy data**
- Dashboard and Settings pages (dummy JSON; Settings' Save does nothing), AI agents on the Agents page.
- AI drafts for human agents (the backend endpoint exists; the frontend doesn't call it).
- The AI can't run on Render: Hermes isn't a project dependency.
- Telegram (shown in the frontend, empty in the backend). Facebook and Instagram comments are coded but postponed.

The full list, in order, is in [TODO.md](TODO.md).

## Rules of the project

Decided and not to be reopened without a reason ([DECISIONS.md](DECISIONS.md)): cash on delivery only, stock updates by itself, customers only come from channels (never typed in), Admin and Agent roles, free services only.
