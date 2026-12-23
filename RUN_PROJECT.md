# Running OmniShop locally

A beginner's guide to running the whole project on your own computer, from an empty machine to a working app with customers, chats and the AI. Commands are for macOS (zsh). Checked against the code on 2026-12-23.

- What's broken or missing: [PROJECT_STATUS.md](PROJECT_STATUS.md). Decisions: [PLANNING_NOTES.md](PLANNING_NOTES.md).
- Meta (Facebook, Instagram) setup: the [Meta channels setup guide in README.md](README.md#meta-channels-setup-guide-facebook-instagram-messenger).

**Contents:** [1. Install](#1-install) · [2. backend/.env](#2-backendenv) · [3. Database](#3-database) · [4. Run](#4-run-the-backend-and-frontend) · [5. Customers, chats and orders](#5-customers-chats-and-orders) · [6. Migrations cheat sheet](#6-migrations-cheat-sheet) · [7. Tests and CI](#7-tests-and-ci) · [8. The AI agent](#8-the-ai-agent) · [9. Webhooks](#9-webhooks-meta) · [10. How it fits together](#10-how-it-fits-together) · [11. Troubleshooting](#11-troubleshooting)

---

## 1. Install

| Tool | Version | Why | Install |
|---|---|---|---|
| Python | **3.12** (from `backend/.python-version`) | The backend | uv installs it for you on the first `uv run` |
| [uv](https://docs.astral.sh/uv/) | any recent | Installs Python packages and runs backend commands | `brew install uv` |
| Node.js | **24** (20.19+ works) | The frontend | `brew install node@24` |
| Docker Desktop | any recent | Runs Postgres 17 from `docker-compose.yml` | [docker.com](https://www.docker.com/products/docker-desktop/) |

With uv you never activate a virtual environment: `uv run <command>` uses `backend/.venv` by itself.

First-time setup:
```bash
cd backend
cp -n .env.example .env       # -n never overwrites an .env you already have
uv run python --version       # first run: creates backend/.venv and installs packages
cd ../frontend
npm install
```

⚠️ **Don't run plain `uv sync` if the AI works on your machine.** Hermes (the AI runtime) is installed by hand and isn't in `uv.lock`, so `uv sync` uninstalls it and 37 other packages. `uv run` doesn't. If it happens, see [section 8](#8-the-ai-agent).

## 2. backend/.env

The backend reads its settings from `backend/.env` through `backend/core/config.py`. Start from `backend/.env.example`. **Never commit `.env` or paste real values anywhere public**; it's gitignored.

| Variable | Required? | What it does | Local value |
|---|---|---|---|
| `DATABASE_URL` | **Yes** | Which Postgres to use. `postgres://` and `postgresql://` URLs are switched to the psycopg 3 driver (`backend/db/database.py`). | `postgresql+psycopg://omnishop:omnishop@localhost:5432/omnishop` (matches `docker-compose.yml`) |
| `ALLOWED_ORIGINS` | **Yes** | Frontend addresses allowed by CORS, comma-separated. | `http://localhost:5173,http://localhost:3000` |
| `SECRET_KEY` | **Yes** | Signs the login cookies. At least 32 characters, or the app won't start. | Make one: `python3 -c "import secrets; print(secrets.token_urlsafe(32))"` |
| `COOKIE_SECURE` | No (default `True`) | Sends the cookie over HTTPS only. | **`False`** locally, or logging in won't stick on `http://` |
| `DEBUG` | No (default `False`) | `True` turns on the API docs at `/docs`. | `True` |
| `API_PREFIX` | No (default `/api`) | Where every route lives. Vite and Vercel forward `/api`. | `/api` |
| `ACCESS_TOKEN_HOURS` | No (default 12) | How long a login lasts. | leave out |
| `INVITE_DAYS` | No (default 7) | How long an invite link works. | leave out |
| `OPENROUTER_API_KEY` | For the AI | The AI's model provider. Empty = AI replies answer 503. | a free key from [openrouter.ai/keys](https://openrouter.ai/keys) |
| `HERMES_HOME` | For the AI | Private folder with Hermes' `config.yaml` ([section 8](#8-the-ai-agent)). | e.g. `/Users/<you>/.omnishop-hermes` |
| `OMNISHOP_MODEL` | No | A fixed OpenRouter model. Empty = `openrouter/free`. | leave empty |
| `META_APP_SECRET` | For Messenger/Instagram | Checks the signature on every Meta webhook. Empty = all webhooks refused. | your Meta app secret, or `local-test` for the simulator |
| `META_VERIFY_TOKEN` | For Messenger/Instagram | Any text you choose; Meta sends it back when you save the Callback URL. | any text |
| `FACEBOOK_PAGE_ACCESS_TOKEN` | For replies | The Page token that sends Messenger/Instagram replies and reads names. | from the Meta guide |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN` | No | WhatsApp is receive-only. | leave empty |

⚠️ **`OMNISHOP_CURRENCY` and `OMNISHOP_DELIVERY_DAYS` don't work in `.env`.** `.env.example` shows them commented out, but if you uncomment them the backend refuses to start ("Extra inputs are not permitted"). The AI reads them with `os.getenv`, which never sees `.env` anyway. Set them on the command line instead: `OMNISHOP_CURRENCY=JOD OMNISHOP_DELIVERY_DAYS=3 uv run python main.py`. (They'll move to a settings table; see PROJECT_STATUS 3.1.)

The frontend needs no env file: in development Vite forwards `/api` to `localhost:8000`.

## 3. Database

Run these once, then again whenever you want a fresh start.

```bash
docker compose up -d          # from the repo root: Postgres 17 on localhost:5432 (user, password and database: omnishop)
```
```bash
cd backend
uv run alembic upgrade head   # builds all 14 tables (plus alembic_version)
```
Create your login. It asks for the password twice and never shows it:
```bash
uv run python -m modules.agents.create_admin "Your Name" you@example.com
```
Optional: a sample catalog of 4 categories and 14 products (in stock, low, out of stock, hidden from the AI):
```bash
uv run python -m db.seed
```

There are **no demo logins** and **no fake customers, chats or orders**: customers only come from channels, even locally ([section 5](#5-customers-chats-and-orders)). To try the Agent role, invite an agent on the Agents page and open the copied link in a private window.

The seed refuses any database that isn't on `localhost`, so it can never touch Neon.

## 4. Run the backend and frontend

Terminal 1, the backend:
```bash
cd backend
uv run python main.py         # http://localhost:8000, reloads when you save a file
```
Terminal 2, the frontend:
```bash
cd frontend
npm run dev                   # http://localhost:5173
```

| URL | What |
|---|---|
| http://localhost:5173 | The app. Log in with your admin. |
| http://localhost:8000/health | `{"status":"ok"}` if the backend is up |
| http://localhost:8000/docs | Every API route, and you can try them (only with `DEBUG=True`). Log in first with `POST /api/auth/login` on that page. |

Always open the app on **5173**, not 8000: the login cookie is set by `/api` requests that go through Vite.

## 5. Customers, chats and orders

| Way | Gives you | How |
|---|---|---|
| **Simulated channel message** (best for daily work) | A real customer, conversation and message, through the same signed webhook route Meta uses. No Meta, no internet. | Start the backend with `META_APP_SECRET=local-test uv run python main.py`. Then, in another terminal from `backend/`: `META_APP_SECRET=local-test uv run python -m scripts.simulate_webhook messenger-dm --text "Is the hoodie in stock?"` |
| **Test Customer** (Agent Console, pinned at the top) | A chat where you type as the customer and the AI answers. Orders appear when the AI completes a checkout. | Needs the AI ([section 8](#8-the-ai-agent)). |
| **Real DMs** | The real thing, from Meta's test accounts | The tunnel ([section 9](#9-webhooks-meta)) |
| **`POST /api/orders` in `/docs`** | An order for a customer who already exists | `DEBUG=True`. The frontend has no "create order" button. |

Simulator options (from `backend/scripts/simulate_webhook.py`):
- `messenger-dm`, `instagram-dm`, `facebook-comment`, `instagram-comment`
- `--user someone-else` for a different customer (the default is `sim-customer`)
- `--id <id>` to resend the same message ID and check it's saved only once
- `--bad-signature` to check the backend refuses it (403)
- `--port 8001` if your backend isn't on 8000

**Testing each page:** simulate 2–3 DMs with different `--user` values, then open the **Agent Console** (inbox and replies; a reply to a simulated customer fails with 502, because Meta doesn't know that user, which is expected) and **Customers**. For **Orders**, check out through the Test Customer chat or `/docs`, then change the status and watch **Products** stock update.

## 6. Migrations cheat sheet

**What a migration is:** a file in `backend/migrations/versions/` that changes the tables one step (adds a table, a column, an index). The database remembers which steps it has in the `alembic_version` table, so `upgrade head` only runs the missing ones. The app never creates tables itself.

Run everything from `backend/`:

| Command | What it does |
|---|---|
| `uv run alembic revision --autogenerate -m "add suppliers"` | Compares your models with the database and writes a new migration file |
| `uv run alembic upgrade head` | Applies every missing migration |
| `uv run alembic downgrade -1` | Undoes the last migration (local only; it can delete data) |
| `uv run alembic downgrade base` | Undoes all of them (empty database) |
| `uv run alembic current` | Which migration this database is on |
| `uv run alembic history` | Every migration |
| `uv run alembic check` | Fails if a model differs from the migrations |

**Adding a column, step by step:**
1. Add it to the model, e.g. `phone = Column(String(30), nullable=True)` in `modules/customers/models.py`.
2. A model in a **new** file must also be imported in `backend/db/models.py`, or Alembic can't see it.
3. `uv run alembic revision --autogenerate -m "add customer phone"`.
4. **Open the new file and read it.** It should contain `op.add_column('customers', ...)` in `upgrade()` and `op.drop_column(...)` in `downgrade()`.
5. `uv run alembic upgrade head`, then `uv run pytest -q`.
6. Commit the model change and the migration file together. On deploy, Render runs `alembic upgrade head` at the end of its build.

**Common mistakes:**
- **Changing a model without a migration.** The app crashes with "column does not exist", and CI fails (`alembic check`, `tests/test_migrations.py`).
- **Trusting autogenerate blindly.** A renamed column comes out as "drop + add", which deletes the data; change it to `op.alter_column(..., new_column_name=...)`.
- **A new required column on a table with rows.** `nullable=False` with no default fails on existing rows. Give it a `server_default`, or add it nullable, fill it, then make it required.
- **Editing a migration that's already on Neon.** Neon won't run it again. Add a new migration instead.
- **Forgetting `db/models.py`** for a model in a new file: autogenerate finds nothing.

**Reset your local database** (deletes everything):
```bash
cd backend && uv run alembic downgrade base && uv run alembic upgrade head
```
Then create your admin again. If a migration is broken and `downgrade` fails, the hard reset is `docker compose exec db psql -U omnishop -d omnishop -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public AUTHORIZATION omnishop;"` from the repo root, then `upgrade head`.

## 7. Tests and CI

```bash
cd backend && uv run pytest -q          # expect: 313 passed, 45 skipped
```
```bash
cd frontend && npm run lint && npm run build
```

- Backend tests use their own database, `omnishop_test`, created on the same Postgres and built by the migrations. Your data is never touched. Each test runs in a transaction that's rolled back.
- The 45 skipped tests are AI agent tests that only run when `DATABASE_URL` points to a database named `omnishop_agent_test` (PROJECT_STATUS 8.3).
- **CI** (`.github/workflows/ci.yml`, on every pull request): frontend lint and build; backend `uv sync --locked`, pytest, `alembic upgrade head` + `alembic check`, then a smoke test that creates an admin (`create_admin --password-stdin`, random password), seeds the catalog (14 products), sends a simulated Messenger DM and expects 1 conversation and 1 customer.
- **Deploy** (`.github/workflows/deploy.yml`, on merge to `main`): CI first, then Render (backend) and Vercel (frontend).

## 8. The AI agent

The AI runs inside the backend (`backend/integrations/ai_agent/`), using the **Hermes** agent runtime with a model from **OpenRouter**.

**What it needs:**
- `OPENROUTER_API_KEY` and `HERMES_HOME` in `backend/.env`. `backend/core/config.py` copies them into the process environment, because Hermes reads them from there.
- A `config.yaml` in the `HERMES_HOME` folder, containing:
  ```yaml
  tools:
    tool_search:
      enabled: "off"
  ```
- Hermes installed in `backend/.venv`. It isn't a project dependency: on this machine it's installed from `backend/vendor/hermes-agent` (gitignored, 434 MB). Full steps are in [backend/integrations/ai_agent/DEPLOYMENT.md](backend/integrations/ai_agent/DEPLOYMENT.md). If `uv sync` removed it, reinstall with `cd backend && uv pip install -e vendor/hermes-agent`.
- `backend/integrations/ai_agent/hermes_runtime.py` refuses to start an agent without the key and `HERMES_HOME` (`create_agent`, around line 34).

**Check it works:** `uv run python -c "import run_agent; print('ok')"` from `backend/`. Then, in the app, ask the AI Assistant (admins only) "Which products are low on stock?".

**When does the AI reply to a customer?** Only when the conversation is in **Auto-Send**, not paused and not closed (`auto_reply` in `backend/modules/conversations/service.py`). Switch the mode in the conversation header. The Test Customer chat starts in Auto-Send.

**The Render problem:** Hermes isn't in `pyproject.toml` or `uv.lock`, and `vendor/` isn't in git, so Render can't install it, and every AI reply there would fail. That's undecided (PROJECT_STATUS 4.3): keep Hermes as a git dependency, or replace it with a small tool-calling loop against an OpenAI-compatible API.

## 9. Webhooks (Meta)

A webhook is Meta calling **your** backend when a customer writes. Meta needs a public HTTPS address, so locally you open a **tunnel** (ngrok or Cloudflare) that forwards to `localhost:8000`.

- **Without Meta:** use the simulator ([section 5](#5-customers-chats-and-orders)). It signs events exactly like Meta, so they go through the same checks.
- **With Meta:** follow [Step 15: the tunnel](README.md#step-15--run-a-public-test-webhook-receiver-on-your-computer-free) (with its path filter; never open the whole backend), then [Step 16](README.md#step-16--connect-the-page-webhooks-messenger-and-facebook-comments) and [Step 17](README.md#step-17--connect-the-instagram-webhooks-dms-and-comments) to connect the webhooks, and [Run everything locally](README.md#run-everything-locally-ai-replies--meta-dms) for the full checklist.
- Callback URLs: `https://<tunnel>/api/webhooks/facebook` and `https://<tunnel>/api/webhooks/instagram`, with your `META_VERIFY_TOKEN`.

## 10. How it fits together

**One page load, e.g. Products** (followed step by step in the study session):
```
 You click "Products" in the sidebar
   │  frontend/src/components/layout/Sidebar/Sidebar.tsx  (links from constants/navLinks.ts,
   │                                                       filtered by canOpen in routes/access.ts)
   ▼
 React Router shows /products
   │  routes/AppRouter.tsx → ProtectedRoute.tsx (logged in?) → pages/Products/ProductsPage.tsx
   ▼
 ProductsPage's useEffect calls fetchProducts()
   │  api/products.ts → api/client.ts apiFetch("/api/products")
   │  the browser adds the httpOnly login cookie by itself
   ▼
 Vite proxy (local, vite.config.ts)  or  Vercel rewrite (production, frontend/vercel.json)
   │  forwards /api/* to the backend
   ▼
 FastAPI  backend/main.py  include_router(products_router, prefix="/api")
   │  backend/modules/products/router.py  GET /api/products
   │    dependencies: LOGGED_IN (reads the cookie → HumanAgent)  +  allow("viewProducts")
   │    DbSession = get_db() from backend/db/database.py (one SQLAlchemy session per request)
   ▼
 SQLAlchemy query on the Product model (modules/products/models.py)
   ▼
 PostgreSQL (tables built by Alembic)
   ▼
 rows → ProductOut (Pydantic, modules/products/schemas.py) → JSON
   ▼
 back through the proxy → ProductsPage setProducts(...) → the Table re-renders
```

**A customer message:**
```
 Customer writes on Messenger / Instagram / WhatsApp
   ▼
 Meta → tunnel (local) or Render (production)
   ▼
 POST /api/webhooks/{facebook|instagram|whatsapp}   backend/modules/conversations/webhooks.py
   │  checks the X-Hub-Signature-256 signature with the app secret (403 if wrong)
   │  skips message IDs already in processed_webhooks (Meta can send twice)
   ▼
 Customer + CustomerIdentity + Conversation + Message saved in Postgres
   │  answers 200 to Meta straight away
   ▼
 Background: auto_reply (modules/conversations/service.py)
   │  only in Auto-Send, not paused, not closed
   ▼
 AI agent (integrations/ai_agent/) builds a reply  ──or──  a human replies in the Agent Console
   ▼
 integrations/channels/facebook.py / instagram.py → Meta Send API → the customer
   (WhatsApp replies are only saved: receive-only)
```

## 11. Troubleshooting

| Problem | Cause and fix |
|---|---|
| `The database has no tables yet` | Run `uv run alembic upgrade head` from `backend/`. |
| `connection refused` on port 5432 | Postgres isn't running: `docker compose up -d` from the repo root, and check Docker Desktop is open. |
| `SECRET_KEY must be at least 32 characters` / `Field required` | `backend/.env` is missing or incomplete; copy `.env.example` and fill in `SECRET_KEY`. |
| `Extra inputs are not permitted` on start | A variable in `.env` isn't a setting, usually `OMNISHOP_CURRENCY` or `OMNISHOP_DELIVERY_DAYS`. Comment it out ([section 2](#2-backendenv)). |
| Login seems to work but you're sent back to the login page | `COOKIE_SECURE=True` on `http://`: set `COOKIE_SECURE=False`. Also open the app on 5173, not 8000. |
| Pages show load errors and the Vite terminal prints `http proxy error` | The backend isn't running on 8000, so Vite has nothing to forward to. Check http://localhost:8000/health. |
| A page is empty | There's no data yet: seed the catalog, or simulate a DM ([section 5](#5-customers-chats-and-orders)). |
| `Too many failed logins` | 10 wrong passwords in 15 minutes for that email. Wait, or restart the backend (the counter is in memory). |
| The simulator prints `403 Wrong signature` | The backend and the script use different `META_APP_SECRET` values. Start both with `META_APP_SECRET=local-test`. |
| The simulator says `META_APP_SECRET is empty` | Put `META_APP_SECRET=local-test` before the command. |
| AI answers 503, or `Auto-reply skipped` in the log | No `OPENROUTER_API_KEY` or `HERMES_HOME`, Hermes not installed, or the chat isn't in Auto-Send ([section 8](#8-the-ai-agent)). |
| `ModuleNotFoundError: run_agent` | Hermes was uninstalled (usually by `uv sync`): `uv pip install -e vendor/hermes-agent` from `backend/`. |
| `column ... does not exist` | Your database is behind the code: `uv run alembic upgrade head`. |
| Autogenerate wrote an empty migration | The model's file isn't imported in `backend/db/models.py`, or you didn't save the model. |
| CI fails on `alembic check` | A model changed without a migration: make one ([section 6](#6-migrations-cheat-sheet)). |
| `Address already in use` (8000 or 5173) | Another backend or frontend is still running. Stop it, or use another port (`uv run uvicorn main:app --port 8001`). |
| `npm run build` fails with type errors | Run `npm install` first; then read the first error, it names the file and line. |
