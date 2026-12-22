# OmniShop project status

Everything that's broken, missing or temporary, grouped by area. Written 2026-12-22 from `PLANNING_NOTES.md` and a check of the code on branch `full-imp`. Updated the same day after Alembic was added.

**Priority:** P0 = blocker (before real data or a real deploy), P1 = important, P2 = nice to have.
**Size:** S = under a day, M = a few days, L = a week or more.
Priorities come from `PLANNING_NOTES.md`. Rows marked *(proposed)* are new, or had no priority in the notes; change them if you disagree.

Already decided, so not listed as open: cash on delivery only, automatic stock, the AI sees out-of-stock products, customers only from channels, Admin/Agent roles with configurable Agent permissions, the admin chooses the AI provider, free services only, never commit without asking. Posts (publishing and promotions) are dropped for now.

---

## 1. Database

| # | What's wrong or missing | Decision | Pri | Size |
|---|---|---|---|---|
| 1.1 | ✅ **Done 2026-12-22 (uncommitted).** Alembic builds every database: `backend/alembic.ini`, `backend/migrations/` (first migration `0001`, all 14 tables), `backend/db/models.py` (the list of table modules). The app, `db/seed.py` and `create_admin.py` no longer create tables. Render runs `alembic upgrade head` at the end of its build (`render.yaml`). CI runs `alembic upgrade head` + `alembic check`, and `backend/tests/test_migrations.py` checks models against migrations plus a full downgrade/upgrade. Tests build their database with the migrations. Neon and the local database were emptied and rebuilt from `0001`; Neon has one admin. | Fresh start for both databases (no real data). From now on, both are built only by Alembic. Every model change goes with a migration (README → "Database migrations"). `CommentThread` stays a separate table; it could become columns in a later migration, but that isn't needed. | P0 | M ✅ |
| 1.2 | Product images are stored in Postgres (`product_images`, `backend/modules/products/models.py:87`), up to 2 MB each, and count against Neon's 0.5 GB free limit. | Keep them in the database. Cloudinary and a GitHub image repo were considered and rejected. Watch the database size. | — | — |

## 2. Dummy and sample data

| # | What's wrong or missing | Decision | Pri | Size |
|---|---|---|---|---|
| 2.1 | `frontend/src/data/dummyAiDrafts.json` and `dummyInsightsData.json` aren't imported anywhere. | Delete them. | P1 *(proposed)* | S |
| 2.2 | Dashboard reads `frontend/src/data/dummyDashboardStats.json` (`frontend/src/pages/Dashboard/DashboardPage.tsx:24`) and has `ADMINNAME = "Mohammad"` hardcoded (line 5). `backend/modules/dashboard/*.py` are empty, and the router isn't registered in `backend/main.py`. | Take the welcome name from the logged-in agent (`AuthContext`). Show an empty state until a dashboard endpoint exists. | P1 *(proposed)* | S (empty state) / M (endpoint) |
| 2.3 | Settings reads `frontend/src/data/dummySettings.json` (`frontend/src/pages/Settings/SettingsPage.tsx:17`). Save is a TODO (line 62). `backend/modules/settings/*.py` are empty. | Show an empty or "not saved yet" state until `/api/settings` exists (see 3.1). | P1 *(proposed)* | S |
| 2.4 | AI agents on the Agents page come from `frontend/src/data/dummyAgents.json` (`frontend/src/pages/Agents/AgentsPage.tsx:32`). New AI agents live only in React state and are lost on reload. There's no backend for AI agents. | Show an empty state until AI agents have a backend. | P1 *(proposed)* | S |
| 2.5 | Partly done: `backend/db/seed.py` now refuses to run on anything but a local database, and needs `alembic upgrade head` first. The `--demo` flag isn't added yet: the seed is still opt-in only because it's a separate command. | Make it `python -m db.seed --demo`, local only. Production gets only `backend/modules/agents/create_admin.py`. | P0 (with 7.2) | S |
| 2.6 | The CI smoke test (`.github/workflows/ci.yml`, step "Smoke test API against Postgres") still runs the seed, logs in with the public demo password and expects exactly 8 conversations. It now runs after the new migrations step. | CI builds its own test data in fixtures, without the public password. | P0 (with 7.2) | S |

## 3. Store settings and the AI's knowledge

| # | What's wrong or missing | Decision | Pri | Size |
|---|---|---|---|---|
| 3.1 | Store info has three sources that don't agree: the AI reads `OMNISHOP_CURRENCY` and `OMNISHOP_DELIVERY_DAYS` from the environment (`backend/integrations/ai_agent/shop_policy.py:13,26`), the Settings page shows dummy values, and the frontend formats every price as **USD**, hardcoded (`frontend/src/utils/format.ts:5`). | A `store_settings` table with one row: store name, currency, delivery days, city fees, free-delivery threshold, AI provider and Agent permissions. Defaults are filled in on first start. The Settings page, the AI and price formatting all read it. `shop_policy.py` stops reading the env variables. Needs `GET`/`PUT /api/settings`, admin only. | P1 *(proposed)* | M |
| 3.2 | Agent role permissions are hardcoded (`AGENT_ROLE_PERMISSIONS`, `backend/modules/auth/dependencies.py:42`), so Settings → Permissions can't change them. | Part of 3.1: read them from `store_settings`. | P1 *(proposed)* | S (inside 3.1) |
| 3.3 | The Settings page asks for API keys and channel secrets (`SecretField` in `frontend/src/pages/Settings/Components/AISection.tsx:39` and `ChannelsSection.tsx:72`), but no backend stores them. | Follows from 3.1: keys stay in env variables. Replace these fields with a read-only "connected / not connected" status. | P1 *(proposed)* | S |
| 3.4 | "The admin chooses the AI provider", but only OpenRouter is wired up (`OPENROUTER_API_KEY`, `backend/core/config.py`; `backend/integrations/ai_agent/hermes_runtime.py:37`). | Store the choice in `store_settings` (3.1). **Open question:** add other providers, or treat the choice as picking a model through OpenRouter (one free key, many models)? | P2 *(proposed)* | S–M |
| 3.5 | No FAQ or knowledge table (return policy, delivery rules and so on). | Postponed. Settings table only for now. | P2 | M |

## 4. AI features

| # | What's wrong or missing | Decision | Pri | Size |
|---|---|---|---|---|
| 4.1 | AI drafts for human agents: `frontend/src/pages/AgentConsole/AgentConsolePage.tsx:166` has a TODO, and "Regenerate" only removes the draft. **Correction to the notes:** the backend already has `POST /api/ai/conversations/{id}/generate` (`backend/integrations/ai_agent/router.py:137`), plus `/mode`, `/pause` and `/reset`. The frontend calls none of them (`frontend/src/api/ai.ts` only has `/api/ai/ask`). | Wire the frontend to the existing endpoints. Check that `generate` does what the drafts UI needs. | P1 | M (maybe S) |
| 4.2 | The AI can't send product pictures. `GET /api/products/{id}/image` (`backend/modules/products/router.py:155`) needs a login, so Meta can't fetch it. | Add a public, no-login link (e.g. `GET /public/products/{id}/image`) that serves only images of existing products. Messenger and Instagram get the reply text plus the image link. WhatsApp is receive-only, so no images. Products without an image get text only. Tests: the public route, and an AI reply that includes the image. Risk: Render's free tier sleeps, so Meta's first download may time out. If it does, upload the bytes to each channel instead. | P1 *(proposed)* | M |
| 4.3 | **The AI can't run on Render.** Hermes (`run_agent`, `tools.toolsets`) comes from a local copy in `backend/vendor/`, which is gitignored, and isn't in `backend/pyproject.toml`. `backend/integrations/ai_agent/DEPLOYMENT.md` installs it by hand, with Python 3.14, while Render and CI use 3.12 (`render.yaml`, `backend/.python-version`). It also needs a `HERMES_HOME` folder containing `config.yaml`, which Render doesn't have. So every AI reply on Render would fail. | **Not discussed yet.** Options: pin Hermes as a git dependency in `pyproject.toml` and write `config.yaml` at startup, or call OpenRouter directly without Hermes. Decide before relying on the AI in production. | P0 *(proposed)* | M–L |

## 5. Channels

| # | What's wrong or missing | Decision | Pri | Size |
|---|---|---|---|---|
| 5.1 | **Telegram isn't implemented.** `backend/integrations/channels/telegram.py` and `base.py` are empty files. Telegram isn't in `CHANNELS` (`backend/modules/conversations/service.py:16`), and `backend/core/config.py` has no Telegram setting. The frontend still lists it (`frontend/src/constants/platforms.ts:9`, `dummyAgents.json`). The notes say "Telegram: use the same link", which assumes it exists. | **Not discussed yet.** Build it (free bot API, webhook) or hide it from the UI for now. | P2 *(proposed)* | M |
| 5.2 | WhatsApp is receive-only (`STORE_ONLY`, `backend/modules/conversations/service.py:22`). Comments and publishing are postponed. | As decided earlier; no change. | — | — |

## 6. Products

| # | What's wrong or missing | Decision | Pri | Size |
|---|---|---|---|---|
| 6.1 | No bulk import. | CSV import on the Products page (`manageProducts`). Columns: `sku, name, description, category, price, stock_quantity, visible_to_ai`. Images aren't in the CSV. An unknown category is created. `price` is an integer (`backend/modules/products/models.py:53`), in the same unit as the Products page. All or nothing, showing each bad row and why. An existing SKU updates its product; a new or missing SKU creates one. Preview first: "X new, Y updated, Z errors". | P2 | M |
| 6.2 | `fetchProduct` (`frontend/src/api/products.ts:69`) calls `GET /api/products/{id}`, which doesn't exist (the backend has no single-product GET). Nothing calls it today. | Delete it, or add the route when something needs it. | P2 *(proposed)* | S |

## 7. Deployment and security

| # | What's wrong or missing | Decision | Pri | Size |
|---|---|---|---|---|
| 7.1 | `render.yaml` lists only `DATABASE_URL`, `ALLOWED_ORIGINS` and `SECRET_KEY`. Missing (from `backend/core/config.py`): `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `META_APP_SECRET`, `META_VERIFY_TOKEN`, `FACEBOOK_PAGE_ACCESS_TOKEN`, `OPENROUTER_API_KEY`, `HERMES_HOME`, `OMNISHOP_MODEL`. There's no Telegram token, because Telegram doesn't exist (5.1). `OMNISHOP_CURRENCY` and `OMNISHOP_DELIVERY_DAYS` go away with 3.1. | Add them all as `sync: false`. | P0 | S |
| 7.2 | The demo password `omnishop` is still public in `README.md` (Running locally), `backend/db/seed.py` (`SAMPLE_AGENT_PASSWORD`) and `ci.yml`. **Neon is safe now:** it was emptied on 2026-12-22 and has only the admin made with `create_admin`. | Fixed by 2.5 and 2.6; then remove it from the README. | P0 | S |
| 7.3 | `frontend/vercel.json` sends `/api` to `https://omnishop-api.onrender.com`, which is only right if that Render name was free (`render.yaml:7`). | Check the real Render URL. *(proposed)* | P1 *(proposed)* | S |
| 7.4 | Test Customer routes (`POST /api/conversations/test-customer` and `/{id}/customer-messages`, `backend/modules/conversations/router.py:44,64`) are open to every logged-in agent in production, and add a "test" customer to the customer list. | **Not discussed yet.** Leave them, limit them to admins, or hide the test customer from lists and stats. | P2 *(proposed)* | S |
| 7.5 | Login throttling is in memory, per email (`backend/modules/auth/login_limit.py`), and is cleared whenever Render restarts or sleeps. | Fine for one free instance; noted only. | — | — |
| 7.6 | The Neon password was printed in a terminal error on 2026-12-22 (a doubled paste), so it was exposed in the terminal scrollback and in a Claude chat. | Reset the `neondb_owner` password in Neon, then update `DATABASE_URL` in Render (and anywhere else it's stored). | P0 | S |

**Security checks that passed:** Meta webhooks check `X-Hub-Signature-256` and reject everything when the secret is empty (`backend/integrations/channels/whatsapp.py:10`). Verify tokens use constant-time comparison. The login cookie is httpOnly and SameSite=Lax. Every `/api` router needs a login, and `/human-agents` is admin only. `PATCH /api/conversations/{id}` checks `switchAiMode` (`router.py:147`). `/docs` is off unless `DEBUG`. Uploads are limited to 2 MB and checked by their first bytes, with no SVG. Nothing uses `dangerouslySetInnerHTML` or `localStorage`. Secrets and `vendor/` are gitignored.

## 8. Tests

| # | What's wrong or missing | Decision | Pri | Size |
|---|---|---|---|---|
| 8.1 | `backend/tests/modules/test_dashboard.py` and `test_settings.py` are empty. | Fill them in when the dashboard and settings endpoints are built. | P1 | S |
| 8.2 | No frontend tests. | **Not discussed.** | P2 *(proposed)* | M |
| 8.3 | The AI agent's database tests (`backend/integrations/ai_agent/tests/test_api.py`, `test_database_integration.py`, 41 tests) are skipped unless `DATABASE_URL` points to a database named `omnishop_agent_test`, so CI never runs them. | **Not discussed.** Build that database with `alembic upgrade head` in CI and run them, or fold them into the main test setup. | P2 *(proposed)* | S |
| 8.4 | Deprecation warnings: `declarative_base` from `sqlalchemy.ext.declarative` (`backend/db/database.py`) and the class-based `Config` in `backend/core/config.py`. | **Not discussed.** One-line fixes each. | P2 *(proposed)* | S |

---

## Proposed build order

1. ~~**Alembic** (1.1).~~ ✅ Done 2026-12-22 (uncommitted). Rotate the Neon password (7.6) right away.
2. **Make production safe:** opt-in local seed, CI fixtures and README cleanup (2.5, 2.6, 7.2); Render env vars and URL check (7.1, 7.3).
3. **Decide how the AI runs on Render** (4.3). Until then, the AI only works locally.
4. **Remove the dummy data from the frontend** (2.1–2.4). These are quick empty states, independent of the backend.
5. **`store_settings` table and `/api/settings`** (3.1–3.3, 8.1 for settings), through an Alembic migration.
6. **AI drafts in the Agent Console** (4.1).
7. **Public product images and the AI sending pictures** (4.2).
8. **Dashboard endpoint** (2.2, 8.1 for the dashboard).
9. **P2s:** CSV import (6.1), AI provider choice (3.4), FAQ table (3.5), Telegram (5.1), Test Customer (7.4), dead `fetchProduct` (6.2), frontend tests (8.2).
