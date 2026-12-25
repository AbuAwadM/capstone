# Running OmniShop on your computer

Commands are for macOS (zsh), run from the repo root (`capstone/`) unless a step says otherwise. Checked against the code on 2026-12-25.

- **First time on this computer?** Do [Part 2](#part-2-first-time-setup) once, then use Part 1.
- **Already set up?** [Part 1](#part-1-every-day) is all you need.

**Contents**
- Part 1: [Start](#11-start) · [Open the app](#12-open-the-app) · [After pulling new code](#13-after-pulling-new-code) · [Get customers, chats and orders](#14-get-customers-chats-and-orders) · [Look at the database](#15-look-at-the-database) · [Tests and checks](#16-tests-and-checks) · [Migrations](#17-migrations-when-you-change-a-model) · [Stop](#18-stop) · [Troubleshooting](#19-troubleshooting)
- Part 2: [Install the tools](#21-install-the-tools) · [Install the packages](#22-install-the-packages) · [backend/.env](#23-fill-in-backendenv) · [Build the database](#24-build-the-database) · [The AI agent](#25-set-up-the-ai-agent) · [Follow one request through the code](#26-follow-one-request-through-the-code)

---

# Part 1: Every day

## 1.1 Start

Open **Docker Desktop** first. Then use three Terminal windows:

```bash
docker compose up -d --wait          # window 1: Postgres 17 on localhost:5432 (user, password, database: omnishop)
```
```bash
cd backend && uv run python main.py  # window 2: backend on http://localhost:8000, reloads when you save
```
```bash
cd frontend && npm run dev           # window 3: frontend on http://localhost:5173
```

A fourth window runs the ngrok tunnel, only when you want real Messenger or Instagram messages. How to set it up and start it safely: [META_SETUP.md → Part B](META_SETUP.md#part-b-receive-real-messages-on-your-computer).

## 1.2 Open the app

| URL | What |
|---|---|
| http://localhost:5173 | The app. Log in with your admin. |
| http://localhost:8000/health | `{"status":"ok"}` when the backend is up |
| http://localhost:8000/docs | Every API route, and you can try them. Only with `DEBUG=True`. Log in first with `POST /api/auth/login` on that page. |

Always open the app on **5173**, not 8000: the login cookie is set on `/api` requests that go through Vite.

## 1.3 After pulling new code

```bash
cd backend && uv run alembic upgrade head   # adds any new tables or columns
cd ../frontend && npm install               # only if package.json changed
```
Then restart the backend.

⚠️ **Use `uv run`, not plain `uv sync`.** Hermes (the AI runtime) is installed by hand and isn't in `uv.lock`. uv's docs say `uv sync` "will remove any packages that are not selected for installation", while `uv run` doesn't remove extra packages ([uv docs](https://docs.astral.sh/uv/concepts/projects/sync/)). On this machine `uv sync --dry-run` says it "Would uninstall 38 packages". If it happens anyway, see [2.5](#25-set-up-the-ai-agent).

## 1.4 Get customers, chats and orders

There are **no demo logins** and **no fake customers, chats or orders**. Customers only come from channels, even locally ([db/seed.py](../backend/db/seed.py) adds products only).

| Way | What you get | How |
|---|---|---|
| **Simulated channel message** (best for daily work) | A real customer, conversation and message, through the same signed webhook route Meta uses. No Meta account, no internet. | Start the backend with `META_APP_SECRET=local-test uv run python main.py`. In another window, from `backend/`: `META_APP_SECRET=local-test uv run python -m scripts.simulate_webhook messenger-dm --text "Is the hoodie in stock?"` |
| **Test Customer** (pinned at the top of the Agent Console) | You type as the customer and the AI answers. Orders appear when the AI completes a checkout. | Needs the AI ([2.5](#25-set-up-the-ai-agent)). |
| **Real DMs** | The real thing, from Meta test accounts | [META_SETUP.md](META_SETUP.md) |
| **`POST /api/orders` in `/docs`** | An order for a customer who already exists | `DEBUG=True`. The frontend has no "create order" button. |

Simulator options ([scripts/simulate_webhook.py](../backend/scripts/simulate_webhook.py)):
- events: `messenger-dm`, `instagram-dm`, `facebook-comment`, `instagram-comment` (no WhatsApp event)
- `--user someone-else` for a different customer (default `sim-customer`)
- `--id <id>` to resend the same message ID and check it's saved only once
- `--bad-signature` to check the backend refuses it (403)
- `--port 8001` if your backend isn't on 8000

Replying to a simulated customer fails with **502**: the reply really goes to Meta, which doesn't know that user. That's expected.

**When does the AI reply by itself?** Only when the conversation is in **Auto-Send**, not paused, not closed, and not a comment (`auto_reply` in [conversations/service.py](../backend/modules/conversations/service.py)). Switch the mode in the conversation header. The Test Customer chat starts in Auto-Send.

**How an AI order is placed:** the customer asks to order, the AI sends a quote (items, delivery fee, total, address), and the customer replies **CONFIRM ORDER** within 15 minutes. Only then is the order saved and the stock lowered ([AI_AGENT.md → Checkout](AI_AGENT.md#checkout)).

## 1.5 Look at the database

```bash
docker compose exec db psql -U omnishop -d omnishop     # type \q to leave
```

```sql
\dt                                                     -- the tables
\d orders                                               -- the columns of one table
SELECT id, customer_id, status, payment_status, channel, total_amount, created_at
  FROM orders ORDER BY id DESC;                         -- every order, newest first
SELECT * FROM order_items WHERE order_id = 2;           -- what's in order 2
SELECT id, name, price, stock_quantity FROM products ORDER BY id;
SELECT c.id, c.name, ci.platform, ci.platform_user_id
  FROM customers c JOIN customer_identities ci ON ci.customer_id = c.id;
SELECT id, sender, text, created_at FROM messages WHERE conversation_id = 2 ORDER BY id;
SELECT order_id, quote, expires_at FROM ai_order_drafts ORDER BY message_id DESC;   -- AI quotes
```

`ai_order_drafts.order_id` points to the order once the customer confirms. `orders.customer_id` → `customers`, `order_items.order_id` → `orders`, `order_items.product_id` → `products`.

## 1.6 Tests and checks

```bash
cd backend && uv run pytest -q          # result on 2026-12-25: 313 passed, 45 skipped, 2 warnings
```
```bash
cd frontend && npm run lint && npm run build     # both pass on 2026-12-25
```

- Backend tests use their own database, `omnishop_test`, made on the same Postgres and built by the migrations. Each test runs in a transaction that's rolled back, so your data is never touched ([tests/conftest.py](../backend/tests/conftest.py)).
- The 45 skipped tests are AI agent tests that only run when `DATABASE_URL` points to a database named `omnishop_agent_test`. CI never runs them ([TODO.md](TODO.md)).
- The 2 warnings are deprecations: the class-based `Config` in [core/config.py](../backend/core/config.py) and `declarative_base` in [db/database.py](../backend/db/database.py).
- The frontend has no tests. The backend has no linter configured ([CODE_REVIEW.md](CODE_REVIEW.md)).
- What CI and deploy run: [DEPLOYMENT.md](DEPLOYMENT.md).

## 1.7 Migrations (when you change a model)

A migration is a file in [backend/migrations/versions/](../backend/migrations/versions) that changes the tables one step. The database remembers which steps it has (the `alembic_version` table), so `upgrade head` only runs the missing ones. The app never creates tables itself.

From `backend/`:

| Command | What it does |
|---|---|
| `uv run alembic revision --autogenerate -m "add store settings"` | Compares the models with the database and writes a new migration |
| `uv run alembic upgrade head` | Applies every missing migration |
| `uv run alembic downgrade -1` | Undoes the last one (local only; can delete data) |
| `uv run alembic current` | Which migration this database is on (today: `0001`) |
| `uv run alembic check` | Fails if a model differs from the migrations (today: "No new upgrade operations detected") |

**Adding a column, step by step:**
1. Add it to the model, e.g. `phone = Column(String(30), nullable=True)` in `modules/customers/models.py`.
2. A model in a **new** file must also be imported in [db/models.py](../backend/db/models.py), or Alembic can't see it.
3. `uv run alembic revision --autogenerate -m "add customer phone"`.
4. **Read the new file.** Autogenerate guesses: a renamed column comes out as "drop + add", which deletes the data. Change it to `op.alter_column(..., new_column_name=...)`.
5. A new `nullable=False` column on a table with rows needs a `server_default`, or add it nullable, fill it, then make it required.
6. `uv run alembic upgrade head`, then `uv run pytest -q`.
7. Commit the model and the migration together. CI fails if a model changed without one (`alembic check` and [tests/test_migrations.py](../backend/tests/test_migrations.py)).
8. Never edit a migration that's already on Neon. Add a new one.

**Reset your local database** (deletes everything, then create your admin again, [2.4](#24-build-the-database)):
```bash
cd backend && uv run alembic downgrade base && uv run alembic upgrade head
```
If a broken migration makes `downgrade` fail, the hard reset (repo root) is:
```bash
docker compose exec db psql -U omnishop -d omnishop -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public AUTHORIZATION omnishop;"
```

**Back up and restore** your local database (the file holds customer messages: keep it out of the repo):
```bash
docker compose exec -T db pg_dump -U omnishop -Fc omnishop > ~/omnishop-backup.dump
docker compose exec -T db pg_restore -U omnishop -d omnishop --clean --if-exists < ~/omnishop-backup.dump   # replaces what's there; stop the backend first
```

## 1.8 Stop

Ctrl-C in the ngrok, backend and frontend windows, then:
```bash
docker compose stop
```
⚠️ **Never `docker compose down -v`**: `-v` deletes the database volume, so every message, order and login is gone.

## 1.9 Troubleshooting

| Problem | Cause and fix |
|---|---|
| `The database has no tables yet` | `cd backend && uv run alembic upgrade head` |
| `connection refused` on 5432 | Postgres isn't running: `docker compose up -d`, and check Docker Desktop is open. If 5432 is taken, another project's Postgres is running; stop it. |
| `SECRET_KEY must be at least 32 characters` / `Field required` | `backend/.env` is missing or incomplete ([2.3](#23-fill-in-backendenv)) |
| `Extra inputs are not permitted` on start | A line in `.env` isn't a setting, usually `OMNISHOP_CURRENCY` or `OMNISHOP_DELIVERY_DAYS`. Comment it out ([2.3](#23-fill-in-backendenv)). |
| Login works, then you're sent back to the login page | `COOKIE_SECURE=True` on `http://`: set it to `False`. Open the app on 5173, not 8000. |
| Pages show load errors and Vite prints `http proxy error` | The backend isn't running on 8000. Check http://localhost:8000/health. |
| A page is empty | No data yet: seed the catalog, or simulate a DM ([1.4](#14-get-customers-chats-and-orders)). |
| `Too many failed logins` | 10 wrong passwords in 15 minutes for that email ([auth/login_limit.py](../backend/modules/auth/login_limit.py)). Wait, or restart the backend (the counter is in memory). |
| Simulator prints `403 Wrong signature` | The backend and the script use different `META_APP_SECRET`s. Start both with `META_APP_SECRET=local-test`. |
| Simulator says `META_APP_SECRET is empty` | Put `META_APP_SECRET=local-test` before the command. |
| AI answers 503, or the log says `Auto-reply skipped` | No `OPENROUTER_API_KEY` or `HERMES_HOME`, Hermes not installed, or the chat isn't in Auto-Send ([2.5](#25-set-up-the-ai-agent)). |
| `ModuleNotFoundError: run_agent` | Hermes was uninstalled, usually by `uv sync`: `cd backend && uv pip install -e vendor/hermes-agent` |
| `column ... does not exist` | Your database is behind the code: `uv run alembic upgrade head` |
| Autogenerate wrote an empty migration | The model's file isn't imported in `db/models.py`, or the model isn't saved |
| `Address already in use` (8000 or 5173) | Another backend or frontend is still running. Stop it, or use another port: `uv run uvicorn main:app --port 8001` |
| `npm run build` fails with type errors | `npm install` first, then read the first error: it names the file and line |

Meta and webhook problems: [META_SETUP.md → Troubleshooting](META_SETUP.md#troubleshooting).

---

# Part 2: First-time setup

## 2.1 Install the tools

| Tool | Version | Install |
|---|---|---|
| [Homebrew](https://brew.sh) | any | see brew.sh |
| Git | any | `xcode-select --install` |
| [uv](https://docs.astral.sh/uv/) | recent | `brew install uv` |
| Python | **3.12** ([backend/.python-version](../backend/.python-version)) | uv installs it on the first `uv run` |
| Node.js | **24** (what CI and deploy use) | `brew install node@24` |
| Docker Desktop | recent | [docker.com](https://www.docker.com/products/docker-desktop/) |
| ngrok | recent, only for real Meta messages | [META_SETUP.md → Part B](META_SETUP.md#part-b-receive-real-messages-on-your-computer) |

With uv you never activate a virtual environment: `uv run <command>` uses `backend/.venv`.

## 2.2 Install the packages

```bash
cd backend
cp -n .env.example .env       # -n never overwrites an .env you already have
uv run python --version       # first run: creates backend/.venv and installs the packages
cd ../frontend
npm install
```

## 2.3 Fill in backend/.env

The backend reads `backend/.env` through [core/config.py](../backend/core/config.py). You copied it from [.env.example](../backend/.env.example). It's gitignored: **never commit it or paste its values anywhere.**

| Variable | Needed? | What it does | Local value |
|---|---|---|---|
| `DATABASE_URL` | **Yes** | Which Postgres. `postgres://` and `postgresql://` are switched to the psycopg 3 driver ([db/database.py](../backend/db/database.py)). | `postgresql+psycopg://omnishop:omnishop@localhost:5432/omnishop` |
| `ALLOWED_ORIGINS` | **Yes** | Frontend addresses allowed by CORS, comma-separated | `http://localhost:5173,http://localhost:3000` |
| `SECRET_KEY` | **Yes** | Signs the login cookies. At least 32 characters or the app won't start. | `python3 -c "import secrets; print(secrets.token_urlsafe(32))"` |
| `COOKIE_SECURE` | default `True` | Sends the cookie over HTTPS only | **`False`** locally |
| `DEBUG` | default `False` | `True` turns on `/docs` | `True` |
| `API_PREFIX` | default `/api` | Where every route lives. Vite and Vercel forward `/api`. | `/api` |
| `ACCESS_TOKEN_HOURS` | default 12 | How long a login lasts | leave out |
| `INVITE_DAYS` | default 7 | How long an invite link works | leave out |
| `OPENROUTER_API_KEY` | for the AI | The AI's model provider. Empty = AI calls answer 503. | free key from [openrouter.ai/keys](https://openrouter.ai/keys) |
| `HERMES_HOME` | for the AI | Folder with Hermes' `config.yaml` ([2.5](#25-set-up-the-ai-agent)) | e.g. `/Users/<you>/.omnishop-hermes` |
| `OMNISHOP_MODEL` | no | A fixed OpenRouter model. Empty = `openrouter/free`. | empty |
| `META_APP_SECRET` | for Messenger/Instagram | Checks every Meta webhook's signature. Empty = every webhook refused. | Meta app secret, or `local-test` for the simulator |
| `META_VERIFY_TOKEN` | for Messenger/Instagram | Text you choose; Meta sends it back once when you save the Callback URL | [META_SETUP.md](META_SETUP.md) |
| `FACEBOOK_PAGE_ACCESS_TOKEN` | for replies | Page token that sends Messenger and Instagram replies and reads names | [META_SETUP.md](META_SETUP.md) |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN` | for WhatsApp | WhatsApp has its own Meta app and its own values | [META_SETUP.md → Part C](META_SETUP.md#part-c-whatsapp) |

⚠️ **`OMNISHOP_CURRENCY` and `OMNISHOP_DELIVERY_DAYS` don't work in `.env`.** `.env.example` shows them commented out. They aren't fields in `Settings`, and pydantic-settings raises a validation error for unknown keys in a dotenv file ([pydantic-settings docs](https://pydantic.dev/docs/validation/latest/concepts/pydantic_settings/)), so the backend refuses to start. The AI reads them with `os.getenv` ([shop_policy.py](../backend/integrations/ai_agent/shop_policy.py)), which never sees `.env`. Set them on the command line instead:
```bash
OMNISHOP_CURRENCY=JOD OMNISHOP_DELIVERY_DAYS=3 uv run python main.py
```
Without `OMNISHOP_DELIVERY_DAYS`, AI orders have no expected delivery date. This goes away with the settings table in [TODO.md](TODO.md).

The frontend needs no env file.

## 2.4 Build the database

```bash
docker compose up -d --wait
cd backend
uv run alembic upgrade head   # builds the 14 tables
```
Create your login. Put your own name and email; it asks for the password twice and never shows it:
```bash
uv run python -m modules.agents.create_admin "Your Name" you@example.com
```
Optional sample catalog, 4 categories and 14 products (in stock, low, out of stock, hidden from the AI):
```bash
uv run python -m db.seed
```
The seed refuses any database that isn't on `localhost`, so it can't touch Neon. To try the Agent role, invite an agent on the Agents page and open the copied link in a private window.

## 2.5 Set up the AI agent

Skip this if you don't need AI replies; everything else works without it. How the agent works: [AI_AGENT.md](AI_AGENT.md).

1. Put a free OpenRouter key in `backend/.env` as `OPENROUTER_API_KEY`.
2. Make the Hermes folder and its config:
   ```bash
   mkdir -p ~/.omnishop-hermes && chmod 700 ~/.omnishop-hermes
   cat > ~/.omnishop-hermes/config.yaml <<'EOF'
   tools:
     tool_search:
       enabled: "off"
   EOF
   ```
   Then set `HERMES_HOME=/Users/<you>/.omnishop-hermes` in `backend/.env`. [core/config.py](../backend/core/config.py) copies the key and `HERMES_HOME` into the process environment, because Hermes reads them from there.
3. Install Hermes **v1.0.4** into `backend/.venv`. It isn't a project dependency. `backend/vendor/` is gitignored, so on a new computer get it first:
   ```bash
   cd backend
   git clone --branch v1.0.4 --depth 1 --recurse-submodules https://github.com/NousResearch/hermes-agent.git vendor/hermes-agent
   uv pip install -e vendor/hermes-agent
   ```
   On this machine it's installed from `backend/vendor/hermes-agent` and `uv pip show hermes-agent` reports version `0.0.0`. I didn't test a fresh install on a clean computer. The old AI docs tested it on Python 3.14 under WSL with a dependency-override step; see [AI_AGENT.md → Hermes install notes](AI_AGENT.md#hermes-install-notes) if the plain install fails.
4. Check it from `backend/`:
   ```bash
   uv run python -c "import run_agent; print('ok')"
   ```
   Then ask the AI Assistant (admins only) "Which products are low on stock?".

## 2.6 Follow one request through the code

Opening the Products page:
```
Sidebar link                frontend/src/components/layout/Sidebar/Sidebar.tsx (links: constants/navLinks.ts, filtered by routes/access.ts)
  → React Router            routes/AppRouter.tsx → ProtectedRoute.tsx (logged in?) → pages/Products/ProductsPage.tsx
  → fetchProducts()         api/products.ts → api/client.ts apiFetch("/api/products"); the browser adds the cookie
  → Vite proxy / Vercel     vite.config.ts locally, vercel.json in production
  → FastAPI                 backend/main.py → modules/products/router.py  GET /api/products
                            LOGGED_IN + allow("viewProducts") from modules/auth/dependencies.py, DbSession from db/database.py
  → SQLAlchemy              Product model, modules/products/models.py
  → JSON                    ProductOut, modules/products/schemas.py → back to ProductsPage → the table re-renders
```
