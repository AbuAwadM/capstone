# OmniShop (capstone)

OmniShop is a dashboard for a small online shop. Its main page is the **Agent Console**, one inbox for customer messages from Messenger, Instagram and WhatsApp (Telegram is planned but not built). The other pages cover products, orders, customers and settings.

| Part | Stack | Hosted on |
|---|---|---|
| Frontend | React 19 + TypeScript + Vite, Tailwind CSS v4, React Router, lucide-react icons | Vercel: https://capstone-gray-seven.vercel.app |
| Backend | FastAPI, SQLAlchemy 2, Pydantic Settings, uv, Python 3.12 | Render: https://omnishop-api.onrender.com |
| Database | PostgreSQL 17 | Neon in production, Docker locally |

## Project status

The full list of what's broken, missing or temporary, with priorities, is in [PROJECT_STATUS.md](PROJECT_STATUS.md); decisions are in [PLANNING_NOTES.md](PLANNING_NOTES.md). A beginner's guide to running everything is in [RUN_PROJECT.md](RUN_PROJECT.md).

**Works (with a real backend)**
- Login for human agents: email and password in an httpOnly cookie. Every `/api` route except logging in needs a login, and each page and route checks the agent's role and permissions (`frontend/src/routes/access.ts`, `backend/tests/modules/test_access.py`). New agents join through an invite link (`/accept-invite?token=...`).
- Agent Console (inbox, conversation, customer info), Products (with categories and image upload), Orders, Customers, and human agents on the Agents page.
- Messenger and Instagram DMs both ways, tested with real Meta events through a local tunnel (19 December 2026). WhatsApp is receive-only. Comments and publishing are postponed ([Postponed](#postponed-comments-and-publishing)).
- The AI agent (Hermes + OpenRouter) on your own computer: the AI Assistant for admins, auto-replies, and checkout to a cash-on-delivery order.
- Database tables built by Alembic migrations ([Database migrations](#database-migrations-alembic)). `db/seed.py` adds an optional sample product catalog on a local database.
- CI/CD with GitHub Actions: Vercel + Render + Neon, deployed on merge to `main`.

**Still dummy data or missing:** the Dashboard, Settings (Save stores nothing) and the AI agents on the Agents page; AI drafts for human agents; Telegram. The AI can't run on Render yet, because Hermes is installed by hand and isn't a project dependency. Nothing is on Render yet.

**Meta channels (Facebook, Instagram, Messenger):** a beginner's setup guide, from a new Gmail account to fully tested webhooks, is in [Meta channels setup guide](#meta-channels-setup-guide-facebook-instagram-messenger) at the end of this README.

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
│   ├── main.py          app, CORS, /health
│   ├── core/            config (settings from .env), security, exceptions
│   ├── db/              engine/session (database.py), models.py (every table), seed.py (local sample catalog)
│   ├── migrations/      Alembic: env.py and versions/ (one file per table change)
│   ├── modules/         one folder per feature: models, schemas, service, router
│   ├── integrations/    AI agent and channels (whatsapp, instagram, facebook, telegram); WhatsApp, Instagram and Facebook work, the rest are placeholders
│   ├── scripts/         simulate_webhook.py: pretend Meta events for local testing
│   └── tests/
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
cp -n .env.example .env       # first time only; -n never overwrites an existing .env
uv sync                       # installs dependencies into backend/.venv
uv run alembic upgrade head   # creates the tables; run it again after pulling new migrations
uv run python -m modules.agents.create_admin "Your Name" you@example.com   # your login; asks for a password
uv run python -m db.seed      # optional: 4 categories and 14 sample products (no customers or logins)
uv run python main.py         # http://localhost:8000, API docs at /docs (only with DEBUG=True)
```
With uv you don't activate the venv; `uv run` uses `backend/.venv` automatically.

The backend needs a `SECRET_KEY` in `.env` (at least 32 characters; it signs the login cookies). `.env.example` shows how to generate one. There are no demo logins: `create_admin` makes yours, locally and on Neon (see [The production database](#the-production-database-neon)). To try the Agent role, invite an agent on the Agents page and open the copied link in a private window.

**Customers, conversations and orders come only from channels, even locally.** The seed never adds them. To get some:
- **Simulate a channel message** (no Meta or internet needed). Start the backend with `META_APP_SECRET=local-test uv run python main.py`, then run `META_APP_SECRET=local-test uv run python -m scripts.simulate_webhook messenger-dm --text "Is the hoodie in stock?"`. Add `--user someone-else` for another customer, or use `instagram-dm` for Instagram.
- **The Test Customer** in the Agent Console: you type as the customer and the AI answers. Needs the AI set up (see [Run everything locally](#run-everything-locally-ai-replies--meta-dms)). Orders appear when the AI completes a checkout.
- **Real DMs** to the Page through the tunnel ([Step 15](#step-15--run-a-public-test-webhook-receiver-on-your-computer-free)).
- An order for an existing customer can also be made with `POST /api/orders` in `/docs` (with `DEBUG=True`); the frontend has no "create order" button.

Backend tests use their own `omnishop_test` database on the same Postgres, created automatically, so they never touch your data: `cd backend && uv run pytest tests`.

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
cd backend && uv run pytest tests
```

## Run everything locally (AI replies + Meta DMs)

The steps above plus the AI agent and Meta, so a real DM gets an AI reply.

**1. Prerequisites**
- Docker, [uv](https://docs.astral.sh/uv/), Node 20.19+ (the team uses 24).
- A free [OpenRouter key](https://openrouter.ai/keys).
- The Hermes agent runtime installed where the backend runs: see [backend/integrations/ai_agent/DEPLOYMENT.md](backend/integrations/ai_agent/DEPLOYMENT.md). ⚠️ `backend/vendor/` is gitignored and `uv sync` doesn't install Hermes, so without that step every AI call answers **503**. (Questions such as "What do you sell?" or about payment are answered by built-in rules and still work.)
- A Meta app, Page and Instagram account: follow the [Meta channels setup guide](#meta-channels-setup-guide-facebook-instagram-messenger) below.

**2. Environment variables** (`backend/.env`, copied from `.env.example`; never commit real values)

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection; the example matches `docker compose`. |
| `API_PREFIX` | Where routes live; keep `/api` (Vite proxies it). |
| `DEBUG` | `True` shows `/docs` locally. |
| `ALLOWED_ORIGINS` | Frontend origins allowed by CORS, comma-separated. |
| `SECRET_KEY` | Signs login cookies; 32+ random characters. |
| `COOKIE_SECURE` | `False` for local `http://`. |
| `OPENROUTER_API_KEY` | The AI's model provider key. Empty = AI answers 503. |
| `HERMES_HOME` | Private folder with Hermes' `config.yaml` (see DEPLOYMENT.md). |
| `OMNISHOP_MODEL` | Optional fixed model; empty = `openrouter/free`. |
| `META_APP_SECRET` | Checks the `X-Hub-Signature-256` of Messenger/Instagram webhooks. |
| `META_VERIFY_TOKEN` | Any text you choose; Meta echoes it when you save the Callback URL. |
| `FACEBOOK_PAGE_ACCESS_TOKEN` | Page token: sends Messenger/Instagram replies and reads names. |
| `WHATSAPP_*` | WhatsApp is receive-only; leave empty unless you test it. |

The frontend needs no env vars: Vite proxies `/api` to `localhost:8000`.

**3. Start, in order**
```bash
docker compose up -d                                   # 1. Postgres (repo root)
```
```bash
cd backend && uv sync && uv run alembic upgrade head && uv run python main.py   # 2. backend
```
```bash
cd frontend && npm install && npm run dev             # 3. frontend
```
Open http://localhost:5173 (log in), http://localhost:8000/health and http://localhost:8000/docs.

**4. Meta tunnel**: start it as in [15d](#15d-start-the-tunnel-in-a-second-terminal-window) (`ngrok http 8000 --traffic-policy-file ~/omnishop-ngrok-policy.yml`, or the [Cloudflare fallback](#15f-only-if-meta-rejects-the-ngrok-address) `cloudflared tunnel --url http://localhost:8000`). Then in the Meta dashboard:
- Callback URLs: `https://<tunnel>/api/webhooks/facebook` and `https://<tunnel>/api/webhooks/instagram`, with your `META_VERIFY_TOKEN`.
- Subscribe to **`messages`** (Steps [16](#step-16--connect-the-page-webhooks-messenger-and-facebook-comments)–[17](#step-17--connect-the-instagram-webhooks-dms-and-comments)).
- ngrok's free domain stays the same across restarts. A Cloudflare quick tunnel gets a **new URL every restart**, so you must save the Callback URLs again each time.

**5. How to test**
1. **AI Assistant** (pinned at the top of the Agent Console inbox, admins only): ask "Which products are low on stock?"; follow-ups carry the chat history.
2. **Test Customer** (pinned below it): what you type is saved as the *customer's* message, and the AI answers in the thread within a few seconds. Its chat starts in Auto-Send.
3. **Real DM**: message the Page from a tester account. The conversation appears in the inbox. Switch it to **Auto-Send** in the header. The AI answers only in Auto-Send, never when paused, closed, in Review First or on a comment. Your next DM gets an AI reply on Messenger/Instagram.
   Without Meta: `META_APP_SECRET=local-test uv run python -m scripts.simulate_webhook messenger-dm` (backend started with the same secret).

**6. Troubleshooting**
- **403 on verify**: the token in the dashboard isn't exactly `META_VERIFY_TOKEN`, or the backend wasn't restarted after editing `.env`.
- **403 "Wrong signature" on POST**: `META_APP_SECRET` isn't this app's secret (App settings → Basic), or something re-encoded the body.
- **No AI reply**: the conversation is paused, closed or not in Auto-Send, or the AI isn't configured (no `OPENROUTER_API_KEY`/`HERMES_HOME`, Hermes not installed). The backend log says `Auto-reply skipped for conversation N: …` with the reason.
- **Nothing arrives**: the tunnel stopped or its URL changed. Restart it, update the Callback URLs, then check [M4 — Troubleshooting](#m4--troubleshooting).

## Database

`DATABASE_URL` can be any Postgres URL. `postgres://` and `postgresql://` URLs from hosting providers are switched to the `psycopg` (v3) driver automatically. SQLAlchemy is still used as the ORM; Postgres only replaced SQLite as the database.

### Database migrations (Alembic)

Every table and column comes from the migrations in `backend/migrations/versions/`, applied in order by [Alembic](https://alembic.sqlalchemy.org/). The app never creates tables itself. The database records which migrations it has (in the `alembic_version` table), so `alembic upgrade head` only applies the missing ones.

All commands run from `backend/`.

**Change the tables** (add a model, a column, an index...):
```bash
# 1. Edit the model in modules/<area>/models.py. A model in a new file must also be imported in db/models.py.
uv run alembic revision --autogenerate -m "add store settings"   # 2. writes migrations/versions/<date>_<id>_add_store_settings.py
uv run alembic upgrade head                                      # 3. apply it to your local database
uv run pytest tests                                              # 4. includes tests/test_migrations.py
```
- **Always read the new file before committing it.** Autogenerate guesses: it sees a renamed column as "drop + add" (which deletes the data), and it doesn't notice every change. Fix it by hand, e.g. with `op.alter_column(..., new_column_name=...)`.
- Adding a required (`nullable=False`) column to a table that has rows needs a default for the existing rows: give the column a `server_default`, or add it as nullable, fill it, then make it required in a second step.
- Commit the model change and its migration together. CI fails (`alembic check` and `tests/test_migrations.py`) if a model changed without a migration.
- Never edit a migration that has already been deployed to Neon; add a new one instead.

**Other commands:**
```bash
uv run alembic current        # which migration this database is on
uv run alembic history        # every migration, newest first
uv run alembic downgrade -1   # undo the last migration (local only; it can delete data)
uv run alembic check          # does any model differ from the migrations?
```

**Reset your local database** (deletes everything in it, then rebuilds the tables; then create your admin again):
```bash
docker compose exec db psql -U omnishop -d omnishop -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public AUTHORIZATION omnishop;"
cd backend
uv run alembic upgrade head
uv run python -m modules.agents.create_admin "Your Name" you@example.com
uv run python -m db.seed      # optional sample catalog; local databases only
```

### The production database (Neon)

- **Migrations run by themselves:** the last step of Render's build (`render.yaml`) is `alembic upgrade head`, once per deploy. If a migration fails, the deploy fails and the previous version keeps running. (Render's pre-deploy command would be the usual place, but it's only on paid plans.)
- **The first admin:** Neon starts empty. Create your admin once, from your own computer:
  ```bash
  cd backend
  DATABASE_URL="<Neon connection string>" uv run python -m modules.agents.create_admin "Full Name" email@example.com
  ```
  Everyone else is invited from the Agents page.
- **No sample data on Neon:** `db.seed` refuses to run on anything but a local database. Add real products on the Products page.
- To apply migrations by hand (e.g. before the first deploy): `DATABASE_URL="<Neon connection string>" uv run alembic upgrade head`.
- Get the string in **Neon → your project → Connect**, with **Connection pooling off** (no `-pooler` in the host). It's the same value as `DATABASE_URL` in Render. **Keep the double quotes**: the string contains `?` and `&`. The commands read the other settings from `backend/.env`; without a `.env`, add `ALLOWED_ORIGINS=x SECRET_KEY=<32+ characters>` before `uv run`.
- Never commit the connection string or paste it anywhere public; it contains the database password.

| Error | Fix |
|---|---|
| `password authentication failed` | The string was copied incompletely; copy it again |
| `zsh: no matches found` / `parse error` | The double quotes are missing |
| `could not translate host name` | Check your internet connection or the string |
| `The database has no tables yet` | Run `uv run alembic upgrade head` first |

## Deployment (CI/CD)

Everything deploys through GitHub Actions. Vercel's Git deploys and Render's auto-deploy are both turned off.

| When you... | What happens |
|---|---|
| Open a pull request | **CI** (`ci.yml`): frontend lint and build; backend `uv sync --locked`, pytest, `alembic upgrade head` + `alembic check` (fails if a model changed without a migration), and a smoke test against a real Postgres 17: creates an admin with `create_admin --password-stdin` (a random password per run), adds the sample catalog (expects 14 products), then sends one simulated Messenger DM and expects 1 conversation and 1 customer |
| Merge to `main` | **Deploy** (`deploy.yml`): CI first, then **only the apps that changed**, backend (Render) before frontend (Vercel), then checks against the live site |
| Want to redeploy with no code change | **Actions → Deploy → Run workflow** (deploys both). It deploys **the branch you pick there**, so choose `main`. |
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
| `DATABASE_URL` (Neon), `ALLOWED_ORIGINS` (Vercel URL), `SECRET_KEY` (Render generates it) | Render → omnishop-api → Environment |
| `META_APP_SECRET`, `META_VERIFY_TOKEN`, `FACEBOOK_PAGE_ACCESS_TOKEN` | Same place, before the webhook code is deployed ([Step 20](#step-20--prepare-render-vercel-and-neon-for-the-implementation)) |
| `RENDER_API_KEY`, `VERCEL_TOKEN` | GitHub → Settings → Environments → `production` → **secrets** |
| `RENDER_SERVICE_ID`, `BACKEND_URL`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `FRONTEND_URL` | Same environment → **variables** (not secrets; the workflow reads them as `vars.`) |

If you add a new backend environment variable, add it in Render yourself and list it in `render.yaml`.

### Hosting notes
- Everything is on free tiers. Render's free service **sleeps after about 15 minutes idle**, so the first request takes about a minute. Open the site a minute before a demo.
- Don't create a Render database. Render's free Postgres is deleted after about 30 days, which is why the database is on Neon.
- Neon and Render are both in **AWS US West 2 (Oregon)**.
- Versions: Node **24.x** (also set in Vercel's project settings), Python **3.12**, Postgres **17**, Vercel CLI **65.17.0**.
- The Vercel project's Root Directory is `frontend`, so `deploy.yml` runs the Vercel CLI from the repo root.

## Decisions and gotchas

- **Created with** `npm create vite@latest frontend` (React → TypeScript → ESLint). The install failed with `ERESOLVE` because the template pins TypeScript 7, which `typescript-eslint` 8 doesn't support. TypeScript is pinned to `~6.0.3`, and Dependabot is set to skip TypeScript 7 and `@types/node` 26 for now.
- **Styling:** Bootstrap was tried and removed. The app uses Tailwind CSS v4 through `@tailwindcss/vite`. shadcn/ui was discussed but isn't installed.
- **One `.gitignore` per app** (`frontend/`, `backend/`), plus a root one for shared entries such as `.vercel`.
- **Same origin in production:** the browser only talks to Vercel, and `vercel.json` forwards `/api/*` to Render, so the frontend's relative `/api` calls work unchanged.
- **VS Code Python interpreter:** select `backend/.venv/bin/python`.

## Meta channels setup guide (Facebook, Instagram, Messenger)

This guide takes you from **a brand-new Gmail account** to a fully configured and tested Meta setup for OmniShop's three Meta channels:

| Channel | What OmniShop does with it |
|---|---|
| **Messenger** | Private messages sent to the shop's Facebook Page |
| **Instagram** | Direct messages (DMs) and comments on the shop's Instagram posts |
| **Facebook** | Comments on the shop's Facebook Page posts |

When you finish, every account, asset, permission, token and webhook is in place and tested. Following it changes no code; the code it uses is described in [M1](#m1--what-the-code-already-does-and-what-it-doesnt).

Researched on **18 December 2026** from Meta's official developer documentation, linked at each step. The tunnel choice and Steps 14–17 were rechecked on 19 December 2026.

### How to read this guide

- ✅ **Confirmed:** stated in Meta's official docs, linked next to it.
- ⚠️ **Not confirmed:** Meta's docs don't say, or contradict each other. The guide tells you how to check it yourself.
- 🖱️ **Screen path:** Meta's help-center pages for Facebook and Instagram couldn't be read during research. Menu names marked 🖱️ come from the apps' usual layout and may be worded slightly differently on your screen. Each one is followed by a check (usually an API call) that proves the step worked, whatever the menu was called.
- **Expected result** says what you should see. **Check** says how to prove the step worked.

### Contents

- [M0 — Before you start](#m0--before-you-start)
- [M1 — What the code already does, and what it doesn't](#m1--what-the-code-already-does-and-what-it-doesnt)
- [M2 — How everything fits together](#m2--how-everything-fits-together)
- Setup steps
  - [Step 1 — Prepare the Gmail account](#step-1--prepare-the-gmail-account)
  - [Step 2 — Create the Facebook account](#step-2--create-the-facebook-account)
  - [Step 3 — Register as a Meta developer](#step-3--register-as-a-meta-developer)
  - [Step 4 — Create the Facebook Page](#step-4--create-the-facebook-page)
  - [Step 5 — Create the shop's Instagram account](#step-5--create-the-shops-instagram-account)
  - [Step 6 — Turn the Instagram account into a professional account](#step-6--turn-the-instagram-account-into-a-professional-account)
  - [Step 7 — Link the Instagram account to the Facebook Page](#step-7--link-the-instagram-account-to-the-facebook-page)
  - [Step 8 — Allow apps to access Instagram messages](#step-8--allow-apps-to-access-instagram-messages)
  - [Step 9 — Create the Meta app](#step-9--create-the-meta-app)
  - [Step 10 — Fill in the app's basic settings](#step-10--fill-in-the-apps-basic-settings)
  - [Step 11 — Add the permissions](#step-11--add-the-permissions)
  - [Step 12 — Set up the test customers (testers)](#step-12--set-up-the-test-customers-testers)
  - [Step 13 — Get a token and check every ID with the Graph API Explorer](#step-13--get-a-token-and-check-every-id-with-the-graph-api-explorer)
  - [Step 14 — Make a Page token that doesn't expire](#step-14--make-a-page-token-that-doesnt-expire)
  - [Step 15 — Run a public test webhook receiver on your computer (free)](#step-15--run-a-public-test-webhook-receiver-on-your-computer-free)
  - [Step 16 — Connect the Page webhooks (Messenger and Facebook comments)](#step-16--connect-the-page-webhooks-messenger-and-facebook-comments)
  - [Step 17 — Connect the Instagram webhooks (DMs and comments)](#step-17--connect-the-instagram-webhooks-dms-and-comments)
  - [Step 18 — Test all four events](#step-18--test-all-four-events)
  - [Step 19 — Publish the app, only if webhooks don't arrive](#step-19--publish-the-app-only-if-webhooks-dont-arrive)
  - [Step 20 — Prepare Render, Vercel and Neon for the implementation](#step-20--prepare-render-vercel-and-neon-for-the-implementation)
- [M3 — Final checklist](#m3--final-checklist)
- [Postponed: comments and publishing](#postponed-comments-and-publishing)
- [Turn off, turn on and recover](#turn-off-turn-on-and-recover)
- [M4 — Troubleshooting](#m4--troubleshooting)
- [M5 — Costs, restrictions and approvals](#m5--costs-restrictions-and-approvals)
- [M6 — Implementation notes (for the next phase)](#m6--implementation-notes-for-the-next-phase)
- [M7 — Official references](#m7--official-references)

---

### M0 — Before you start

#### What you need

| Item | Why |
|---|---|
| The new Gmail account | Sign-up email for the Facebook account, the Instagram account and the Meta app's contact email |
| **A mobile phone number** that can receive SMS | ✅ Meta developer registration sends a confirmation code "to the phone number and email address that you provide" ([register](https://developers.facebook.com/documentation/development/register)) |
| The Instagram app on a phone | Some Instagram settings (Step 8) are only documented for the app |
| **A second real person**, such as a teammate, with their own Facebook account | Plays the customer on **Messenger** and **Facebook comments**. See the warning below. |
| This repo on your Mac, on the `fs-imp` branch, with Docker, uv and Homebrew installed | Step 15 runs the backend locally to receive test webhooks |
| About 3–4 hours | Most of it is waiting for codes and accepting invites |

#### ⚠️ Facebook allows one personal account per person

Facebook's [Terms](https://www.facebook.com/terms) say to create only one account, your own. Second accounts are a common reason Facebook disables accounts, and a disabled account takes its Page and Meta app down with it. So:

- **If you don't have a Facebook account yet,** create it with the new Gmail (Step 2). This guide assumes that case.
- **If you already have a personal Facebook account,** consider using it instead of creating a new one: skip Step 2 and use your existing account as the owner from Step 3 on. You can still use the new Gmail for the Instagram account and as the app's contact email.
- **Never create a fake Facebook account to act as a customer.** The test customer for Messenger and Facebook comments must be a real second person. Instagram is different: one person may have several Instagram accounts, so you can play the Instagram customer yourself (Step 12).

#### Names to use

Write these down; later steps refer to them.

| Asset | Name to use | Notes |
|---|---|---|
| Facebook account | **Your real name** | Facebook requires the name you use in everyday life ([name policy](https://www.facebook.com/help/112146705538576)) |
| Facebook Page | **OmniShop Capstone Store** | Page names don't have to be unique |
| Instagram business account (the shop) | Username **`omnishop.capstone`**, or add numbers if taken, such as `omnishop.capstone26` | Must be unique. Note the exact username you got. |
| Instagram customer account (for testing) | Username like **`omnishop.tester`** + numbers | Created in Step 12 |
| Meta app | **OmniShop Channels** | ⚠️ Meta usually rejects app names that contain its brand names (Facebook, Instagram, Messenger, Meta, WhatsApp, FB, IG). Avoid them. |
| Webhook verify token | A random string you generate in Step 15 | Any text; you paste the same value in two places |

#### Where to keep the values you collect

You'll collect IDs (not secret) and secrets. Keep both in a password manager or a private note. **Never commit secrets to git or paste them into chat, screenshots or public places.**

| Value | Secret? | Found in |
|---|---|---|
| App ID | No | Step 9 |
| App Secret | **Yes** | Step 10 |
| Page ID | No | Step 13 |
| Instagram business account ID | No | Step 13 |
| Long-lived Page access token | **Yes** | Step 14 |
| Webhook verify token | **Yes** | Step 15 |

---

### M1 — What the code already does, and what it doesn't

This work is on the `fs-imp` branch, not on `main`, so it is **not deployed to Render** yet. That's why Step 15 tests webhooks on your own computer.

| Piece | File | Status |
|---|---|---|
| Webhook verification (GET) for `/api/webhooks/facebook` and `/api/webhooks/instagram` | [webhooks.py](backend/modules/conversations/webhooks.py) | ✔ Compares `hub.verify_token` with `META_VERIFY_TOKEN` and echoes `hub.challenge` |
| Signature check on every POST | [webhooks.py](backend/modules/conversations/webhooks.py), [whatsapp.py](backend/integrations/channels/whatsapp.py) | ✔ Checks `X-Hub-Signature-256` with `META_APP_SECRET` |
| Messenger DMs and Instagram DMs: receive | `save_events` in [webhooks.py](backend/modules/conversations/webhooks.py) | ✔ Reads `entry[].messaging[]` and saves the customer, conversation and message. Skips echoes, deleted messages and repeats. Tested with real events on 19 December 2026. |
| Replying from the Agent Console | `send_message` in [router.py](backend/modules/conversations/router.py), [facebook.py](backend/integrations/channels/facebook.py), [instagram.py](backend/integrations/channels/instagram.py) | ✔ `POST /me/messages` with the Page token. Tested with real Messenger and Instagram replies on 19 December 2026. |
| **Facebook comments and Instagram comments** | `save_comment_event` in [webhooks.py](backend/modules/conversations/webhooks.py), `CommentThread` in [models.py](backend/modules/conversations/models.py) | ✔ New comments open a conversation labelled **Comment** in the Agent Console, and the reply is posted publicly under the comment. Edits and deletions are ignored. Tested with simulated events only. |
| Settings → Channels page | [constants.ts](frontend/src/pages/Settings/constants.ts) | ✘ Not connected to the backend. The backend reads tokens only from environment variables. |

**Two Meta apps, two sets of settings:** this guide's app uses `META_APP_SECRET` and `META_VERIFY_TOKEN`. WhatsApp's test number is in a different Meta app and uses `WHATSAPP_APP_SECRET` and `WHATSAPP_VERIFY_TOKEN`.

**Testing without Meta:** [simulate_webhook.py](backend/scripts/simulate_webhook.py) sends signed pretend events through the same routes and signature check as real ones. Use a throwaway secret in both Terminal windows, from `backend/`:

```bash
META_APP_SECRET=local-test uv run python main.py
```

```bash
META_APP_SECRET=local-test uv run python -m scripts.simulate_webhook facebook-comment --text "Nice shop!"
```

The other events are `messenger-dm`, `instagram-dm` and `instagram-comment`. Don't reply to simulated customers while your real Page token is set: the request goes to Meta, which should refuse it because that customer doesn't exist.

---

### M2 — How everything fits together

```
 Your Facebook account (Gmail)  ── is admin of ──►  Facebook Page "OmniShop Capstone Store"
          │                                                │
          │ owns                                            │ linked to
          ▼                                                ▼
 Meta app "OmniShop Channels"                 Instagram professional account (public)
 (Development mode, no business portfolio)
          │
          │  one long-lived Page access token works for the Page AND the linked Instagram account
          ▼
 Webhooks (Meta → your server)
   Page object       fields: messages, feed      → /api/webhooks/facebook
   Instagram object  fields: messages, comments  → /api/webhooks/instagram

 Testing (this guide):  Meta → ngrok (webhook paths only) → backend on your Mac → local Docker Postgres
 Production (later):    Meta → Render (omnishop-api) → Neon;  Vercel serves the Agent Console
```

- **One Meta app** holds everything: Messenger, Instagram and Page comments.
- **Instagram goes through the Facebook Page.** This is Meta's "Instagram API with Facebook Login" setup, and it's what the existing code uses. ✅ It needs "an Instagram Business or Creator account linked to a Facebook Page" ([Instagram messaging: get started](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/get-started)).
- **Why not the other Instagram setups:**
  - "Instagram API with Instagram Login" needs a separate Instagram token that must be refreshed every 60 days, and different endpoints.
  - "Unified Login" ✅ needs a business portfolio ([Instagram overview](https://developers.facebook.com/docs/instagram-platform/overview)).

---

### Step 1 — Prepare the Gmail account

1. Sign in to the new Gmail account at https://mail.google.com.
2. Recommended: turn on 2-Step Verification at https://myaccount.google.com/security, so the email that controls your Meta accounts is protected.
3. Keep the Gmail tab open; Facebook and Meta send codes here.

**Expected result:** you can receive email at the new address.

---

### Step 2 — Create the Facebook account

Skip this step if you're using an existing personal Facebook account (see [M0](#m0--before-you-start)).

1. Go to https://www.facebook.com/r.php.
2. Fill in:
   - **First name / Surname:** your real name.
   - **Date of birth** and **gender**: your real details. You must be at least 13.
   - **Mobile number or email address:** the new Gmail address.
   - **New password:** a strong, unique password. Store it in your password manager.
3. Click **Sign Up**.
4. Facebook emails a confirmation code to the Gmail address. Enter it on the screen Facebook shows.
5. Recommended, to look like a normal account and lower the chance of restrictions:
   - Add a profile photo.
   - Add your phone number in 🖱️ **Settings & privacy → Settings → Accounts Center → Personal details → Contact info**.
   - Turn on two-factor authentication in 🖱️ **Accounts Center → Password and security**.

**Expected result:** you're logged in to Facebook and your email shows as confirmed.

**Check:** open https://www.facebook.com/me. Your profile opens with your name.

---

### Step 3 — Register as a Meta developer

✅ Source: [Register as a Meta developer](https://developers.facebook.com/documentation/development/register)

1. While logged in to Facebook, go to https://developers.facebook.com/async/registration.
2. **Agree to the terms:** click **Next** to accept the Meta Platform Terms and Developer Policies.
3. **Verify your account:** enter your **phone number** and the **Gmail address**. Meta sends a confirmation code to each; enter both codes.
4. **Occupation:** choose **Student** if offered, otherwise the closest option, such as Developer.
5. Finish. You land on the developer site.

**Expected result:** https://developers.facebook.com/apps opens and shows **Create app** (no apps yet).

**Note:** ✅ you can hold a developer or admin role on at most **15 apps** not connected to a verified business ([create an Instagram app](https://developers.facebook.com/documentation/instagram-platform/create-an-instagram-app)). This project needs only one.

---

### Step 4 — Create the Facebook Page

🖱️ Path from Facebook's help article on creating a Page ([help page](https://www.facebook.com/help/104002523024878)).

1. On facebook.com, open the left menu and click **Pages**, or go to https://www.facebook.com/pages/create.
2. Click **Create new Page** or **Create Page**. If asked, choose **Public Page** → **Next** → **Get started**.
3. Fill in:
   - **Page name:** `OmniShop Capstone Store`
   - **Category:** type `Shopping & retail` and pick it (or the closest match, such as *Clothing store*).
   - **Bio (optional):** `Student capstone project: a demo online shop. Not a real store.`
4. Click **Create Page**.
5. The next screens ask for contact info, hours, a profile picture, a cover photo, WhatsApp and inviting friends. Add a simple profile picture, then click **Next** / **Skip** through the rest and **Done**.
6. **Create one post on the Page**, for example "Welcome to OmniShop Capstone Store". Step 18 comments on it.

**Expected result:** the Page exists and you're its admin. Facebook lets you **switch into the Page profile**: 🖱️ click your profile picture (top right) and choose the Page.

**Check:** you'll get the Page ID from the API in Step 13. Alternatively, 🖱️ switch into the Page and open **About → Page transparency**, where the Page ID is shown.

**Why being admin matters:** ✅ an admin "is able to perform all tasks" on the Page ([Pages overview](https://developers.facebook.com/docs/pages/overview)). The token needs the **MESSAGING** task for Messenger and the **MODERATE** task for comments and Instagram DMs ([Messenger webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks), [Instagram messaging: get started](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/get-started)).

---

### Step 5 — Create the shop's Instagram account

This is the **shop's** Instagram account, the one customers message.

1. In the Instagram app (or at https://www.instagram.com/accounts/emailsignup/), choose **Sign up** with an email.
2. Use the **new Gmail address**, a strong password, and the username from [M0](#m0--before-you-start) (`omnishop.capstone` or a variant).
3. Enter the confirmation code Instagram emails you.
4. Add a profile photo and **make one post**, such as a product photo. Step 18 comments on it.

**Expected result:** the account exists and you're logged in.

---

### Step 6 — Turn the Instagram account into a professional account

✅ **Why:** every Instagram API setup needs a professional (Business or Creator) account. Meta's Facebook Login setup "cannot access Instagram consumer accounts" ([Instagram API with Facebook Login](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login)).

1. 🖱️ In the Instagram app, open your profile → menu (☰) → **Settings and activity** → **Account type and tools** → **Switch to professional account**.
2. Choose a category: **Shopping & retail** (or the closest).
3. When asked **Creator** or **Business**, choose **Business**.
4. Skip optional steps such as contact details and connecting Facebook. You'll link the Page in Step 7.
5. **Keep the account public.** 🖱️ In **Settings and activity → Account privacy**, **Private account** must be **off**.
   - ✅ "Private accounts do not receive comment or mention notifications" ([webhook setup](https://developers.facebook.com/documentation/instagram-platform/webhooks/setup)). Business accounts are normally public anyway.

**Expected result:** your profile shows a **Professional dashboard** and the category under the name.

---

### Step 7 — Link the Instagram account to the Facebook Page

✅ **Why:** the Instagram messaging setup requires "A Facebook Page connected to that account" ([Instagram messaging: get started](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/get-started)).

**Recommended path, from Facebook on a computer:**
1. On facebook.com, 🖱️ switch into the Page **OmniShop Capstone Store** (profile picture → the Page).
2. 🖱️ Open **Settings & privacy → Settings → Linked accounts** (sometimes under **Professional dashboard → Linked accounts**).
3. Choose **Instagram** → **Connect account**.
4. Log in to the **shop's** Instagram account (`omnishop.capstone…`) when asked.
5. If you're asked whether to **allow access to Instagram messages** (so they appear in the Page's inbox), **allow** it.
6. Confirm.

**Alternative path:** 🖱️ Meta Business Suite at https://business.facebook.com → **Settings → Instagram accounts → Connect**.

- If this path asks you to create a **business portfolio**, go back and use the Facebook path above; a portfolio isn't needed.

**Expected result:** the Page's Linked accounts screen shows the Instagram account as connected.

**Check (definitive):** Step 13 runs `GET /{page-id}?fields=instagram_business_account`. If the link worked, it returns the Instagram account's ID.

---

### Step 8 — Allow apps to access Instagram messages

✅ Meta: "Instagram professional accounts will need to enable the connected tools toggle under message controls settings" ([Instagram messaging: get started](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/get-started)).

1. In the **Instagram app on your phone**, logged in as the **shop's** account:
2. Go to **Settings → Messages and story replies → Message controls → Connected tools**.
   - This is the path Meta's developer docs give. The current app may label the first item **Settings and activity**.
3. Turn on **Allow access to messages**.

**Expected result:** the toggle is on.

**If you skip this:** Instagram DMs won't reach the app, even with every permission granted.

---

### Step 9 — Create the Meta app

✅ Source: [Create an app](https://developers.facebook.com/docs/development/create-an-app)

1. Go to https://developers.facebook.com/apps/creation/ (or https://developers.facebook.com/apps → **Create app**).
2. **App details**
   - **App name:** `OmniShop Channels`
   - **App contact email:** the new Gmail address
   - Click **Next**.
3. **Use cases.** Select the following. ✅ Meta greys out use cases that can't be combined with what you've already picked, and "Use cases cannot be removed" later.
   1. **Engage with customers on Messenger from Meta** (required: Messenger) — ✅ [Messenger use case](https://developers.facebook.com/docs/development/create-an-app/messenger-use-case)
   2. **Manage messaging and content on Instagram** (Instagram DMs and comments) — ✅ [Instagram use case](https://developers.facebook.com/docs/development/create-an-app/instagram-use-case)
   3. **Manage everything on your Page** (Facebook comments; adds `pages_manage_engagement`) — ✅ [Create an app](https://developers.facebook.com/docs/development/create-an-app)

   ⚠️ **Whether these three can be combined isn't documented.** Meta's compatibility table didn't load during research.
   - If 2 or 3 is greyed out after picking 1, continue with what's selectable. Step 11 explains the fallback.
   - **Never** pick "Authenticate and request data from users with Facebook Login". ✅ Meta names it as incompatible with Page use cases.
   - **Don't** pick "Create an app without a use case". ✅ It gives an app with no permissions or products.

   Click **Next**.
4. **Business:** choose **I don't want to connect a business portfolio yet.** → **Next**.
   - ✅ A portfolio is required only "If your app will access data that you don't own or manage". You own the Page and the Instagram account.
5. **Requirements:** read it and click **Next**.
6. **Overview:** check the name and use cases, then click **Go to dashboard**. If asked for your Facebook password, enter it; that's Meta's own security check.

**Expected result:** the **App Dashboard** opens. ✅ The left menu has **Use cases**, **App settings** (Basic / Advanced), **App roles**, **Testing**, **Review** and **Publish** ([App Dashboard](https://developers.facebook.com/docs/development/create-an-app/app-dashboard)). The **App ID** is shown at the top.

**Check:** the app appears at https://developers.facebook.com/apps. Write down the **App ID**.

**App mode:** ✅ "All newly created apps start out in Development mode" ([app modes](https://developers.facebook.com/docs/development/build-and-test/app-modes)). Leave it that way for now.

---

### Step 10 — Fill in the app's basic settings

✅ Source: [Basic settings](https://developers.facebook.com/docs/development/create-an-app/app-dashboard/basic-settings)

These fields are only **required to publish** the app (Step 19). Filling them in now costs nothing and saves time if Step 19 turns out to be needed.

#### 10a. Write a privacy policy and terms page (free, no code)

Meta needs a **Privacy Policy URL**, a **Terms of Service URL** and a **data deletion instructions URL** before an app can be published. ✅ The deletion URL "may be the relevant section in the application's Privacy Policy" ([Basic settings](https://developers.facebook.com/docs/development/create-an-app/app-dashboard/basic-settings), [data deletion](https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback)). One public document covers all three:

1. In Google Docs (https://docs.google.com, signed in with the new Gmail), create a document called **OmniShop Capstone – Privacy Policy and Terms** with three headings:
   - **Privacy Policy:** OmniShop is a university capstone project. It receives messages and comments sent to the OmniShop Capstone Store Facebook Page and Instagram account, stores them to show to the project team, and doesn't share or sell them.
   - **Terms of Service:** a demo project, not a real shop. No purchases are processed.
   - **Data Deletion:** how to ask for deletion, for example email the Gmail address and the data is deleted within 30 days.
2. Click **File → Share → Publish to web → Publish**, and copy the link. It looks like `https://docs.google.com/document/d/e/…/pub`.

⚠️ Meta's docs don't say which hosts they accept. A published Google Doc is a public HTTPS page, but if Meta rejects it, host the same text later as a page on your Vercel site.

#### 10b. Fill in the fields

1. Go to the App Dashboard → **App settings → Basic**.
2. Fill in:

   | Field | Value |
   |---|---|
   | Display name | `OmniShop Channels` |
   | App domains | leave empty |
   | Contact email | the new Gmail |
   | Privacy Policy URL | the published Google Doc link |
   | Terms of Service URL | the same link |
   | User data deletion | choose **Data deletion instructions URL** and paste the same link |
   | App icon | a 1024×1024 PNG with plain letters such as "OS" and no Meta logos. ✅ "between 512 x 512 and 1024 x 1024 pixels", under 5 MB ([Messenger use case](https://developers.facebook.com/docs/development/create-an-app/messenger-use-case)). |
   | Category | the closest business option, such as **Business and pages** or **Shopping** |
   | App purpose | **Yourself or your own business** |

3. **App Secret:** next to **App secret**, click **Show**, enter your Facebook password, and copy it to your password manager.
   - This is the key that signs every webhook Meta sends you.
   - Never put it in git, the frontend or a URL you share.
4. Click **Save changes** at the bottom.

**Expected result:** the page saves without red errors.

**Check:** reload the page; the values are still there.

---

### Step 11 — Add the permissions

**Background:**
- ✅ In Development mode, the app can use any permission, but only for people with a role on the app. "Apps in Development Mode can request any Permission from any app User who has a Role on the app" ([Pages overview](https://developers.facebook.com/docs/pages/overview)).
- ✅ This is called **Standard Access**, and "All Business, Consumer, and Gaming apps are automatically approved for Standard Access for all permissions and features" ([access levels](https://developers.facebook.com/docs/graph-api/overview/access-levels)).
- **So no App Review is needed.** You only add the permissions to the use cases.

✅ **How:** App Dashboard → **Use cases** → next to a use case, click **Customize** → **Permissions and features** → click **Add** next to each permission ([Messenger use case](https://developers.facebook.com/docs/development/create-an-app/messenger-use-case)). Required permissions are already there and can't be removed.

| Use case | Permissions that must end up **Added** | Needed for |
|---|---|---|
| **Engage with customers on Messenger from Meta** | Required, already there: `pages_messaging`, `pages_manage_metadata`, `pages_show_list`, `business_management`, `public_profile`. **Add:** `pages_read_engagement`, `instagram_basic`, `instagram_manage_messages`. | Messenger DMs, customer names, Instagram DMs |
| **Manage messaging and content on Instagram**, under its **API setup with Facebook login** part | `instagram_basic`, `instagram_manage_messages`, **`instagram_manage_comments`**, `pages_show_list`, `pages_read_engagement` | Instagram DMs and comments |
| **Manage everything on your Page** | `pages_manage_engagement` (added by default), `pages_show_list`, **add** `pages_read_user_content` if offered | Replying to and reading Facebook comments |

Sources:
- ✅ Instagram webhook permissions: the `messages` field needs `instagram_basic`, `instagram_manage_messages`, `pages_manage_metadata`, `pages_read_engagement`, `pages_show_list`. The `comments` field needs `instagram_basic`, `instagram_manage_comments` and the same Page permissions ([webhook fields](https://developers.facebook.com/documentation/instagram-platform/webhooks/fields)).
- ✅ Facebook comments: replying needs `pages_manage_engagement` ([comments](https://developers.facebook.com/docs/graph-api/reference/object/comments)). The `feed` webhook needs `pages_manage_metadata` and `pages_show_list` ([Pages webhooks](https://developers.facebook.com/docs/pages/webhooks)).

**If a use case was greyed out in Step 9:**
- Check whether its permissions are offered as optional permissions in a use case you do have. For example, the Messenger use case ✅ lists `instagram_basic` and `instagram_manage_messages` as optional.
- If `instagram_manage_comments` or `pages_manage_engagement` can't be added anywhere, that feature (Instagram or Facebook comment replies) can't be built in this app. Messenger and Instagram DMs still work.

**Expected result:** each permission in the table shows as added under its use case.

---

### Step 12 — Set up the test customers (testers)

**The rule:**
- ✅ In Development mode, webhooks only arrive for "people who have a role on your app, such as your app admins, developers or testers" ([Messenger webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks)).
- ✅ Messages and comments from anyone else need "Advanced Access", which "Requires App Review".
- **So every test customer must be connected to a role on the app.** How that works differs per channel:

| Channel | Who plays the customer | How they get a role | Confidence |
|---|---|---|---|
| **Messenger** | A second real person with their own Facebook account | Their Facebook account is a **Tester** on the app | ✅ Roles are Facebook accounts ([app roles](https://developers.facebook.com/docs/development/build-and-test/app-roles)) |
| **Facebook comments** | The same second person | Same Tester role | ⚠️ The docs only say Standard Access covers people with a role ([private replies](https://developers.facebook.com/docs/messenger-platform/discovery/private-replies)). They don't name the `feed` webhook specifically. |
| **Instagram DMs** | You, with a **second Instagram account** that is linked to **your own Facebook account** (the app Administrator) | ⚠️ **Not documented.** Meta doesn't say how an Instagram sender is matched to an app role. Linking the Instagram account to a Facebook account that has a role is the most likely match. | Step 18 tests it |
| **Instagram comments** | The same second Instagram account | Same as Instagram DMs | ⚠️ Same, and see Step 19 |

**What doesn't apply here:** the **"Instagram Tester"** role in Meta's dashboard belongs to the **Instagram Login** setup ([create an Instagram app](https://developers.facebook.com/documentation/instagram-platform/create-an-instagram-app)). This guide uses Facebook Login, so you don't need it. If Step 18 shows Instagram events aren't arriving, adding it is one of the fallbacks.

#### 12a. Add the teammate as a Tester (Messenger and Facebook comments)

✅ Source: [App roles](https://developers.facebook.com/docs/development/build-and-test/app-roles)

1. App Dashboard → **App roles → Roles** → **Add people** (or **Add Testers**).
2. Choose **Tester** and type your teammate's Facebook name or profile URL.
   - ✅ Tester invites can go to "regular users", not only developers.
   - ✅ Most apps not linked to a business can have up to **50** testers.
   - ✅ Meta's rule: add someone as a Tester only "if they are your employee or you have an agreement with them". A teammate on your project qualifies.
3. Click **Add** or **Submit**.
4. **The teammate accepts, on a computer:** open https://www.facebook.com/settings/?tab=applications while logged in to their account, scroll to **Requests** at the bottom, and click **Accept**. They must agree to the Meta Platform Terms.
   - Use a computer browser. In this project's setup, the invite did **not** show in the Facebook phone app.

**Expected result:** App roles → Roles lists the teammate as **Tester**, with no "pending" label.

**Without a teammate:** ⚠️ messaging your own Page from your own personal profile (you're the app Administrator) might work, but it isn't documented. Try it in Step 18; if no webhook arrives, you need a second person.

#### 12b. Create the Instagram test customer (Instagram DMs and comments)

1. In the Instagram app, 🖱️ tap your username at the top of your profile → **Add Instagram account** → **Create new account**.
   - Use a username like `omnishop.tester…`. Leave it as a **personal** account, not professional.
   - This account is the customer, not the shop.
2. 🖱️ Link this account to **your Facebook account**: open https://accountscenter.facebook.com → **Accounts** → **Add accounts** → **Instagram** → log in as the test account. Confirm on the next screen.
   - Don't link the **shop's** Instagram account here; it's already linked to the Page in Step 7.
   - ⚠️ This link is the most likely way Meta treats the account as belonging to a role user (you, the Administrator). Meta doesn't document it.
3. Use the test account to **follow** the shop's account. This isn't required, but messages from followers go to the main inbox instead of Requests.

**Expected result:** Accounts Center lists your Facebook account and the test Instagram account.

---

### Step 13 — Get a token and check every ID with the Graph API Explorer

The **Graph API Explorer** is Meta's free web tool for calling the API: https://developers.facebook.com/tools/explorer/. ✅ It has a **Meta App** selector, a **User or Page** token selector, a **Permissions** list and **Generate Access Token** ([explorer guide](https://developers.facebook.com/docs/graph-api/guides/explorer)).

#### 13a. Get a user token with all permissions

1. Open the Explorer.
2. **Meta App:** choose **OmniShop Channels**.
3. **User or Page:** choose **Get User Access Token** (or **User Token**).
4. In **Permissions**, add every one of these:
   `pages_show_list`, `pages_messaging`, `pages_manage_metadata`, `pages_read_engagement`, `pages_manage_engagement`, `pages_read_user_content`, `business_management`, `instagram_basic`, `instagram_manage_messages`, `instagram_manage_comments`
   - If a permission isn't listed, its use case wasn't added (Step 9/11). Skip it and note which.
5. Click **Generate Access Token**.
6. A Facebook window opens. Click **Continue** / **Edit settings**:
   - **Select the Page** OmniShop Capstone Store.
   - **Select the Instagram account** `omnishop.capstone…`.
   - Allow every permission.
   - Click **Save** / **Done**.

**Expected result:** a long token appears in the Access Token box.

#### 13b. Run these checks

In the Explorer, leave the method as **GET**, type each path in the box, and click **Submit**.

| # | Request | Expected result | What it proves |
|---|---|---|---|
| 1 | `me?fields=id,name` | Your name and a numeric ID | The token works |
| 2 | `me/accounts` | One entry with `"name": "OmniShop Capstone Store"`, an `id` (**the Page ID — write it down**), an `access_token`, and `tasks` that include `MESSAGING`, `MODERATE`, `CREATE_CONTENT`, `MANAGE` | You're the Page admin with every task ✅ ([Messenger get started](https://developers.facebook.com/docs/messenger-platform/get-started)) |
| 3 | `{page-id}?fields=instagram_business_account{id,username}` (use your Page ID) | `instagram_business_account` with an `id` (**the Instagram account ID — write it down**) and your shop's username | Step 7's link worked |
| 4 | `me/permissions` | Each permission from 13a with `"status": "granted"` | Permissions are granted |

**If check 3 returns no `instagram_business_account`:**
- The account isn't professional (Step 6) or not linked (Step 7), or
- you didn't select the Instagram account in the 13a window. Click **Generate Access Token** again and pick it.

#### 13c. Switch to a Page token

1. In **User or Page**, choose **OmniShop Capstone Store**. The token box now holds a **Page access token**.
2. Run `me?fields=id,name` again. It should return the **Page's** name and ID.

This token is short-lived (✅ about an hour when made from a short-lived user token, per [Instagram messaging: get started](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/get-started)). Step 14 makes a permanent one.

---

### Step 14 — Make a Page token that doesn't expire

✅ Meta: "Long-lived Page access token do not have an expiration date and only expire or are invalidated under certain conditions." You get one from a **long-lived user token** ([get long-lived tokens](https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived)).

1. In the Explorer, set **User or Page** back to the **user** token from 13a and copy it.
2. In your **Mac's Terminal**, paste the whole block below and press Return. It asks for three values; the App Secret and token stay invisible while you paste them.
   - ✅ This exchange uses the App Secret, so it must run on your own machine, not in a browser.
   - The values aren't saved in your shell history, and the new token goes to your clipboard instead of the screen.

```bash
(
  printf 'App ID: '; read -r APP_ID
  printf 'App Secret (hidden): '; read -rs APP_SECRET; echo
  printf 'Short user token (hidden): '; read -rs USER_TOKEN; echo
  printf 'data-urlencode = "%s"\n' \
    "grant_type=fb_exchange_token" "client_id=$APP_ID" \
    "client_secret=$APP_SECRET" "fb_exchange_token=$USER_TOKEN" |
  curl -sG --config - https://graph.facebook.com/v23.0/oauth/access_token |
  python3 -c '
import json, subprocess, sys
reply = json.load(sys.stdin)
token = reply.get("access_token")
if token:
    subprocess.run("pbcopy", input=token.encode())
    print("Copied to the clipboard. expires_in:", reply.get("expires_in"))
else:
    print(reply)
'
)
```

3. **Expected result:** `Copied to the clipboard. expires_in:` and about 5184000 seconds (60 days). The clipboard now holds the **long-lived user token**. If it prints an `error` instead, fix what the message names and run it again.
4. Back in the Explorer, paste the long-lived user token into the Access Token box and run `me/accounts`.
   - The `access_token` next to your Page is the **long-lived Page token**. Copy it to your password manager.
5. **Check it:** open the Access Token Debugger at https://developers.facebook.com/tools/debug/accesstoken/, paste the Page token, and click **Debug**.
   - **Expected result:** Type **Page**, App **OmniShop Channels**, **Expires: Never**, and the scopes from 13a.
   - ✅ The same information comes from `GET /debug_token`; a long-lived token also shows `issued_at` ([token debugging](https://developers.facebook.com/docs/facebook-login/access-tokens/debugging-and-error-handling)).

**"Expires: Never" has a second date next to it.** The debugger also shows **Data Access Expires**, about 90 days ahead. ✅ After it passes, "your app can't access their data" until you authorize again ([data access](https://developers.facebook.com/docs/facebook-login/auth-vs-data)).
- ✅ Meta exempts some permissions, including `pages_messaging`, `pages_manage_metadata`, `pages_show_list` and `pages_read_engagement`. The Instagram permissions aren't in that list.
- ⚠️ Meta's page describes user logins and doesn't say how this affects a Page token. To be safe, note the date and repeat Steps 13a–14 before it, especially if a demo is close.

**When the token stops working:** ✅ Meta "will not notify you", and tokens are invalidated when you log out or change your password (error 190, subcodes 460/463/458). Repeat Steps 13a–14 to make a new one.

**Graph API version:** the command uses `v23.0`, the same version as the code. ✅ v23.0 is available until **8 October 2027** ([versions](https://developers.facebook.com/docs/graph-api/changelog/versions)).

---

### Step 15 — Run a public test webhook receiver on your computer (free)

**Why on your computer:**
- The webhook code isn't deployed yet ([M1](#m1--what-the-code-already-does-and-what-it-doesnt)).
- Real Meta payloads are easier to inspect and fix on your own computer than on Render.
- So you run the backend from `fs-imp` on your Mac and give it a public HTTPS address with **ngrok**'s free plan.

**Why ngrok:**
- ✅ **The address doesn't change.** A free account gets one domain that "doesn't change when you restart the agent" ([free plan](https://ngrok.com/docs/pricing-limits/free-plan-limits)), so you enter the Callback URLs in Meta once. A Cloudflare Quick Tunnel gets a new address on every restart, and a permanent Cloudflare tunnel needs your own domain.
- ✅ **You can see and repeat requests** at http://localhost:4040 ([inspector](https://ngrok.com/docs/gateway/agent/web-inspection-interface)).
- ✅ **It can block paths.** Step 15d lets only the webhook routes through.
- ✅ **The free plan's browser warning page doesn't affect Meta.** It appears only for `GET` requests with a browser `User-Agent`; "Webhooks, `curl`, and other non-browser clients don't see it".
- ✅ Free limits: 20,000 requests and 1 GB out per month, no time limit, no credit card. That's plenty for testing.

⚠️ **The catch:** ngrok's own [Facebook webhooks page](https://ngrok.com/docs/integrations/webhooks/facebook-webhooks) says the integration "requires an ngrok Pay-as-you-go plan because Facebook validates your ngrok domain and certificate". Its free plan page lists no such limit. **Don't pay:** on 19 December 2026 Meta accepted this project's free domain and delivered a real Messenger message through it. If yours is refused, use the [Cloudflare fallback](#15f-only-if-meta-rejects-the-ngrok-address).

#### 15a. Make a verify token

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(24))"
```

Save the output as your **webhook verify token**.

#### 15b. Put the Meta values in your local `backend/.env`

`backend/.env` is your local settings file. It's ignored by git (`backend/.gitignore`) and never deployed. Open it and add or set these three lines. The `WHATSAPP_*` lines are for WhatsApp's own app; leave them empty if you don't use it locally.

```
META_APP_SECRET=<App Secret from Step 10>
META_VERIFY_TOKEN=<verify token from 15a>
FACEBOOK_PAGE_ACCESS_TOKEN=<long-lived Page token from Step 14>
```

#### 15c. Start the database and backend

These commands come from [Running locally](#running-locally). Make sure you're on `fs-imp`.

```bash
git switch fs-imp
```

```bash
docker compose up -d
```

```bash
cd backend && uv run python main.py
```

**Check:** http://localhost:8000/health answers.

**Before opening the tunnel, make sure you have your own admin.** There are no demo logins any more, so create one if you haven't. **Put your own name and email in the command**; it asks for the password without showing it:

```bash
cd backend && uv run python -m modules.agents.create_admin "YOUR NAME" YOUR_EMAIL
```

Then start the frontend (`cd frontend && npm run dev`) and log in with it at http://localhost:5173. If this database was seeded before December 2026, it may still have the old sample accounts (admin@omnishop.example and others, with a password published in this repo): deactivate them on the **Agents** page, or reset the database (see [Database migrations](#database-migrations-alembic)).

#### 15d. Start the tunnel (in a second Terminal window)

**Never open a tunnel to the whole backend.** Without a path filter, anyone who finds the address could reach the login page and every API route, and if an old sample account still exists (its password is in this repo's history), log in as it, read the test messages and reply as your Page. With `DEBUG=True`, the API docs (`/docs`) would be public too.

1. **First time only: install ngrok and connect your account.** Sign up at https://dashboard.ngrok.com, copy your authtoken from https://dashboard.ngrok.com/get-started/your-authtoken, then run these. The second one asks for the token without showing it.

```bash
brew install ngrok
```

```bash
( printf 'ngrok authtoken (hidden): '; read -rs T; echo; ngrok config add-authtoken "$T" )
```

2. **First time only: create the path filter.** It's a small file in your home folder, outside the repo. Everything except `/health` and `/api/webhooks/...` gets a 404 from ngrok and never reaches your Mac.

```bash
cat > ~/omnishop-ngrok-policy.yml <<'EOF'
on_http_request:
  - name: Only allow the webhook routes
    expressions:
      - "req.url.path != '/health'"
      - "!req.url.path.startsWith('/api/webhooks/')"
    actions:
      - type: deny
        config:
          status_code: 404
EOF
```

3. **Start the tunnel:**

```bash
ngrok http 8000 --traffic-policy-file ~/omnishop-ngrok-policy.yml
```

**Expected result:** a **Forwarding** line such as `https://your-assigned-name.ngrok-free.dev -> http://localhost:8000` (some accounts get `.ngrok-free.app`). That's your **public URL**. ✅ ngrok uses your account's fixed domain automatically, so it's the same every time.

- Stop it with **Ctrl-C**. While it's stopped, Meta can't reach you, but the Callback URLs stay valid.
- http://localhost:4040 shows every request, including message text and the verify token. Don't share screenshots of it.

#### 15e. Check that the tunnel, the filter and verification work

Paste this block. It asks for your public URL and the verify token.

```bash
(
  printf 'Public URL (https://...): '; read -r URL
  printf 'Verify token (hidden): '; read -rs TOKEN; echo
  for ROUTE in facebook instagram; do
    for TRY in "$TOKEN" wrong; do
      printf 'data-urlencode = "%s"\n' hub.mode=subscribe hub.challenge=12345 "hub.verify_token=$TRY" |
        curl -sG --config - -w "  <- $ROUTE, HTTP %{http_code}\n" "$URL/api/webhooks/$ROUTE"
    done
  done
  for ROUTE in /health /docs /api/auth/me; do
    curl -s -o /dev/null -w "$ROUTE HTTP %{http_code}\n" "$URL$ROUTE"
  done
)
```

**Expected result:**
- For each of `facebook` and `instagram`: `12345` with HTTP 200 for your token, then `Wrong verify token` with HTTP 403 for the wrong one.
- `/health` HTTP 200. `/docs` and `/api/auth/me` HTTP **404**, which proves the filter works. **If either one isn't 404, stop ngrok (Ctrl-C)** and check the policy file.

If your own token gets a **403**, it doesn't match `backend/.env`. Restart the backend after editing `.env`.

#### 15f. Only if Meta rejects the ngrok address

Use this only if Step 16's **Verify and save** fails while 15e passes. A free **Cloudflare Quick Tunnel** needs no account, but:
- ✅ its address "changes each time you create a Quick Tunnel", so you must update both Callback URLs after each restart ([Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/));
- the filter from 15d doesn't apply, so the **whole backend is public**. Before starting it, make sure the published admin password no longer works on your local database.

```bash
brew install cloudflared
```

```bash
cloudflared tunnel --url http://localhost:8000
```

Keep the backend and tunnel windows open until Step 18 is done.

---

### Step 16 — Connect the Page webhooks (Messenger and Facebook comments)

✅ Source: the **Messenger API Setup** steps in the [Messenger use case](https://developers.facebook.com/docs/development/create-an-app/messenger-use-case).

1. App Dashboard → **Use cases** → **Engage with customers on Messenger from Meta** → **Customize** → **Messenger API Settings** (or **Messenger API Setup**).
2. **1. Configure webhooks**
   - **Callback URL:** `https://<your-ngrok-domain>/api/webhooks/facebook`
   - **Verify token:** your verify token from 15a
   - Click **Verify and save**.
   - **Expected result:** the dashboard accepts it. The backend Terminal shows `GET /api/webhooks/facebook?... 200`.
3. **2. Generate access tokens**
   - Click **Connect** → **Continue** → select **OmniShop Capstone Store** → **Continue** → **Save** → **Got it**.
   - You don't need the token shown here; you already have a permanent one from Step 14.
4. Next to the Page, click **Add Subscriptions**, tick **`messages`**, and tick **`feed`** if it's listed. Click **Confirm**.
   - Don't tick `message_echoes` or `messaging_postbacks`; the code doesn't use them.
5. **Subscribe the Page to both fields, using the API.**
   - ✅ The documented call is `POST /{page-id}/subscribed_apps` with `subscribed_fields`, made with a Page token ([Messenger webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks), [Pages webhooks](https://developers.facebook.com/docs/pages/webhooks)).
   - In the Explorer, with the **Page token** selected, change **GET** to **POST**, enter `{page-id}/subscribed_apps?subscribed_fields=messages,feed`, and click **Submit**.
   - **Expected result:** `{"success": true}`.
6. **Subscribe the app to both fields too.** ✅ "only fields with subscriptions at both the page and app levels will get Webhooks" ([subscribed apps](https://developers.facebook.com/docs/graph-api/reference/page/subscribed_apps)). Without this, the call in point 5 can succeed and Facebook comments still never arrive.
   - 🖱️ In the App Dashboard, open the **Webhooks** settings (in the left menu, or inside a use case's **Customize** page), choose **Page** in the product dropdown, and click **Subscribe** next to **`messages`** and **`feed`**. If it asks for a Callback URL, use the same one as above.
7. **Check both levels:**
   - **Page:** in the Explorer with the **Page token**, GET `{page-id}/subscribed_apps`. **Expected result:** an entry for **OmniShop Channels** with `subscribed_fields` containing `messages` and `feed`.
   - **App:** switch **User or Page** to **App Token**, then GET `{app-id}/subscriptions`. **Expected result:** an entry with `"object": "page"`, your `callback_url`, `"active": true`, and both fields ([app subscriptions](https://developers.facebook.com/docs/graph-api/reference/app/subscriptions)).

---

### Step 17 — Connect the Instagram webhooks (DMs and comments)

✅ Source: [Instagram use case](https://developers.facebook.com/docs/development/create-an-app/instagram-use-case). For the Facebook Login setup, Meta says to "Add Instagram from the Webhooks Select product dropdown menu". "The verification must be successful to subscribe to webhooks fields."

1. App Dashboard → **Use cases** → **Engage with customers on Messenger from Meta** → **Customize** → **Instagram settings**. That's where the form was on 19 December 2026. On the Instagram use case's **API setup with Facebook login** page, **Configure webhooks** was only a help link.
2. Scroll to **Webhooks**. If the callback URL already ends in `/facebook`, stop: that could be the Messenger webhook.
3. **Callback URL:** `https://<your-ngrok-domain>/api/webhooks/instagram`. **Verify token:** the same verify token. Click **Verify and save**.
4. Subscribe to **`messages`**. Add **`comments`** when you test comments (see [Postponed](#postponed-comments-and-publishing)).
5. ⚠️ **Check the Page's own subscription again.** After we saved this page, the Page had lost `messages` and kept only `feed`. In the Explorer with the **Page token**, GET `{page-id}/subscribed_apps`. If `messages` or `feed` is missing, repeat the POST from Step 16.5.

**Expected result:** the fields you chose show as subscribed. The backend Terminal shows `GET /api/webhooks/instagram?... 200`.

**Check:** in the Explorer with the **App Token**, GET `{app-id}/subscriptions` also lists `"object": "instagram"` with the fields you chose.

⚠️ **The Page must also have the app installed** (Step 16.5). Meta's pages disagree on the details: the [Instagram setup guide](https://developers.facebook.com/documentation/instagram-platform/webhooks/setup) says to call the linked Page's `/subscribed_apps`, while the [subscribed apps reference](https://developers.facebook.com/docs/graph-api/reference/page/subscribed_apps) says Instagram fields can only be chosen in the dashboard. Doing both Step 16.5 and the dashboard step above covers both.

✅ The Instagram account is reached through the Page ([Messenger webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks) says a failing webhook unsubscribes "the Page or Instagram Professional account").

---

### Step 18 — Test all four events

Watch the **backend Terminal** during each test. Every real event shows up as a `POST /api/webhooks/... 200` line. http://localhost:4040 shows the same requests with their content. Its **Replay** button sends one again, but replaying a message that was already saved adds nothing: the backend skips repeats.

#### 18a. Messenger DM (teammate)

1. The **teammate** (Tester from 12a) opens https://www.facebook.com/messages or the Messenger app, searches for **OmniShop Capstone Store**, and sends `Hello from Messenger`.
2. **Expected result:**
   - The backend Terminal shows `POST /api/webhooks/facebook 200`.
   - The message appears in the local Agent Console. Start the frontend with `cd frontend && npm run dev`, open http://localhost:5173, and log in with the admin you created in Step 15c.
3. **Reply test:** reply from the Agent Console.
   - **Expected result:** the teammate receives it in Messenger.
   - ✅ The reply must be sent within 24 hours of their last message ([Messenger overview](https://developers.facebook.com/docs/messenger-platform/overview)).

#### 18b. Facebook comment (teammate)

1. The teammate comments `Nice shop!` on the Page post from Step 4.
2. **Expected result:** the backend Terminal shows `POST /api/webhooks/facebook 200`.
   - The comment appears in the Agent Console with a **Comment** label.
3. **Reply test:** reply from the Agent Console. **Expected result:** the reply shows publicly under the comment on Facebook, and doesn't come back as a new conversation. If it fails, try the same call in the Explorer with the Page token:
   - Run `GET {page-id}/feed?fields=id,message,comments{id,from,message}` and copy the comment's `id`.
   - Run `POST {comment-id}/comments?message=Thanks!`.
   - **Expected result:** an `id` comes back, and the reply shows under the comment on Facebook.
   - ✅ This needs `pages_manage_engagement` ([comments](https://developers.facebook.com/docs/graph-api/reference/object/comments)).

#### 18c. Instagram DM (your test Instagram account)

1. From the **test Instagram account** (12b), send a DM `Hello from Instagram` to the shop's account.
2. **Expected result:** the backend Terminal shows `POST /api/webhooks/instagram 200`, and the message appears in the local Agent Console.
3. **Reply test:** reply from the Agent Console. **Expected result:** the test account receives it in Instagram. Meta also sends the reply back as a webhook (an "echo"), so you see one more `POST ... 200`; the backend ignores it.
4. **If nothing arrives, make sure Meta allows sending at all.** In the Explorer with the Page token:
   - Run `GET {page-id}/conversations?platform=instagram&fields=participants` to find the test account's ID.
   - Run `POST me/messages` with this JSON body:

```json
{"recipient": {"id": "<IGSID>"}, "message": {"text": "test"}}
```

   - If this succeeds while no webhook arrived, it's a webhook problem (Step 19).

#### 18d. Instagram comment (your test Instagram account)

1. From the test account, comment `Love it!` on the shop's Instagram post.
2. **Expected result:** the backend Terminal shows `POST /api/webhooks/instagram 200`, and the comment appears in the Agent Console with a **Comment** label.
3. **Reply test:** reply from the Agent Console. **Expected result:** the reply shows publicly under the comment on Instagram, and doesn't come back as a new conversation. If it fails, try the same call in the Explorer with the Page token:
   - Run `GET {instagram-account-id}/media?fields=id,caption,comments{id,username,text}` and copy the comment `id`.
   - Run `POST {comment-id}/replies?message=Thank you!`.
   - **Expected result:** an `id` comes back, and the reply shows on Instagram.
   - ✅ Endpoint from [comment moderation](https://developers.facebook.com/documentation/instagram-platform/comment-moderation).

#### 18e. Write down the results

| Test | Webhook arrived? | Reply worked? |
|---|---|---|
| Messenger DM | ✅ 19 December 2026 | ✅ |
| Facebook comment | ❌ Not while the app was unpublished ([postponed](#postponed-comments-and-publishing)) | Not tested |
| Instagram DM | ✅ 19 December 2026 | ✅ |
| Instagram comment | Not tested ([postponed](#postponed-comments-and-publishing)) | Not tested |

- **All four arrived:** setup is complete. Skip to Step 20.
- **Replies worked but some webhooks didn't arrive:** do Step 19.
- **A reply failed:** see [M4](#m4--troubleshooting).

---

### Step 19 — Publish the app, only if webhooks don't arrive

**Why this step exists:** Meta's docs contradict each other on whether a Development-mode app receives real webhooks.

| Source | What it says |
|---|---|
| [Messenger webhooks](https://developers.facebook.com/documentation/business-messaging/messenger-platform/webhooks) | ✅ Lists "Publish your Meta app" as a prerequisite, but also says Standard Access serves role users |
| [Instagram messaging webhooks](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/webhooks) | ✅ "Your app must be published, regardless of app review status, to receive webhooks" |
| [Instagram webhook setup](https://developers.facebook.com/documentation/instagram-platform/webhooks/setup) | ✅ Also says "Advanced Access is required for comments and live_comments notifications" |
| [Publish](https://developers.facebook.com/docs/development/release) | ✅ Says if only role users use the app "you do not need to complete any of these processes" |

**What publishing means here:**
- ✅ Publishing (Live mode) **doesn't need App Review or business verification** when only people with roles use the app. "While verification is not required to Go Live" ([Basic settings](https://developers.facebook.com/docs/development/create-an-app/app-dashboard/basic-settings)).
- ✅ The app keeps **Standard Access**, so it still only works for role users. Standard Access features "are only active for app users who have a role" ([access levels](https://developers.facebook.com/docs/graph-api/overview/access-levels)).
- **Nothing becomes public.**
- ✅ You can switch back. "App administrators can use the app mode toggle" ([app modes](https://developers.facebook.com/docs/development/build-and-test/app-modes)).

**How:**
1. Check that every field in Step 10 is filled in.
2. App Dashboard → **Publish** (left menu).
   - ✅ For use case apps, "go to the app dashboard" → **Publish** ([Publish](https://developers.facebook.com/docs/development/release)).
   - ✅ The Messenger use case also asks you to click **Review your app settings** first ([Messenger use case](https://developers.facebook.com/docs/development/create-an-app/messenger-use-case)).
3. Fix anything the Publish page lists as missing, then click **Publish** / **Go live**.
   - **Don't** submit anything for App Review, and don't start business verification. Neither is needed for role users.
4. **Expected result:** the app mode at the top of the dashboard shows **Live** (or **Published**).
   - ⚠️ ✅ Meta also says "Business apps do not have app modes" ([app types](https://developers.facebook.com/documentation/development/create-an-app/app-dashboard/app-types)). If you see no mode toggle, the Publish page is the only switch.
5. Repeat the tests in Step 18 that failed.

**If Instagram comment webhooks still don't arrive after publishing:**
- They probably need Advanced Access, which means App Review plus business verification (a registered business). That's **out of reach for a student project**.
- Record it in your capstone report as a Meta restriction.
- Use a free fallback for the demo: your backend can **fetch** Instagram comments with `GET {media-id}/comments` (the call that worked in 18d) instead of receiving them.

---

### Step 20 — Prepare Render, Vercel and Neon for the implementation

Nothing here changes Render, Vercel or Neon now. It's what to do when the code is merged to `main`. Until then the live site runs the older code, whose API docs (`/docs`) are public; the new code turns them off.

**Render (backend, receives the webhooks)**
- **Callback URLs** for production, used instead of the tunnel URLs in Steps 16–17:
  - `https://omnishop-api.onrender.com/api/webhooks/facebook`
  - `https://omnishop-api.onrender.com/api/webhooks/instagram`
- **Environment variables.** ✅ In the Render Dashboard, click **Environment** in the left pane, then **Add variable**. Choose **Save and deploy** so the service picks up the new values ([environment variables](https://render.com/docs/configure-environment-variables)).
  - Add `META_APP_SECRET`, `META_VERIFY_TOKEN` and `FACEBOOK_PAGE_ACCESS_TOKEN`. Use a different verify token from your local one.
  - The `WHATSAPP_*` values are separate. The deployed code has no webhooks yet, so none of these are in use on Render today.
  - Don't set `DEBUG` on Render: it turns on the public API docs.
  - Variables set in the dashboard stay even though `render.yaml` doesn't list them. Per [README → Deployment](#where-settings-and-secrets-live), also add each new key to `render.yaml` with `sync: false`.
- **Free tier sleep:**
  - ✅ Render "spins down a Free web service that goes 15 minutes without receiving any inbound traffic", and waking "takes about one minute" ([Render free](https://render.com/docs/free)).
  - ✅ Meta wants a 200 response "within 5 or less seconds", retries, and after 1 hour of failures unsubscribes the Page or Instagram account ([Messenger webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks)).
  - **Before every demo, open https://omnishop-api.onrender.com/health and wait for it to respond.** If Meta unsubscribed you after an outage, repeat Step 16.5.
- **Logs:** ✅ the service's **Logs** page has a **Live tail** option ([logging](https://render.com/docs/logging)). Use it instead of the local Terminal to watch webhooks arrive.

**Vercel (frontend)**
- Not involved in webhooks. Give Meta the **Render** URL, not the Vercel URL.
- `vercel.json` does proxy `/api/*` to Render, but Vercel's docs don't say whether the request body and headers reach Render unchanged, and the signature check depends on that.
- The Agent Console on Vercel shows the saved messages as it does today.

**Neon (database)**
- During local testing, messages go to the **local Docker database**, not Neon.
- After deployment, you can check rows in Neon. ✅ Neon Console → your project → **SQL Editor** → choose the branch and database → type the query → **Run** ([SQL editor](https://neon.com/docs/get-started/query-with-neon-sql-editor)).

```sql
SELECT platform, title, last_message_at FROM conversations ORDER BY last_message_at DESC LIMIT 10;
```

- The `processed_webhooks` and `comment_threads` tables are created automatically on startup, so no manual change is needed.

---

### M3 — Final checklist

- [ ] Facebook account confirmed, with phone and two-factor authentication (Step 2)
- [ ] Meta developer registration done (Step 3)
- [ ] Page **OmniShop Capstone Store** exists, with one post (Step 4)
- [ ] Shop Instagram account is **Business**, **public**, with one post (Steps 5–6)
- [ ] Instagram linked to the Page: `GET {page-id}?fields=instagram_business_account` returns an ID (Steps 7, 13)
- [ ] **Allow access to messages** is on (Step 8)
- [ ] App **OmniShop Channels** exists, with the Messenger use case, the Instagram use case and, if allowed, the Page use case. No business portfolio. (Step 9)
- [ ] Basic settings filled in; App Secret saved privately (Step 10)
- [ ] All permissions added (Step 11)
- [ ] Teammate accepted the Tester role; Instagram test account linked to your Facebook account (Step 12)
- [ ] `me/accounts` shows tasks `MESSAGING` and `MODERATE` (Step 13)
- [ ] Debugger shows the Page token **Expires: Never** (Step 14)
- [ ] Tunnel test: both routes return the challenge for the right token and 403 for a wrong one; `/docs` is 404 (Step 15)
- [ ] `{page-id}/subscribed_apps` **and** `{app-id}/subscriptions` show `messages` and `feed` (Step 16)
- [ ] Instagram `messages` field subscribed (Step 17); `comments` is [postponed](#postponed-comments-and-publishing)
- [ ] Both DM tests in the Step 18 table recorded; the comment tests and Step 19 are [postponed](#postponed-comments-and-publishing)
- [ ] IDs and secrets stored in a password manager; nothing secret committed

---

### Postponed: comments and publishing

Decided on 19 December 2026: Facebook comments, Instagram comments and publishing the app will be done together, later. The comments code stays as it is. Do these in order:

- [ ] Replace every `[YOUR CONTACT EMAIL]` in the **public** Google Doc (the published page still showed it on 19 December)
- [ ] Fill in the **Terms of Service URL** in App settings → Basic (it was empty), with the same Google Doc link
- [ ] Check that **User data deletion** is set to **Data deletion instructions URL** with the same link
- [ ] Publish the app ([Step 19](#step-19--publish-the-app-only-if-webhooks-dont-arrive)), without App Review or business verification
- [ ] ⚠️ Expect Instagram comments to stay blocked even then: ✅ "Advanced Access is required for `comments`" ([Instagram webhook setup](https://developers.facebook.com/documentation/instagram-platform/webhooks/setup)), which needs App Review and business verification. If so, use the fallback in [Step 19](#step-19--publish-the-app-only-if-webhooks-dont-arrive)
- [ ] Subscribe Instagram to `comments` ([Step 17](#step-17--connect-the-instagram-webhooks-dms-and-comments))
- [ ] Test a **new** Facebook comment ([18b](#18b-facebook-comment-teammate)) and Instagram comment ([18d](#18d-instagram-comment-your-test-instagram-account)), from your own profile and from the tester

**What we saw while the app was unpublished,** with `feed` subscribed for both the app and the Page:
- A comment from the app admin's own profile showed in the API **without its author**, and no webhook arrived within two minutes.
- The tester's comment didn't show in the API at all. Check first whether Facebook filtered or hid it; publishing wouldn't fix that.
- ⚠️ The unpublished app is the likely cause of the missing webhook, but that isn't proven.

---

### Turn off, turn on and recover

#### Stop

1. ngrok window: **Ctrl-C**
2. Backend window: **Ctrl-C**
3. Frontend window: **Ctrl-C**
4. Database, from the repo root:

```bash
docker compose stop
```

⚠️ **Never use `docker compose down -v`.** It deletes every message, order and login in the local database.

#### Start

Open Docker Desktop first. Run the database command from the repo root, then each of the others in its own window, also from the repo root:

```bash
docker compose up -d --wait
```

```bash
cd backend && uv run python main.py
```

```bash
cd frontend && npm run dev
```

```bash
ngrok http 8000 --traffic-policy-file ~/omnishop-ngrok-policy.yml
```

Never start ngrok without the policy file. Then run the [15e test](#15e-check-that-the-tunnel-the-filter-and-verification-work). If port 5432 is already in use, another project's Postgres is running; stop that one first.

#### Check the token and subscriptions

Paste this from the repo root. It only reads, and prints no secrets.

```bash
(cd backend && uv run python - <<'EOF'
import datetime, httpx
from core.config import settings as s
page = s.FACEBOOK_PAGE_ACCESS_TOKEN
def get(path, token, **params):
    return httpx.get("https://graph.facebook.com/v23.0/" + path, params=params, headers={"Authorization": f"Bearer {token}"}, timeout=20).json()
info = get("debug_token", page, input_token=page).get("data", {})
print("Page token valid:", info.get("is_valid", False))
if info.get("data_access_expires_at"):
    print("Data access until:", datetime.date.fromtimestamp(info["data_access_expires_at"]))
for x in get("app/subscriptions", f"{info.get('app_id')}|{s.META_APP_SECRET}").get("data", []):
    print("App:", x["object"], x["callback_url"], "active:", x["active"], [f["name"] for f in x["fields"]])
for x in get("me/subscribed_apps", page).get("data", []):
    print("Page:", x.get("subscribed_fields"))
EOF
)
```

**Expected result:** a valid token, an `App: page` line with `messages`, an `App: instagram` line with `messages`, both `active: True`, and a `Page:` line with `messages` and `feed`. A missing line is the part to repair.

#### What happens while it's off

- Nothing is sent to you, and nothing fails unless somebody writes to the shop. Meta's docs give no time limit for an idle subscription.
- If somebody does write, ✅ Meta retries, and after **1 hour** of failures it unsubscribes the Page or Instagram account and alerts you ([Messenger webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks)). Messages sent while you're off may never reach OmniShop; read those in the Page's and Instagram's own inboxes.

#### Recover

| Problem | Fix |
|---|---|
| **Webhooks don't arrive** | Run the check above. `Page:` missing or without `messages`: repeat the POST in [Step 16.5](#step-16--connect-the-page-webhooks-messenger-and-facebook-comments). `App: page` missing: Step 16.2 and 16.6. `App: instagram` missing: [Step 17](#step-17--connect-the-instagram-webhooks-dms-and-comments). All present: run the 15e test, then see [M4](#m4--troubleshooting). |
| **Page token expired or cancelled** (error 190) | Repeat [Steps 13a](#step-13--get-a-token-and-check-every-id-with-the-graph-api-explorer) and [14](#step-14--make-a-page-token-that-doesnt-expire), replace `FACEBOOK_PAGE_ACCESS_TOKEN` in `backend/.env`, restart the backend. |
| **App Secret changed** (`POST ... 403`) | Copy the new one from App settings → Basic into `META_APP_SECRET`, restart the backend, run the check. ⚠️ Meta doesn't say whether a reset cancels the Page token; if the check says it isn't valid, make a new one. |
| **`backend/.env` lost** | `cp -n backend/.env.example backend/.env`, then fill it in. `SECRET_KEY`: any new random value; everyone has to log in again. `META_APP_SECRET`: from Meta. `META_VERIFY_TOKEN`: from your backup, or make a new one and save it again in both webhook forms (Steps 16.2 and 17). `FACEBOOK_PAGE_ACCESS_TOKEN`: from your backup, or Steps 13a and 14. |
| **Local database deleted** | Start the database and backend (this creates empty tables), then restore a backup (below). Without one, the messages are gone: create an admin again ([Step 15c](#15c-start-the-database-and-backend)). |
| **ngrok address changed** | Save the new address in both webhook forms: Step 16.2 (`.../facebook`) and Step 17 (`.../instagram`). Then run the check, because saving the Instagram form once removed `messages` from the Page. |
| **New computer** | Install Docker, Node 24, uv and ngrok. Clone the repo and `git switch fs-imp`. Restore `backend/.env` and the database backup. Run `uv sync` in `backend/` and `npm install` in `frontend/`. Connect ngrok with the **same ngrok account** and recreate the policy file ([Step 15d](#15d-start-the-tunnel-in-a-second-terminal-window)), after stopping ngrok on the old computer. |

After any change to `backend/.env`, stop and start the backend: it reads the file only at startup.

#### Back up

**Database,** from the repo root. The file contains customer messages, so keep it out of the repo:

```bash
docker compose exec -T db pg_dump -U omnishop -Fc omnishop > ~/omnishop-backup.dump
```

Restore it. ⚠️ This **replaces** what's in the local database now, so stop the backend first:

```bash
docker compose exec -T db pg_restore -U omnishop -d omnishop --clean --if-exists < ~/omnishop-backup.dump
```

**Secrets,** in a password manager:
- From `backend/.env`: `META_APP_SECRET`, `META_VERIFY_TOKEN`, `FACEBOOK_PAGE_ACCESS_TOKEN`, and the `WHATSAPP_*` values if you use them. `SECRET_KEY` is optional; a new one works.
- The Neon `DATABASE_URL` (also in Render).
- Logins and two-factor recovery codes for Gmail, Facebook, Instagram, the test Instagram account, ngrok, GitHub, Render, Vercel and Neon, plus your OmniShop admin login.

**What this README can't bring back:** code that isn't committed, and messages that aren't in a database backup. A commit that isn't pushed still exists only on this computer, so it doesn't survive losing the computer.

---

### M4 — Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| **Verify and save** fails | Run the 15e test first. If it passes, Meta may be rejecting the free ngrok domain: use [15f](#15f-only-if-meta-rejects-the-ngrok-address). Otherwise: ngrok or the backend isn't running (Steps 15c–15d); the URL is missing `/api/webhooks/...`; the verify token doesn't match `backend/.env` (restart the backend after editing it) |
| Backend Terminal shows `POST ... 403` | The App Secret in `backend/.env` isn't this app's secret (Step 10) |
| The public URL returns **404** for a webhook path | The path is mistyped, or the filter in `~/omnishop-ngrok-policy.yml` is wrong (Step 15d) |
| ngrok shows **502** or `ERR_NGROK_8012` | The backend isn't running on port 8000 (Step 15c) |
| No `POST` line at all | The field isn't subscribed at **both** the Page and app level (Steps 16.5–16.7, 17); the sender has no role (Step 12); the app needs publishing (Step 19); or Meta unsubscribed you after failures (repeat Step 16.5) |
| A permission is missing in the Explorer | Its use case wasn't added (Steps 9 and 11) |
| `instagram_business_account` is missing | Instagram isn't Business (Step 6), isn't linked (Step 7), or wasn't selected when making the token (13a) |
| Error **190** | Token expired or invalidated: password change or log-out. Redo Steps 13a–14. |
| Error **10** or **200** | Permission missing or not granted: redo 13a and tick everything |
| Error **551** or "This person isn't available" (Messenger) | The person hasn't messaged the Page, or the 24-hour window passed. Ask them to message first. |
| Instagram DM webhooks never arrive | Step 8 toggle is off; the test account isn't linked to a Facebook account with a role (12b); or publishing is needed (Step 19) |
| Instagram comment webhooks never arrive | The shop account is private (Step 6), or Advanced Access is required (Step 19; use the polling fallback) |
| Customer name shows "Facebook user" or "Instagram user" | `pages_read_engagement` is missing, or Meta refused the conversations lookup. Messages still save. |
| Facebook disables or restricts the account | Appeal through Facebook's prompts. Avoid second personal accounts and fake test accounts ([M0](#m0--before-you-start)). |

---

### M5 — Costs, restrictions and approvals

**Costs: none.**

| Item | Cost |
|---|---|
| Facebook account, Page, Instagram accounts, developer registration, Meta app | Free |
| Messenger Platform | ✅ "The Messenger Platform is free to use" ([overview](https://developers.facebook.com/docs/messenger-platform/overview)) |
| Instagram and Page comment APIs | No fee found in Meta's docs; only rate limits |
| Graph API Explorer, Access Token Debugger | Free Meta tools |
| ngrok free plan | ✅ Free, no credit card: one fixed domain, 20,000 requests and 1 GB out per month ([limits](https://ngrok.com/docs/pricing-limits/free-plan-limits)). Meta accepted it on 19 December 2026. |
| Cloudflare Quick Tunnel (fallback) | No account needed; testing only |
| Google Docs (privacy page) | Free |
| Render, Vercel, Neon | Your existing free tiers; nothing new |

**Approvals:**

| Approval | Needed? |
|---|---|
| App Review | **No**, while only role users use the app ✅ ([create an app](https://developers.facebook.com/docs/development/create-an-app)) |
| Business verification | **No**, for role users ✅ ([business verification](https://developers.facebook.com/documentation/development/release/business-verification)) |
| Business portfolio | **No** ✅ (Step 9) |
| Publishing (Live mode) | **Not for DMs** (tested unpublished on 19 December 2026). Probably for comments. Free, and no review for role users (Step 19). |

**Restrictions you can't avoid:**
1. **Only people with a role on the app can be customers.** Real members of the public need Advanced Access, which requires App Review plus business verification (a registered business). For the capstone, demonstrate with testers and explain this limit.
2. **Up to 50 testers** for an app without a verified business ✅ ([app roles](https://developers.facebook.com/docs/development/build-and-test/app-roles)).
3. **24-hour reply window** for DMs. Private replies to comments: one message, within 7 days ✅ ([private replies](https://developers.facebook.com/docs/messenger-platform/discovery/private-replies)).
4. **Instagram comment webhooks may need Advanced Access** (Step 19). Fallback: fetch comments on a timer.
5. **One personal Facebook account per person**, so the Messenger and Facebook test customer must be a second real person.
6. **Render's free tier sleeps;** wake it before demos.

---

### M6 — Implementation notes (for the next phase)

Not part of the setup. This is what the code needs afterwards, so it can use what this guide set up.

1. **Done, tested with simulated events:** separate settings for this Meta app; receiving, storing and answering comments (Facebook `POST /{comment-id}/comments`, Instagram `POST /{comment-id}/replies`); the "Comment" label.
2. **Check against real payloads in Step 18,** because Meta's docs don't settle them:
   - Facebook comments: the docs list the fields (`item`, `verb`, `comment_id`, `post_id`, `parent_id`, `from`, `message`) but show no example ([Page webhook reference](https://developers.facebook.com/docs/graph-api/webhooks/reference/page)).
   - Instagram comments: the ID is `comment_id` in one example and `id` in another. The code accepts both.
   - Whether our own replies come back as webhooks. The code ignores them in two ways: by author and by the reply's ID.
   - Whether a person has the same ID in Messenger and in Page comments. If not, they show up as two customers.
3. **Not handled:** edited and deleted comments.
4. **Instagram names:** use the User Profile API (`GET /{IGSID}?fields=name,username`), which ✅ needs the user to have messaged first ([user profile](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/features/user-profile)). The current conversations lookup returned the right name in the real test on 19 December 2026.
5. **Deploy,** set the Render variables, and move the Callback URLs to Render (Step 20). Then re-run Step 18 against production.

---

### M7 — Official references

| Topic | Link |
|---|---|
| Developer registration | https://developers.facebook.com/documentation/development/register |
| Create an app, use cases | https://developers.facebook.com/docs/development/create-an-app |
| Messenger use case setup | https://developers.facebook.com/docs/development/create-an-app/messenger-use-case |
| Instagram use case setup | https://developers.facebook.com/docs/development/create-an-app/instagram-use-case |
| App Dashboard | https://developers.facebook.com/docs/development/create-an-app/app-dashboard |
| Basic settings | https://developers.facebook.com/docs/development/create-an-app/app-dashboard/basic-settings |
| App roles and testers | https://developers.facebook.com/docs/development/build-and-test/app-roles |
| App modes | https://developers.facebook.com/docs/development/build-and-test/app-modes |
| Access levels | https://developers.facebook.com/docs/graph-api/overview/access-levels |
| Publishing | https://developers.facebook.com/docs/development/release |
| Business verification | https://developers.facebook.com/documentation/development/release/business-verification |
| Messenger overview | https://developers.facebook.com/docs/messenger-platform/overview |
| Messenger webhooks | https://developers.facebook.com/docs/messenger-platform/webhooks |
| Send API | https://developers.facebook.com/docs/messenger-platform/send-messages |
| Instagram messaging: get started | https://developers.facebook.com/documentation/business-messaging/instagram-messaging/get-started |
| Instagram messaging webhooks | https://developers.facebook.com/documentation/business-messaging/instagram-messaging/webhooks |
| Instagram webhook fields | https://developers.facebook.com/documentation/instagram-platform/webhooks/fields |
| Instagram comment moderation | https://developers.facebook.com/documentation/instagram-platform/comment-moderation |
| Instagram platform overview | https://developers.facebook.com/docs/instagram-platform/overview |
| Page webhooks | https://developers.facebook.com/docs/pages/webhooks |
| Page webhook reference | https://developers.facebook.com/docs/graph-api/webhooks/reference/page |
| Page comments | https://developers.facebook.com/docs/graph-api/reference/object/comments |
| Private replies | https://developers.facebook.com/docs/messenger-platform/discovery/private-replies |
| Graph API Explorer | https://developers.facebook.com/tools/explorer/ (guide: https://developers.facebook.com/docs/graph-api/guides/explorer) |
| Long-lived tokens | https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived |
| Access Token Debugger | https://developers.facebook.com/tools/debug/accesstoken/ |
| Token errors | https://developers.facebook.com/docs/facebook-login/access-tokens/debugging-and-error-handling |
| Graph API versions | https://developers.facebook.com/docs/graph-api/changelog/versions |
| App-level webhook subscriptions | https://developers.facebook.com/docs/graph-api/reference/app/subscriptions |
| Page-level webhook subscriptions | https://developers.facebook.com/docs/graph-api/reference/page/subscribed_apps |
| Data access expiry | https://developers.facebook.com/docs/facebook-login/auth-vs-data |
| ngrok free plan, inspector, path filter | https://ngrok.com/docs/pricing-limits/free-plan-limits, https://ngrok.com/docs/gateway/agent/web-inspection-interface, https://ngrok.com/docs/gateway/traffic-policy/actions/deny |
| Cloudflare Quick Tunnels (fallback) | https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/ |
| Render free tier, env vars, logs | https://render.com/docs/free, https://render.com/docs/configure-environment-variables, https://render.com/docs/logging |
| Neon SQL Editor | https://neon.com/docs/get-started/query-with-neon-sql-editor |
