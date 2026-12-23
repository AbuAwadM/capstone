# OmniShop planning notes

Decisions and open questions from planning chats. Nothing here is built yet unless it says so.
Check each fact in the code before acting on it: these notes can go out of date.

## Already decided (don't reopen)
- Payment is cash on delivery only. Stock updates automatically. The AI can see out-of-stock products.
- Customers come only from channels (no manually added customers).
- Admin and Agent roles; the Agent role's permissions are configurable.
- The admin chooses the AI provider.
- Only free services.
- Never commit without asking.

## Decisions

### 1. Dummy and sample data (agreed)
- Delete the unused `frontend/src/data/dummyAiDrafts.json` and `dummyInsightsData.json`.
- Dashboard (`frontend/src/pages/Dashboard/DashboardPage.tsx`): take the welcome name from the logged-in agent (`AuthContext`), not a hardcoded "Mohammad". Show an empty state until a dashboard endpoint exists (`backend/modules/dashboard/*.py` are empty).
- Settings (`frontend/src/pages/Settings/SettingsPage.tsx`): show an empty or "not saved yet" state until `/api/settings` exists (`backend/modules/settings/*.py` are empty).
- AI agents (`frontend/src/pages/Agents/AgentsPage.tsx`, `dummyAgents.json`): show an empty state until AI agents have a backend.
- ~~Seed: an opt-in `--demo` command, local only.~~ **Changed 2026-12-23 (done, uncommitted):** the seed (`backend/db/seed.py`) adds only the sample catalog (4 categories, 14 products covering in stock, low, out of stock and hidden from the AI), on a local database only. No customers, conversations, messages, orders or logins, even locally: customers come only from channels. There are no demo logins; `modules/agents/create_admin.py` makes every first admin. The `--demo` flag was dropped as pointless with only products left.
- CI (`.github/workflows/ci.yml`): **done 2026-12-23 (uncommitted).** It creates an admin with the new `create_admin --password-stdin` (random password per run), seeds the catalog, then sends a signed simulated Messenger DM (`scripts/simulate_webhook.py`) and checks that 1 conversation and 1 customer appear.

### 2. Database migrations: Alembic first (P0, agreed; ✅ done 2026-12-22, committed in `6b2373f`)
- Today tables come from `create_all` (`backend/db/database.py`), which can't add columns to tables that already exist. The `CommentThread` table in `backend/modules/conversations/models.py` is a workaround for that.
- Add Alembic before any other database change and before real data goes onto Neon.
- The first migration describes the existing tables. Render runs `alembic upgrade head` on every deploy (`render.yaml`).
- Fresh start for both databases: neither has real data (all channel messages so far came from the user and Meta app testers). Empty Neon and the local database, then build all tables with `alembic upgrade head`, then create the admin with `create_admin.py`. Show row counts on Neon and wait for a yes before emptying it.
- From now on: both databases are built only by Alembic. The local database is disposable; real customer data lives only on Neon.
- **What was built:** `backend/alembic.ini`, `backend/migrations/` (first migration `0001`: all 14 tables), `backend/db/models.py` (every table module, imported by the app, Alembic and the scripts), fixed constraint names in `backend/db/database.py`. The app, `db/seed.py` and `create_admin.py` no longer create tables; the scripts say "run alembic upgrade head" if it's missing. The seed refuses non-local databases.
- **Render:** `alembic upgrade head` is the last step of `buildCommand` in `render.yaml`, not the start command: Render's `preDeployCommand` is paid-only, Render recommends the build step for free services, and a start command would rerun it on every wake-up. A failed migration fails the deploy, and the old version keeps running.
- **Checks:** CI runs `alembic upgrade head` + `alembic check`. `backend/tests/test_migrations.py` compares models with migrations and does a full downgrade/upgrade. The test database is built by the migrations, not `create_all`.
- **Done on the databases (2026-12-22):** local emptied and rebuilt (empty, version 0001). Neon had 10 old tables (8 conversations, 7 orders, 7 human agents...); after the user's yes it was emptied and rebuilt: 15 tables (14 + `alembic_version`) and one admin from `create_admin`.
- **Follow-up:** the Neon password was exposed in a terminal error that day. ✅ Reset in Neon on 2026-12-23 and the new string tested (15 tables, 1 admin). **Later, when deploying:** put the new string in Render's `DATABASE_URL` (Render still has the old, dead one). Work stays local until then.

### 3. Store settings: one source of truth (agreed: settings table only)
- Problem: the AI reads currency and delivery days from environment variables (`backend/integrations/ai_agent/shop_policy.py`: `OMNISHOP_CURRENCY`, `OMNISHOP_DELIVERY_DAYS`), while the Settings page shows separate dummy values.
- Plan: a `store_settings` table with one row: store name, currency, delivery days, city fees, free-delivery threshold, AI provider and Agent permissions. Defaults are filled in on first start.
- The Settings page and the AI both read this table. `shop_policy.py` stops reading the environment variables.
- API keys stay in environment variables; only the chosen provider goes in the table.
- FAQ table (question/answer pairs the AI uses): postponed. Settings table only for now (P2 later).

### 4. Posts (dropped)
- Not doing publishing or promotions for now.

### 5. AI sends product pictures (agreed)
- Wanted: when a customer asks about a product, the AI replies with the product's picture.
- Images are stored in the database (`product_images`, `backend/modules/products/models.py`) and served by `GET /api/products/{id}/image`, which needs a login, so Meta can't fetch it.
- Decision: add a public, no-login image link for products (e.g. `GET /public/products/{id}/image`) that the channels download from.
- Images stay in the database (Neon free tier: 0.5 GB in total, images up to 2 MB). Cloudinary and a GitHub image repo were considered and rejected.
- Messenger and Instagram: send the reply text plus the image link. WhatsApp is receive-only, so no images. Telegram: use the same link. Products without an image get text only.
- Known risk: Render's free tier sleeps, so Meta's first download can time out. If that happens, switch to uploading the image bytes to each channel.
- Tests: the public route serves only images of existing products, and the AI reply includes the image when there is one.

### 6. How data gets into the app (agreed)
- Bootstrap: the first admin via `backend/modules/agents/create_admin.py`; default settings filled in automatically on first start.
- Business data: products and categories typed in on the Products page, plus a product CSV import (P2).
- From use: customers, conversations and orders come only from channels, the AI and agents.
- Demo and test: the local sample catalog and test fixtures (see topic 1). Local customers, chats and orders come from `scripts/simulate_webhook.py`, the Test Customer chat or real DMs through the tunnel.

### 7. Product CSV import (agreed)
- Admin uploads a CSV on the Products page (needs the `manageProducts` permission).
- Columns: `sku, name, description, category, price, stock_quantity, visible_to_ai`. Images aren't in the CSV; add them per product afterwards.
- An unknown category is created automatically.
- `price` is stored as an integer (`backend/modules/products/models.py`); the import must use the same unit as the Products page.
- All or nothing: if any row is invalid, nothing is saved, and the admin sees each bad row and why.
- An existing SKU updates that product (so a CSV can also change prices or stock in bulk). A row with no SKU, or a new SKU, creates a product. Before saving, show a preview: "X new, Y updated, Z errors".

### 8. Other gaps (noted, suggested priorities)
- **AI drafts (P1, M):** `frontend/src/pages/AgentConsole/AgentConsolePage.tsx:166` has a TODO; nothing creates AI draft replies for human agents yet.
- **Empty tests (P1, S):** `backend/tests/modules/test_dashboard.py` and `test_settings.py` are empty. Fill them when the dashboard and settings endpoints are built.
- **Deployment env vars (P0, S):** `render.yaml` lists only `DATABASE_URL`, `ALLOWED_ORIGINS` and `SECRET_KEY`. Add every other variable the backend reads (Meta tokens, Telegram token, AI provider keys…) as `sync: false`, after checking `backend/core/config.py` and `backend/.env.example`.
- **Public demo password (P0, S):** ✅ done 2026-12-23: gone from the seed, CI and README. Neon was emptied on 2026-12-22 and the local database reset on 2026-12-23, so no account with it exists.

## Decisions on 2026-12-23 (checkpoint prep)
- **Seed changed (done, uncommitted):** the local seed adds only the sample catalog; no fake customers, chats, orders or demo logins (see topic 1). `create_admin` got `--password-stdin` for CI. CI creates its own admin, seeds the catalog and sends a simulated DM.
- **Everything else is "later":** a full check found no gap that stops the app from running locally, and the project has to stay stable for studying. That includes the dummy Dashboard, Settings and AI agents pages, AI drafts, USD prices, the empty test files, the skipped AI tests, Hermes on Render, the `uv sync` warning, Telegram, product pictures, `render.yaml` env vars, the Vercel URL, Render's `DATABASE_URL`, Test Customer access and deprecation warnings. Order and details: `PROJECT_STATUS.md` → "Do later".
- **New docs:** `RUN_PROJECT.md`, a beginner's guide to running everything locally.

## Corrections from the code check (2026-12-22)
- **Telegram isn't built:** `backend/integrations/channels/telegram.py` is empty, Telegram isn't in `CHANNELS`, and there's no Telegram token setting. Topic 5's "Telegram: use the same link" only applies once it exists.
- **AI drafts:** the backend already has `POST /api/ai/conversations/{id}/generate` (plus `/mode`, `/pause`, `/reset`); only the frontend wiring is missing.
- **Agent permissions** are hardcoded in `backend/modules/auth/dependencies.py` (`AGENT_ROLE_PERMISSIONS`); the settings table (topic 3) should hold them.
- **Currency** has a third source: the frontend formats every price as USD (`frontend/src/utils/format.ts`).

## Open topics (not discussed yet)
- **How the AI runs on Render:** Hermes lives in the gitignored `backend/vendor/hermes-agent` (434 MB) and isn't in `pyproject.toml`, so the deployed AI can't run. It accepts Python ≥3.11, so 3.12 is fine; the risk is size against Render's 512 MB of RAM. The side chat recommends a small tool-calling loop against an OpenAI-compatible API instead. Undecided.
- Test Customer routes are open to every logged-in agent in production; the Settings page asks for API keys that stay in env vars; `vercel.json` assumes the Render URL; Telegram build or hide. Details and priorities are in `PROJECT_STATUS.md`.
