# OmniShop project status

Everything that's broken, missing or temporary, grouped by area, checked against the code on branch `full-imp`. First written 2026-12-22; fully re-checked 2026-12-23.

**Priority:** P0 = blocker (before real data or a real deploy), P1 = important, P2 = nice to have.
**Size:** S = under a day, M = a few days, L = a week or more.
**When:** Now = done in this round. Later = agreed on 2026-12-23 to wait: the project has to stay stable for studying, and nothing marked Later stops it from running locally.

Already decided, so not listed as open: cash on delivery only, automatic stock, the AI sees out-of-stock products, customers only from channels (even locally), Admin/Agent roles with configurable Agent permissions, the admin chooses the AI provider, free services only, never commit without asking. Posts (publishing and promotions) are dropped for now.

**Last check (2026-12-23):** backend `uv run pytest -q` 313 passed and 45 skipped (all 45 are AI agent tests that need an `omnishop_agent_test` database, see 8.3). `alembic check`: no differences. Local database on migration `0001`. Frontend `npm run lint` clean, `npm run build` passes.

---

## Done

| # | What | When |
|---|---|---|
| D1 | **Alembic migrations.** `backend/alembic.ini`, `backend/migrations/` (migration `0001`: all 14 tables), `backend/db/models.py` (every table module). The app, `db/seed.py` and `create_admin.py` no longer create tables. Render runs `alembic upgrade head` at the end of its build (`render.yaml`; its pre-deploy step is paid-only). CI runs `alembic upgrade head` and `alembic check`. `backend/tests/test_migrations.py` compares models with migrations and runs a full downgrade/upgrade. The test database is built by the migrations. | 2026-12-22, committed in `6b2373f` |
| D2 | **Fresh databases.** Neon (10 old tables of test data) and the local database were emptied and rebuilt by Alembic. Neon has one admin made with `create_admin`. | 2026-12-22 (local reset again 2026-12-23) |
| D3 | **Seed is the sample catalog only.** `backend/db/seed.py` adds 4 categories and 14 products (in stock, low, out of stock, hidden from the AI), on a local database only. No customers, conversations, messages, orders or logins. | 2026-12-23, uncommitted |
| D4 | **No demo logins or public password.** `create_admin` makes every first admin. It has a new `--password-stdin` option for scripts, tested in `backend/tests/modules/test_create_admin.py`. | 2026-12-23, uncommitted |
| D5 | **CI makes its own data.** The smoke test in `.github/workflows/ci.yml` creates an admin (random password, masked), seeds the catalog (14 products), sends a signed simulated Messenger DM (`scripts/simulate_webhook.py`) and expects 1 conversation and 1 customer. | 2026-12-23, uncommitted |
| D6 | **Neon password reset** after it was exposed in a terminal error on 2026-12-22. Render's `DATABASE_URL` still has the old one; update it when deploying (see 7.6). | 2026-12-23 |

---

## 1. Database

| # | What's wrong or missing | Decision | When | Pri | Size |
|---|---|---|---|---|---|
| 1.1 | Product images are stored in Postgres (`product_images`, `backend/modules/products/models.py:87`), up to 2 MB each, against Neon's 0.5 GB free limit. | Keep them in the database; Cloudinary and a GitHub image repo were rejected. Watch the size. | — | — | — |
| 1.2 | `CommentThread` (`backend/modules/conversations/models.py`, around line 65) is a separate table only because `create_all` couldn't add columns. | Keep it; with Alembic it could become columns, but there's no need. | — | — | — |

## 2. Frontend pages still on dummy data

| # | What's wrong or missing | Decision | When | Pri | Size |
|---|---|---|---|---|---|
| 2.1 | `frontend/src/data/dummyAiDrafts.json` and `dummyInsightsData.json` aren't imported anywhere. | Delete them. | Later | P1 | S |
| 2.2 | Dashboard reads `frontend/src/data/dummyDashboardStats.json` (`frontend/src/pages/Dashboard/DashboardPage.tsx:24`) and has `ADMINNAME = "Mohammad"` hardcoded (line 5). `backend/modules/dashboard/*.py` are empty, and there's no dashboard router in `backend/main.py`. | Take the name from the logged-in agent (`AuthContext`); show an empty state until a dashboard endpoint exists. | Later | P1 | S (empty state) / M (endpoint) |
| 2.3 | Settings reads `frontend/src/data/dummySettings.json` (`frontend/src/pages/Settings/SettingsPage.tsx:17`); Save is a TODO (line 62); `backend/modules/settings/*.py` are empty. | Empty or "not saved yet" state until `/api/settings` exists (3.1). | Later | P1 | S |
| 2.4 | AI agents on the Agents page come from `frontend/src/data/dummyAgents.json` (`frontend/src/pages/Agents/AgentsPage.tsx:32`); new ones live only in React state. No backend for AI agents. Human agents are real. | Empty state until AI agents have a backend. | Later | P1 | S |

## 3. Store settings and the AI's knowledge

| # | What's wrong or missing | Decision | When | Pri | Size |
|---|---|---|---|---|---|
| 3.1 | Three sources for store info: the AI reads `OMNISHOP_CURRENCY` and `OMNISHOP_DELIVERY_DAYS` from the environment (`backend/integrations/ai_agent/shop_policy.py:13,26`), Settings shows dummy values, and the frontend formats every price as USD (`frontend/src/utils/format.ts:5`). | A one-row `store_settings` table (store name, currency, delivery days, city fees, free-delivery threshold, AI provider, Agent permissions), added by an Alembic migration, with defaults on first start. Settings, the AI and price formatting read it. `GET`/`PUT /api/settings`, admin only. | Later | P1 | M |
| 3.2 | Agent role permissions are hardcoded (`AGENT_ROLE_PERMISSIONS`, `backend/modules/auth/dependencies.py:42`). | Part of 3.1. | Later | P1 | S |
| 3.3 | The Settings page asks for API keys and channel secrets (`SecretField` in `frontend/src/pages/Settings/Components/AISection.tsx:39`, `ChannelsSection.tsx:72`) that nothing stores. | Keys stay in env variables; show a read-only "connected / not connected" status instead. | Later | P1 | S |
| 3.4 | Only OpenRouter is wired up (`backend/core/config.py`, `backend/integrations/ai_agent/hermes_runtime.py:37`), though the admin should choose the provider. | Store the choice in `store_settings`. Depends on 4.3. | Later | P2 | S–M |
| 3.5 | No FAQ or knowledge table. | Postponed; settings table first. | Later | P2 | M |
| 3.6 | `OMNISHOP_CURRENCY` and `OMNISHOP_DELIVERY_DAYS` can't be set in `backend/.env`: they aren't fields in `Settings` (`backend/core/config.py`), so pydantic refuses to start ("Extra inputs are not permitted", tested 2026-12-23), and `shop_policy.py` reads them with `os.getenv`, which never sees `.env`. `.env.example` suggests uncommenting them. | Goes away with 3.1. Until then, set them on the command line (documented in `RUN_PROJECT.md`). | Later | P1 | S |

## 4. AI agent

| # | What's wrong or missing | Decision | When | Pri | Size |
|---|---|---|---|---|---|
| 4.1 | AI drafts: TODO at `frontend/src/pages/AgentConsole/AgentConsolePage.tsx:166`. The backend already has `POST /api/ai/conversations/{id}/generate`, `/mode`, `/pause` and `/reset` (`backend/integrations/ai_agent/router.py`); the frontend only calls `/api/ai/ask` (`frontend/src/api/ai.ts`). | Wire the frontend to the existing endpoints. | Later | P1 | M |
| 4.2 | The AI can't send product pictures: `GET /api/products/{id}/image` (`backend/modules/products/router.py:155`) needs a login, so Meta can't fetch it. | A public image route for existing products; Messenger/Instagram get text plus image; WhatsApp no images. | Later | P1 | M |
| 4.3 | **The AI can't run on Render.** Hermes (`run_agent`) is installed by hand from the git-ignored `backend/vendor/hermes-agent` (434 MB) and isn't in `backend/pyproject.toml`; it also needs `HERMES_HOME` with a `config.yaml`. It accepts Python ≥3.11, so 3.12 is fine; the risk is size against Render's 512 MB of RAM. | **Undecided.** A: keep Hermes as a git dependency. B (recommended): our own small tool-calling loop against an OpenAI-compatible API, so the admin can choose the provider. C: OpenRouter only. | Later (decide before deploying) | P0 | M–L |
| 4.4 | `uv sync` uninstalls Hermes and `openai` (38 packages) because they aren't in `uv.lock` (checked with `uv sync --dry-run`). Following setup steps that run `uv sync` breaks the AI locally until it's reinstalled (`backend/integrations/ai_agent/DEPLOYMENT.md`). `uv run` doesn't remove them. | Goes away with 4.3. | Later | P1 | S |

## 5. Channels

| # | What's wrong or missing | Decision | When | Pri | Size |
|---|---|---|---|---|---|
| 5.1 | Telegram isn't built: `backend/integrations/channels/telegram.py` and `base.py` are empty, Telegram isn't in `CHANNELS` (`backend/modules/conversations/service.py:16`), and there's no Telegram setting. The frontend still lists it (`frontend/src/constants/platforms.ts:9`). | Build it (free bot API) or hide it. | Later | P2 | M |
| 5.2 | WhatsApp is receive-only (`STORE_ONLY`, `backend/modules/conversations/service.py:22`). Comments and publishing are postponed. | As decided; no change. | — | — | — |

## 6. Products

| # | What's wrong or missing | Decision | When | Pri | Size |
|---|---|---|---|---|---|
| 6.1 | No bulk import. | CSV import on the Products page (`manageProducts`): `sku, name, description, category, price, stock_quantity, visible_to_ai`; all or nothing; existing SKU updates; preview "X new, Y updated, Z errors". | Later | P2 | M |
| 6.2 | `fetchProduct` (`frontend/src/api/products.ts:69`) calls `GET /api/products/{id}`, which doesn't exist. Nothing calls it. | Delete it, or add the route when needed. | Later | P2 | S |
| 6.3 | `backend/modules/products/service.py` is empty: the products router queries the database itself, while other modules (orders, customers, conversations) keep that logic in `service.py`. | Move it to `service.py` when products next change. | Later | P2 | S |

## 7. Deployment and security

| # | What's wrong or missing | Decision | When | Pri | Size |
|---|---|---|---|---|---|
| 7.1 | `render.yaml` lists only `DATABASE_URL`, `ALLOWED_ORIGINS` and `SECRET_KEY`. Missing: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `META_APP_SECRET`, `META_VERIFY_TOKEN`, `FACEBOOK_PAGE_ACCESS_TOKEN`, `OPENROUTER_API_KEY`, `HERMES_HOME`, `OMNISHOP_MODEL`. | Add them as `sync: false` (the AI ones depend on 4.3). | Later (at deploy) | P0 | S |
| 7.2 | `frontend/vercel.json:7` sends `/api` to `https://omnishop-api.onrender.com`, right only if that Render name was free. | Check on the first deploy. | Later (at deploy) | P1 | S |
| 7.3 | Test Customer routes (`backend/modules/conversations/router.py:44,64`) are open to every logged-in agent and add a "Test Customer" to the customer list. | Leave for now; it's the main local testing tool. | Later | P2 | S |
| 7.4 | Login throttling is in memory (`backend/modules/auth/login_limit.py`), cleared on every restart. | Fine for one free instance. | — | — | — |
| 7.5 | Old demo accounts (`admin@omnishop.example` and others, password in git history) may exist in a database seeded before 2026-12-23. | Neon and the local database were already reset. Reset any other old copy. | — | — | — |
| 7.6 | Render's `DATABASE_URL` still has the old Neon password (reset on 2026-12-23). | Update it in Render → omnishop-api → Environment when deploying. | Later (at deploy) | P0 | S |

**Security checks that passed:** Meta webhooks check `X-Hub-Signature-256` and reject everything when the secret is empty (`backend/integrations/channels/whatsapp.py:10`); verify tokens use constant-time comparison; the login cookie is httpOnly and SameSite=Lax; every `/api` router needs a login and `/human-agents` is admin only; `PATCH /api/conversations/{id}` checks `switchAiMode`; `/docs` is off unless `DEBUG`; uploads are limited to 2 MB and checked by their first bytes; no `dangerouslySetInnerHTML` or `localStorage`; secrets and `vendor/` are gitignored.

## 8. Tests

| # | What's wrong or missing | Decision | When | Pri | Size |
|---|---|---|---|---|---|
| 8.1 | `backend/tests/modules/test_dashboard.py` and `test_settings.py` are empty. | Fill in with those endpoints. | Later | P1 | S |
| 8.2 | No frontend tests. | Not discussed. | Later | P2 | M |
| 8.3 | 45 AI agent tests (`backend/integrations/ai_agent/tests/test_api.py`, `test_database_integration.py`) are skipped unless `DATABASE_URL` points to a database named `omnishop_agent_test`, so CI never runs them. | Build that database with `alembic upgrade head` in CI, or fold them into the main test setup. | Later | P2 | S |
| 8.4 | Deprecation warnings: `declarative_base` (`backend/db/database.py:38`) and the class-based `Config` (`backend/core/config.py:7`). | One-line fixes. | Later | P2 | S |

---

## Do later (in this order)

1. **Decide how the AI runs on Render** (4.3, which also fixes 4.4 and 3.4).
2. **Deploy prep:** env vars in `render.yaml` (7.1), Render's `DATABASE_URL` (7.6), the Vercel URL (7.2).
3. **Frontend empty states instead of dummy data** (2.1–2.4).
4. **`store_settings` table and `/api/settings`** (3.1–3.3, 8.1 for settings), via an Alembic migration.
5. **AI drafts in the Agent Console** (4.1).
6. **Public product images and the AI sending pictures** (4.2).
7. **Dashboard endpoint** (2.2, 8.1 for the dashboard).
8. **P2s:** CSV import (6.1), FAQ table (3.5), Telegram (5.1), Test Customer access (7.3), `fetchProduct` (6.2), frontend tests (8.2), skipped AI tests (8.3), deprecation warnings (8.4).
