# Code review

A review of the whole repo on branch `full-imp`, 2026-12-25: what's unused, misplaced, repeated, hardcoded or missing, and what a tidy version looks like **for a project this size**. Every finding says where it is, what's wrong, and what to do. Nothing here was changed; the fixes are suggestions.

**Overall:** the code is in good shape for a capstone. It has clear names, real comments, careful security (signed webhooks, httpOnly cookie, permission checks on every route, tested by [test_access.py](../backend/tests/modules/test_access.py)), and 313 passing tests. Most problems are **consistency**: four modules follow the `router → service` pattern and three don't, a few helpers are copied instead of shared, and empty placeholder files make the project look bigger and less finished than it is.

## What I ran

| Check | Result |
|---|---|
| `cd backend && uv run pytest -q` | **313 passed, 45 skipped, 2 warnings** (14 s). The skipped ones are the AI database tests. The warnings are the deprecated class-based `Config` ([core/config.py:7](../backend/core/config.py#L7)) and `declarative_base` ([db/database.py:38](../backend/db/database.py#L38)). |
| `uv run alembic check` | No differences between models and migrations. Database on `0001`. |
| `uv lock --check` | Lock file up to date. |
| `uv sync --dry-run` | "Would uninstall 38 packages" (Hermes and its dependencies, which aren't in `uv.lock`). |
| `cd frontend && npm run lint` | Clean. |
| `npm run build` | Passes (384 kB JS, 116 kB gzipped). |
| `uvx ruff check` (Ruff 0.17.8, default rules; **not** set up in the project) | 114 findings: 68 import order, 18 unused `# noqa`, 9 regex flag names, the rest small. 100 auto-fixable. `ruff check --select F` (real errors: unused imports, undefined names): **none**. |

---

## 1. The state of every backend module

The intended pattern (per [README](README.md) and the agents module): `models.py` (tables) → `schemas.py` (request/response shapes) → `service.py` (database work and rules) → `router.py` (HTTP only).

| Module | models | schemas | service | router | Verdict |
|---|---|---|---|---|---|
| [agents](../backend/modules/agents) | ✅ | ✅ | ✅ rules + queries | ✅ thin | **The model to copy.** Also holds `create_admin.py`. |
| [orders](../backend/modules/orders) | ✅ | ✅ | ✅ | ✅ thin | Follows the pattern. |
| [customers](../backend/modules/customers) | ✅ | ✅ | ✅ | ✅ thin | Follows the pattern. |
| [auth](../backend/modules/auth) | ⚪ empty (`HumanAgent` lives in agents) | ✅ | ✅ | ✅ | Fine; delete the empty `models.py`. |
| [products](../backend/modules/products) | ✅ | ✅ (+1 unused schema) | ⚪ **empty** | ❗ all logic in `router.py` and `categories_router.py` | Move the queries into `service.py`. |
| [conversations](../backend/modules/conversations) | ✅ | ✅ (+1 unused schema) | ⚠️ only `auto_reply` and the channel table | ❗ inbox queries, Test Customer and sending in `router.py`; receiving in `webhooks.py` | Move the logic into `service.py`. |
| [dashboard](../backend/modules/dashboard) | — | ⚪ empty | ⚪ empty | ⚪ empty, not in `main.py` | Placeholder. Delete until built. |
| [settings](../backend/modules/settings) | ⚪ empty | ⚪ empty | ⚪ empty | ⚪ empty, not in `main.py` | Placeholder. Delete until built. |
| [integrations/ai_agent](../backend/integrations/ai_agent) | tables hidden in `checkout.py` and `session_reset.py` | ✅ | ✅ `service.py` + 10 helper files | ✅ | Works, but written in a different style (relative imports, one argument per line), and owns two tables outside a `models.py`. |
| [integrations/channels](../backend/integrations/channels) | — | — | facebook, instagram, whatsapp ✅ | — | `base.py` and `telegram.py` are empty. The Meta signature check sits in `whatsapp.py`. |

## 2. What a consistent structure looks like here

FastAPI's own guide for multi-file apps puts routers in their own files and shared dependencies in one `dependencies` module ([Bigger Applications](https://fastapi.tiangolo.com/tutorial/bigger-applications/)). The project already does more than that. What's missing is **applying one rule everywhere**:

```
backend/
├── core/            config.py, security.py, http_safety.py
│                    schemas.py   ← NEW: ORMModel, UTCDateTime, Platform (shared by every module)
│                    meta.py      ← NEW: Graph API URL/version + signature check (used by all channels)
├── db/              database.py  ← add DbSession and utc_now here, once
├── modules/<feature>/
│   ├── models.py    tables only
│   ├── schemas.py   request/response shapes only
│   ├── service.py   every query and business rule; takes a Session, returns models or raises HTTPException
│   └── router.py    HTTP only: parse, check permission, call the service, return
└── integrations/    ai_agent/ (+ models.py for its two tables), channels/
```

Three rules: **a router never queries the database itself, a service never imports a router, and shared things live in `core/` or `db/`, not in one feature module.**

**Why this and not more:** for one developer, ~6 features and a free Render instance, adding repositories, unit-of-work classes, dependency-injection containers or a separate "domain" layer would add files without removing a single bug. Feature folders with a thin router and a service are what FastAPI's docs show, and they're what agents/orders/customers already do.

---

## 3. Findings

Ordered roughly by how much they matter. **Bug/risk** first, then structure.

### Bugs and risks

| # | Where | Problem | What to do |
|---|---|---|---|
| R1 | [conversations/webhooks.py:180](../backend/modules/conversations/webhooks.py#L180) | WhatsApp messages with no `from` are skipped silently. Meta's payload reference says that when a user has adopted a username, `wa_id` and `from` "may be omitted" and to use the BSUID (`user_id`) instead ([messages webhook](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages)). Those customers would never appear. | Fall back to `message.get("user_id")` / `from_user_id` as the platform user ID; log when neither is there. Add a test with such a payload. |
| R2 | [conversations/router.py:113-125](../backend/modules/conversations/router.py#L113-L125) vs [conversations/service.py:24](../backend/modules/conversations/service.py#L24) | WhatsApp is described as "receive-only" in the docs and in `STORE_ONLY`, but a **human** reply from the console does call the WhatsApp API ([test_whatsapp.py:53-55](../backend/tests/modules/test_whatsapp.py#L53-L55) expects it). With empty `WHATSAPP_*` values it fails with 502. | Decide (open question in [TODO.md](TODO.md)): either honour `STORE_ONLY` in `send_message` too, or drop "receive-only" and set up the WhatsApp values. |
| R3 | [conversations/router.py:119](../backend/modules/conversations/router.py#L119), [conversations/service.py:65](../backend/modules/conversations/service.py#L65) | `next(...)` with no default: if the customer has no identity on the conversation's platform, Python raises `StopIteration`, which becomes a 500 in the route. | One shared helper (see S3) that returns `None` and answers 409 "this customer can't be reached on <channel>". |
| R4 | [integrations/ai_agent/shop_policy.py:13,26](../backend/integrations/ai_agent/shop_policy.py#L13) + [.env.example](../backend/.env.example) | `OMNISHOP_CURRENCY` and `OMNISHOP_DELIVERY_DAYS` are read with `os.getenv`, so `.env` never reaches them, and putting them in `.env` stops the app from starting (pydantic-settings refuses unknown dotenv keys: [docs](https://pydantic.dev/docs/validation/latest/concepts/pydantic_settings/)). `.env.example` suggests doing exactly that. Result: AI orders never get an expected delivery date. | Short term: add both as optional fields in `Settings`, read them from `settings`. Long term: the `store_settings` table ([TODO.md](TODO.md)). |
| R5 | [backend/pyproject.toml](../backend/pyproject.toml) | Hermes isn't a dependency, so `uv sync` removes it locally and Render can't install it: the AI can't run in production. | Decide the AI runtime (the top item in [TODO.md](TODO.md)). |
| R6 | [conversations/router.py:44,64](../backend/modules/conversations/router.py#L44) | The Test Customer routes are open to every logged-in agent in production and add a "Test Customer" to the customer list. | Admin only, or only when `DEBUG`. |

### S. Repeated code that should be shared

| # | Where | Problem | What to do |
|---|---|---|---|
| S1 | `DbSession = Annotated[Session, Depends(get_db)]` in **10 files** (every router + webhooks.py + ai_agent/router.py) | Same line copied. | Define it once in [db/database.py](../backend/db/database.py) and import it. FastAPI's docs do exactly this (`SessionDep`, [SQL databases](https://fastapi.tiangolo.com/tutorial/sql-databases/)). |
| S2 | `def utc_now()` in **5 models files** (agents, customers, products, orders, conversations) | Same function five times; conversations' copy is also imported by the router and webhooks. | One `utc_now` in `db/database.py`. |
| S3 | "Find the customer's ID on this platform and send" in [conversations/router.py:113-125](../backend/modules/conversations/router.py#L113-L125) and [conversations/service.py:62-70](../backend/modules/conversations/service.py#L62-L70) | The human reply and the AI reply each do it their own way (and handle WhatsApp differently, R2). | One `send_to_customer(db, conversation, text)` in `conversations/service.py`, used by both. |
| S4 | `ORMModel` and `UTCDateTime` defined in both [products/schemas.py:21-29](../backend/modules/products/schemas.py#L21-L29) and [conversations/schemas.py:18-26](../backend/modules/conversations/schemas.py#L18-L26) | Two copies; agents, orders and customers import them from **products**, which has nothing to do with them. | Move to `core/schemas.py`. |
| S5 | `get_X_or_404` written 6 times (agents, customers, orders, products, categories, ai_agent), plus inline copies: products/router.py lines 61, 85 and 117 do the same check three times; "Conversation not found" is raised 4 times in conversations/router.py | Repetition, and products doesn't even use its own helper. | One small `get_or_404(db, Model, id, "Product")` in `db/database.py`; keep the special ones (orders, customers) that load extra data. |
| S6 | "Latest message of a conversation" query in [conversations/service.py](../backend/modules/conversations/service.py), [ai_agent/router.py](../backend/integrations/ai_agent/router.py) (twice) and [ai_agent/checkout.py](../backend/integrations/ai_agent/checkout.py) | Four copies of the same `select ... order_by(Message.id.desc()).limit(1)`. | One `latest_message(db, conversation_id)` in conversations/service.py. |
| S7 | Unique-constraint → 409: `_commit_or_409` in [agents/service.py](../backend/modules/agents/service.py), the same try/except twice in [products/router.py](../backend/modules/products/router.py) | Same pattern. | Share `commit_or_409(db, detail)` once products has a service. |
| S8 | "Fields can't be set to null" validator in `ProductUpdate`, `OrderUpdate`, `HumanAgentUpdate` | Three near-copies. | Optional: one helper function. Low priority. |
| S9 | Graph API URL `https://graph.facebook.com/v23.0` in [channels/facebook.py:6](../backend/integrations/channels/facebook.py#L6) and [channels/whatsapp.py:19](../backend/integrations/channels/whatsapp.py#L19) | Upgrading the version means editing two files. v23.0 works until 8 October 2027 ([versions](https://developers.facebook.com/docs/graph-api/changelog/versions)). | One constant in `core/meta.py` (or a setting). |
| S10 | Frontend: `getJson` copied in [api/products.ts](../frontend/src/api/products.ts) and [api/conversations.ts](../frontend/src/api/conversations.ts); `sendJson` in conversations.ts and categories.ts; `throwIfFailed` lives in **api/products.ts** and is imported by orders, customers, agents, categories and auth; `"Content-Type": "application/json"` written 7 times | Copies with **different error handling**: `getJson` ignores the backend's `detail` message, and conversations' `sendJson` calls `response.json()` before checking `ok` (line 79), which throws on an empty or non-JSON error. | Put `getJson`, `sendJson` and `throwIfFailed` in [api/client.ts](../frontend/src/api/client.ts) next to `apiFetch`, and use them in every api file. |
| S11 | Frontend: `getStockStatus` with its own `LOW_STOCK_THRESHOLD = 25` in [pages/Products/utils.ts:5](../frontend/src/pages/Products/utils.ts#L5) | The backend already sends `status` worked out from the same threshold. Two places to change. | Use `product.status` from the API and delete the frontend copy. |

### M. Code in the wrong place

| # | Where | Problem | What to do |
|---|---|---|---|
| M1 | [conversations/service.py:8](../backend/modules/conversations/service.py#L8) | A service imports a **route function** (`generate_customer_response` from ai_agent/router.py) and calls it with `agent=None`. | Move the body of `generate_customer_response` into `ai_agent/service.py`; the route and `auto_reply` both call that. |
| M2 | [ai_agent/data_access.py:11](../backend/integrations/ai_agent/data_access.py#L11) | Imports `LOW_STOCK_THRESHOLD` from **products/router.py**. | Move the constant to products/service.py (later: the settings table). |
| M3 | [channels/whatsapp.py:10](../backend/integrations/channels/whatsapp.py#L10) | `signature_is_valid` is used for **every** Meta webhook, but lives in the WhatsApp file. | Move to `core/meta.py` (or `channels/meta.py`). |
| M4 | [ai_agent/checkout.py](../backend/integrations/ai_agent/checkout.py) (`OrderDraft`), [ai_agent/session_reset.py](../backend/integrations/ai_agent/session_reset.py) (`ConversationReset`) | Tables defined inside logic files; [db/models.py](../backend/db/models.py) has to import `checkout` to see them. | `ai_agent/models.py` with both tables. |
| M5 | products and conversations routers (see section 1) | Database work in the router. | Move to `service.py` when you next touch them. |
| M6 | `Platform` in [conversations/schemas.py](../backend/modules/conversations/schemas.py), imported by customers and orders; in the frontend, `Platform` in [api/conversations.ts](../frontend/src/api/conversations.ts) imported by `types/*.ts` | Shared types owned by one feature. | `core/schemas.py`; frontend `types/`. |
| M7 | Frontend types split between `api/*.ts` (backend shapes) and `types/*.ts` (page shapes); orders and customers convert snake_case to camelCase, products and conversations don't | Two conventions side by side. | Pick one: either convert in every api file, or use the backend's shapes everywhere. Converting is the existing majority. |

### U. Unused or empty

| # | Where | What to do |
|---|---|---|
| U1 | Empty files: `modules/dashboard/{router,schemas,service}.py`, `modules/settings/{models,router,schemas,service}.py`, `modules/auth/models.py`, `modules/products/service.py`, `core/exceptions.py`, `db/base.py`, `integrations/channels/{base,telegram}.py` | Delete; create them when the feature is built. (Keep `products/service.py` if you do M5.) |
| U2 | Empty test files: `tests/modules/test_conversations.py`, `test_dashboard.py`, `test_orders.py`, `test_products.py`, `test_settings.py` | The old status file only mentioned dashboard and settings. Conversations, orders and products **are** tested, just in other files (test_whatsapp, test_auto_reply, test_access…). Delete the empty ones, or move the relevant tests into them. |
| U3 | [products/schemas.py:131](../backend/modules/products/schemas.py#L131) `ProductStats`, [conversations/schemas.py:62](../backend/modules/conversations/schemas.py#L62) `ConversationCreate` | Never used. Delete. |
| U4 | [products/models.py:76](../backend/modules/products/models.py#L76) | Commented-out `orders = relationship(...)`. Delete. |
| U5 | `"refunded"` in `PaymentStatus` ([orders/schemas.py:13](../backend/modules/orders/schemas.py#L13), [types/order.ts:10](../frontend/src/types/order.ts#L10)) | Nothing ever sets it (cash on delivery). Delete or keep with a comment saying why. |
| U6 | `telegram` in `Platform` (backend and [constants/platforms.ts:9](../frontend/src/constants/platforms.ts#L9)) | No Telegram backend. Hide it until it exists. |
| U7 | [api/products.ts:69](../frontend/src/api/products.ts#L69) `fetchProduct` | Calls `GET /api/products/{id}`, which doesn't exist; nothing calls it. Delete. |
| U8 | `frontend/src/data/dummyAiDrafts.json`, `dummyInsightsData.json`; `src/assets/hero.png`, `react.svg`, `vite.svg`; `public/icons.svg` | Not imported anywhere (only the unused insights JSON mentions react.svg). Delete. |
| U9 | [pages/NotFound/](../frontend/src/pages/NotFound) | Never routed: unknown URLs go to the login page ([AppRouter.tsx:35](../frontend/src/routes/AppRouter.tsx#L35)). Route it for logged-in users, or delete it. |
| U10 | [backend/pyproject.toml](../backend/pyproject.toml) | `readme = "README.md"` (no such file), `[project.scripts] backend = "backend:main"` (no such function), placeholder description, and a `[build-system]` that's unused with `package = false`. Remove those lines. |
| U11 | [ci.yml](../.github/workflows/ci.yml) "Run tests" step | Special-cases exit code 5 because "test files are still empty". Not true any more; can be a plain `uv run pytest`. |

### H. Hardcoded values

| # | Where | Value | What to do |
|---|---|---|---|
| H1 | [pages/Dashboard/DashboardPage.tsx:5](../frontend/src/pages/Dashboard/DashboardPage.tsx#L5) | `ADMINNAME = "Mohammad"` | Use the logged-in agent's name from `AuthContext`. |
| H2 | [products/router.py:17](../backend/modules/products/router.py#L17), [Products/utils.ts:5](../frontend/src/pages/Products/utils.ts#L5) | low-stock threshold `25` (twice) | Store settings table. |
| H3 | [orders/service.py:19](../backend/modules/orders/service.py#L19) | `DEFAULT_DELIVERY_FEE = 3` (also checked in checkout) | Store settings (city fees, free-delivery threshold). |
| H4 | [auth/dependencies.py:42](../backend/modules/auth/dependencies.py#L42) | `AGENT_ROLE_PERMISSIONS` | Store settings. |
| H5 | [utils/format.ts:5](../frontend/src/utils/format.ts#L5) | `currency: "USD"`, while the AI uses `OMNISHOP_CURRENCY` | Store settings; save the currency on each order. |
| H6 | [shop_policy.py:32](../backend/integrations/ai_agent/shop_policy.py#L32) | time zone `Asia/Amman` | Store settings (or a constant with a comment). |
| H7 | facebook.py, whatsapp.py | Graph API `v23.0` | See S9. |
| H8 | [frontend/vercel.json](../frontend/vercel.json) | `https://omnishop-api.onrender.com` | Fine (Vercel rewrites need a literal URL), but check it on the first deploy. |

### T. Missing tooling and tests

| # | Where | Problem | What to do |
|---|---|---|---|
| T1 | backend | No linter or formatter is configured; the code style differs between `ai_agent/` and the rest. Ruff's defaults find 114 mostly cosmetic issues. | Add `ruff` to the dev group, a `[tool.ruff]` section with `select = ["E", "F", "I", "UP", "B"]`, run `ruff check --fix` and `ruff format` once, and add `uv run ruff check` to CI. |
| T2 | AI tests | 45 tests are skipped everywhere, CI included. | In CI, create `omnishop_agent_test` on the Postgres service, `alembic upgrade head` it, and run those tests with that `DATABASE_URL`. |
| T3 | frontend | No tests at all. | For a capstone, a handful of Vitest tests on the pure helpers (`routes/access.ts`, `pages/*/utils.ts`, `utils/format.ts`) gives the most for the least work. |
| T4 | [core/config.py:7](../backend/core/config.py#L7), [db/database.py:38](../backend/db/database.py#L38) | The 2 deprecation warnings. | `model_config = SettingsConfigDict(env_file=".env", case_sensitive=True)` ([FastAPI settings](https://fastapi.tiangolo.com/advanced/settings/)); `from sqlalchemy.orm import declarative_base`. Moving to `class Base(DeclarativeBase)` with `Mapped[]` ([SQLAlchemy](https://docs.sqlalchemy.org/en/20/orm/declarative_styles.html)) is nicer but optional. |
| T5 | frontend | Node isn't pinned for local work: CI uses 24, this machine runs 26.15.1. | Add `"engines": {"node": ">=24 <25"}` to package.json or an `.nvmrc`. |
| T6 | dashboard, settings | No endpoint or test exists for either page. | Build with the store settings work ([TODO.md](TODO.md)). |

### W. Files in the working tree that shouldn't be there

None of these are tracked by git (checked with `git status --ignored`); they're local leftovers you can delete:

| Path | What it is |
|---|---|
| `backend/modules/suppliers/` | only a `__pycache__` folder from a removed module |
| `frontend/src/pages/Suppliers/`, `frontend/src/lib/`, `backend/tests/integrations/` | empty folders |
| `backend/database.db` | an old SQLite file from before Postgres (Nov 17); no code uses it |
| `frontend/vite.log`, `.claude/` (empty), `.DS_Store` files | leftovers |

Keep `backend/vendor/hermes-agent/` (434 MB): it's the local AI runtime until R5 is decided. Keep `backend/.env` and `frontend/.env.local`: your local settings (not read for this review).

### D. Where the old docs and the code disagreed

Fixed in the new docs, listed so you know what changed:
- "WhatsApp is receive-only": only true for AI replies (R2).
- The old README told you to run `uv sync`; RUN_PROJECT said not to. `uv sync` does remove Hermes (verified with `--dry-run`).
- AI docs said Python 3.14 and 8 tools; the code runs 3.12 with 10 tools ([AI_AGENT.md](AI_AGENT.md)).
- The Meta guide said `processed_webhooks` and `comment_threads` "are created automatically on startup"; tables come only from Alembic now.
- The Meta guide told you to work on the `fs-imp` branch; the current branch is `full-imp`, and `fs-imp` was merged (PR #25).
- The status file said only the dashboard and settings test files were empty; three more are (U2).

---

## 4. Suggested order

1. **R1, R3, R2**: small, and they affect real customers.
2. **S1, S2, S4, M3, S9**: an hour of mechanical moves that make every later change smaller.
3. **T1** (Ruff), so the style stays consistent from here on.
4. **M5 + S5 + S6 + S3 + M1**: move products and conversations logic into services, together with the shared helpers.
5. **S10, S11, U7–U9** on the frontend.
6. **U1–U6, U10, U11**: delete the dead code and placeholders.
7. **R4/H2–H6** come with the store settings table; **R5** with the AI runtime decision.
