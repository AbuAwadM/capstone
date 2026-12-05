# OmniShop (capstone)

OmniShop is a dashboard for a small online shop. Its main page is the **Agent Console**, one inbox for customer messages from WhatsApp, Instagram, Facebook and Telegram. The other pages cover products, orders, customers and settings.

| Part | Stack | Hosted on |
|---|---|---|
| Frontend | React 19 + TypeScript + Vite, Tailwind CSS v4, React Router, lucide-react icons | Vercel: https://capstone-gray-seven.vercel.app |
| Backend | FastAPI, SQLAlchemy 2, Pydantic Settings, uv, Python 3.12 | Render: https://omnishop-api.onrender.com |
| Database | PostgreSQL 17 | Neon in production, Docker locally |

## Project status

**Done**
- Login with email and password (`POST /api/auth/login`). Passwords are hashed with Argon2; the backend returns a signed token (JWT) that the frontend sends with every request. Every page except Login, and every API route except webhooks and `/health`, needs it.
- `MainLayout` with a collapsible sidebar, icons and active-link highlighting. The layout itself doesn't scroll; only the panels inside it do.
- Routing in `frontend/src/routes/` (`AppRouter`, `paths`, `ProtectedRoute`). Unknown URLs go to `/login`; logged-out visitors are sent there too, then back to the page they asked for.
- Dashboard with insight cards built from `dummyInsightsData.json`.
- Agent Console with three columns (Inbox 25% | Conversation 50% | Info 25%), **running on the backend**: the inbox and chats load from the API and refresh every 5 seconds, replies are delivered to the customer's platform (with Sending… / Not delivered states), and Review First / Auto-Send / Human Mode and status changes are saved.
- **Telegram** is connected end to end: customers' messages arrive by webhook and create the customer and conversation; agents' replies go back to the same chat. See [Channels](#channels).
- Database migrations with Alembic, applied automatically when the backend starts.
- Backend tests (pytest, against real Postgres) for auth, conversations, webhooks, the Telegram adapter and the migrations.
- CI/CD with GitHub Actions: Vercel + Render + Neon, deployed automatically on merge to `main`.

**Still dummy data or empty:** the Info panel, AI drafts (the card is ready, nothing writes drafts yet), Products, Orders, Customers, Agents, Settings and Dashboard, the AI agent itself, and the WhatsApp, Instagram and Facebook channels. The Customers page's "Conversation history" links use dummy conversation IDs, so they don't open the matching chat until that page uses the backend.

**Next:** Products and Orders on the backend (the AI agent needs them to answer about stock and take orders), then the AI agent (see [Where the AI agent fits](#where-the-ai-agent-fits)), then the other channels.

## Repo layout

```
capstone/
├── frontend/            React app (Vite)
│   └── src/
│       ├── api/         fetch calls to the backend
│       ├── components/  layout/ (MainLayout, Sidebar, Navbar) and ui/ (Button, SearchBar, ...)
│       ├── pages/       one folder per page (AgentConsole/, Dashboard/, Login/, ...)
│       ├── routes/      AppRouter, paths, ProtectedRoute
│       ├── data/        dummy JSON still used by pages not yet on the backend
│       ├── context/ hooks/ types/ utils/ constants/ styles/
│   └── vercel.json      sends /api/* to Render, falls back to index.html for BrowserRouter
├── backend/             FastAPI app (uv project)
│   ├── main.py          app, CORS, lifespan (creates tables), /health
│   ├── core/            config (settings from .env), security (passwords, login tokens)
│   ├── db/              Base (base.py), engine/session (database.py), migrate.py, seed.py
│   ├── migrations/      Alembic migrations (versions/0001_..., 0002_...)
│   ├── modules/         one folder per feature: models, schemas, service, router
│   │   ├── auth/        users, login, get_current_user, cli.py (create a user)
│   │   └── conversations/  inbox API, service (shared rules), webhooks.py, events.py
│   ├── integrations/
│   │   └── channels/    base.py (adapter interface), registry.py, telegram.py; others still empty
│   └── tests/           pytest, against Postgres in a separate schema
├── docker-compose.yml   local Postgres 17
├── render.yaml          Render Blueprint for the backend
└── .github/             ci.yml, deploy.yml, dependabot.yml
```

## Running locally

Needs Node 24, [uv](https://docs.astral.sh/uv/) and Docker.

**Database**
```bash
docker compose up -d          # from the repo root; Postgres on localhost:5432 (user/pass/db: omnishop)
```

**Backend** (terminal 1)
```bash
cd backend
cp .env.example .env          # first time only
uv sync                       # installs dependencies into backend/.venv
uv run python -m db.seed      # first time only: migrates, adds 8 sample conversations and the dev login
uv run python main.py         # http://localhost:8000, API docs at /docs
```
With uv you don't activate the venv; `uv run` uses `backend/.venv` automatically.

**Log in** at http://localhost:5173 with `admin@omnishop.local` / `omnishop`. The seed script creates this login only when `DEBUG=True` and the database is on your own machine, so it never exists in production. An existing `.env` needs a `SECRET_KEY` line (at least 32 characters; see `.env.example`).

**Frontend** (terminal 2)
```bash
cd frontend
npm install                   # first time, or after dependencies change
npm run dev                   # http://localhost:5173
```
In dev, Vite sends `/api` requests to the backend on port 8000.

**Checks** (CI runs the same ones)
```bash
cd frontend && npm run lint && npm run build
cd backend && uv run pytest   # needs the Docker Postgres running; uses its own schema, leaves your data alone
```

## Database

`DATABASE_URL` can be any Postgres URL. `postgres://` and `postgresql://` URLs from hosting providers are switched to the `psycopg` (v3) driver automatically. SQLAlchemy is still used as the ORM; Postgres only replaced SQLite as the database.

### Update the production database (Neon)

Run this from `backend/` on your own computer. It points the seed script at Neon for this one command and leaves your `.env` unchanged:

```bash
cd backend
DATABASE_URL="<Neon connection string>" uv run python -m db.seed
```

- Get the string in **Neon → your project → Connect**, with **Connection pooling off** (no `-pooler` in the host). It's the same value as `DATABASE_URL` in Render.
- **Keep the double quotes.** The string contains `?` and `&`, which break the command without them.
- It first applies any pending migrations. Expected output: `Seeded 8 conversations.` and `Seeded messages for 8 conversations.` If the database already has data, it prints `Database already has conversations; skipping them.` and adds nothing.
- It never creates the development login on Neon (only on a database on your own machine), even though it reads `DEBUG=True` from your `.env`.
- The command reads the other settings from `backend/.env`. Without a `.env`, add `ALLOWED_ORIGINS=x SECRET_KEY=<any 32+ characters>` before `uv run`.
- Never commit the connection string or paste it anywhere public; it contains the database password.

| Error | Fix |
|---|---|
| `password authentication failed` | The string was copied incompletely; copy it again |
| `zsh: no matches found` / `parse error` | The double quotes are missing |
| `could not translate host name` | Check your internet connection or the string |

### Schema changes (migrations)

The schema is managed by Alembic (`backend/migrations/`). The backend runs `alembic upgrade head` when it starts, so a deploy updates Neon by itself. The first migration only creates tables that are missing, so it also works on a database made by the old `create_all`.

To change the schema:
```bash
cd backend
# 1. Change the model in modules/<feature>/models.py (and import new model modules in db/models.py)
uv run alembic revision --autogenerate -m "add products"   # 2. writes migrations/versions/<rev>_add_products.py
# 3. Read the generated file and fix it if needed (autogenerate misses renames and data changes)
uv run alembic upgrade head                                 # 4. apply it locally
```
`uv run pytest` fails if a model and the migrations disagree (`tests/test_migrations.py`).

### Create a user

Users are created from the command line (the Agents page is still dummy data). The password is asked for, not typed into the command:
```bash
cd backend
uv run python -m modules.auth.cli --email you@example.com --name "Your Name" --role admin
# On Neon (production): prefix it like the seed command
DATABASE_URL="<Neon connection string>" uv run python -m modules.auth.cli --email ... --name ... --role admin
```

## Deployment (CI/CD)

Everything deploys through GitHub Actions. Vercel's Git deploys and Render's auto-deploy are both turned off.

| When you... | What happens |
|---|---|
| Open a pull request | **CI** (`ci.yml`): frontend lint and build; backend `uv sync --locked`, pytest, and a smoke test against a real Postgres 17 that seeds data and expects 8 conversations |
| Merge to `main` | **Deploy** (`deploy.yml`): CI first, then **only the apps that changed**, backend (Render) before frontend (Vercel), then checks against the live site |
| Want to redeploy with no code change | **Actions → Deploy → Run workflow** (deploys both) |
| Wait a month | Dependabot opens update PRs. Merge them when CI is green |

Everyday flow:
```bash
git switch -c my-feature
# ...code...
git push -u origin my-feature
# open a PR, wait for CI to pass, merge; the site updates in about 2–3 minutes
```

### Where settings and secrets live

| Value | Where |
|---|---|
| `DATABASE_URL` (Neon), `ALLOWED_ORIGINS` (Vercel URL), `SECRET_KEY` (random, 32+ characters), `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` (optional) | Render → omnishop-api → Environment |
| `RENDER_API_KEY`, `VERCEL_TOKEN` | GitHub → Settings → Environments → `production` → **secrets** |
| `RENDER_SERVICE_ID`, `BACKEND_URL`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `FRONTEND_URL` | Same environment → **variables** (not secrets; the workflow reads them as `vars.`) |

If you add a new backend environment variable, add it in Render yourself and list it in `render.yaml`.

**Before merging the login and Telegram changes to `main`:**
1. In Render, add `SECRET_KEY` (e.g. the output of `python -c "import secrets; print(secrets.token_urlsafe(48))"`). Without it the backend won't start.
2. Create your admin on Neon (see [Create a user](#create-a-user)). Running it creates the new tables first, so it works before the deploy too.
3. Optional: set up Telegram (see [Channels](#channels)).

The deploy's smoke tests no longer read `/api/conversations` (it needs a login now). They log in with an account that doesn't exist and expect `401`, which proves the API is up, reaches Neon and is migrated.

### Hosting notes
- Everything is on free tiers. Render's free service **sleeps after about 15 minutes idle**, so the first request takes about a minute. Open the site a minute before a demo.
- Don't create a Render database. Render's free Postgres is deleted after about 30 days, which is why the database is on Neon.
- Neon and Render are both in **AWS US West 2 (Oregon)**.
- Versions: Node **24.x** (also set in Vercel's project settings), Python **3.12**, Postgres **17**, Vercel CLI **65.17.0**.
- The Vercel project's Root Directory is `frontend`, so `deploy.yml` runs the Vercel CLI from the repo root.

## Channels

Every messaging platform is a **channel adapter** in `backend/integrations/channels/`. The rest of the app doesn't know which platform a message came from.

```
Platform ──webhook──▶ POST /api/webhooks/{platform}
                         │  adapter.verify_request()   is it really the platform?
                         │  adapter.parse_webhook()    → InboundMessage (same shape for every platform)
                         ▼
                   conversations/service.receive_message()   find/create customer + conversation, store once
                         │
                         └─▶ events: "message_received"  (the AI agent will listen here)

Agent Console ──▶ POST /api/conversations/{id}/messages
                         ▼
                   conversations/service.send_reply()   save as pending → adapter.send_text() → sent / failed
                         └─▶ events: "message_sent"
```

- **`base.py`** defines `InboundMessage` and `ChannelAdapter` (`verify_request`, `parse_webhook`, `send_text`).
- **`registry.py`** says which channels are connected: a channel is on when its credentials are set in the environment.
- **Adding a platform** (WhatsApp, web chat, ...) = write one adapter, add it to `registry.py`, add its name to `Platform` in `modules/conversations/schemas.py` and `frontend/src/api/conversations.ts`. The webhook route, storage, the console and events stay as they are. Meta platforms will also need a `GET` verification route.
- **Rules every channel shares:** a new sender becomes a new customer (admins can't add customers by hand); a customer has one running conversation per platform, which reopens when they write again; a webhook delivered twice is stored once (`messages.external_id`); a reply that can't be delivered is kept with status `failed` and the reason, instead of disappearing.

### Telegram setup

1. Create a bot with [@BotFather](https://t.me/BotFather) and copy its token.
2. Choose a webhook secret: any random string of letters, digits, `_` and `-` (e.g. `python -c "import secrets; print(secrets.token_urlsafe(32))"`).
3. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` in Render (and in `backend/.env` to test locally), then redeploy.
4. Register the webhook once, from `backend/` with the same two values in `.env`:
   ```bash
   uv run python -m integrations.channels.telegram set-webhook https://omnishop-api.onrender.com
   uv run python -m integrations.channels.telegram info    # shows the URL and any delivery errors
   ```
5. Message the bot from Telegram: the chat appears in the Agent Console within 5 seconds, and replies from the console arrive in Telegram.

Notes:
- Telegram only reaches a public HTTPS URL, so local testing needs a tunnel (e.g. `cloudflared tunnel --url http://localhost:8000`) and `set-webhook <tunnel URL>`. Point it back at Render afterwards.
- Render's free service sleeps; Telegram retries, so the first message after a quiet period arrives about a minute late, not lost.
- Only private chats with the bot are handled. Photos, voice messages and files show as `[Photo]`, `[Voice message]`, ... with their caption; open Telegram to see them.
- The Settings page's Channels section is still dummy data: the token is set in Render, not there.

### Where the AI agent fits

The AI agent will be a backend module that listens to `"message_received"` (`modules/conversations/events.py`) and works the same on every channel:
1. Load the conversation. Stop if `ai_paused` (Human Mode) or no active AI agent covers its platform.
2. Generate a reply with the provider chosen in Settings (Anthropic or OpenAI), using the agent's instructions and tools that call the Products and Orders services.
3. `review_first`: store a draft for the console's AI draft card. `auto_send`: call `service.send_reply(..., sender="ai")`, which delivers it through the channel like a human reply.

It runs after the webhook has answered, so the platform isn't kept waiting. Messages already support `sender="ai"`, and the console shows them in violet with an "AI" label.

## Decisions and gotchas

- **Created with** `npm create vite@latest frontend` (React → TypeScript → ESLint). The install failed with `ERESOLVE` because the template pins TypeScript 7, which `typescript-eslint` 8 doesn't support. TypeScript is pinned to `~6.0.3`, and Dependabot is set to skip TypeScript 7 and `@types/node` 26 for now.
- **Styling:** Bootstrap was tried and removed. The app uses Tailwind CSS v4 through `@tailwindcss/vite`. shadcn/ui was discussed but isn't installed.
- **One `.gitignore` per app** (`frontend/`, `backend/`), plus a root one for shared entries such as `.vercel`.
- **Same origin in production:** the browser only talks to Vercel, and `vercel.json` forwards `/api/*` to Render, so the frontend's relative `/api` calls work unchanged.
- **VS Code Python interpreter:** select `backend/.venv/bin/python`.
