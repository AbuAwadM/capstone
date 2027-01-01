# Deployment: CI/CD, Render, Vercel and Neon

Everything deploys through GitHub Actions. Checked against [.github/workflows/](../.github/workflows), [render.yaml](../render.yaml) and [frontend/vercel.json](../frontend/vercel.json) on 2026-12-25. Dashboard settings (Render, Vercel, Neon, GitHub environments) can't be seen from the repo: those parts come from the old README and are marked *(not checked)*.

## The flow

| When you… | What runs |
|---|---|
| open or update a pull request | **CI** ([ci.yml](../.github/workflows/ci.yml)) |
| merge to `main` | **Deploy** ([deploy.yml](../.github/workflows/deploy.yml)): CI again, then only the apps that changed, backend before frontend |
| want to redeploy with no code change | **Actions → Deploy → Run workflow**. It deploys both apps from the branch you pick there, so pick `main`. |
| wait a month | Dependabot opens update PRs for GitHub Actions, npm and uv ([dependabot.yml](../.github/dependabot.yml)) |

Everyday:
```bash
git switch -c my-feature
# ...code, then run the checks in SETUP.md 1.6...
git push -u origin my-feature
# open a PR, wait for CI, merge
```

## What CI checks

**Frontend job:** `npm ci`, `npm run lint`, `npm run build` (Node 24).

**Backend job**, against a real `postgres:17` service:
1. `bash scripts/install_hermes.sh`, then `uv sync --locked` (fails if `uv.lock` is out of date)
2. `uv run pytest` (the AI database tests are skipped, see [TODO.md](TODO.md))
3. `alembic upgrade head` then `alembic check` (fails if a model changed without a migration)
4. A smoke test: creates an admin with a random password (`create_admin --password-stdin`), seeds the catalog, starts uvicorn, checks that `/api/conversations` gives 401 without a login, logs in, expects 14 products and 0 conversations, sends one signed simulated Messenger DM, then expects 1 conversation and 1 customer.

## What Deploy does

1. **CI** (the same workflow).
2. **Detect changes**: `backend/**` or `render.yaml` → backend; `frontend/**` → frontend. A manual run deploys both.
3. **Backend → Render:** installs the Render CLI (pinned `2.43.0`, checksum-verified), runs `render deploys create <service> --commit <sha> --wait`, then checks `/health` and that a login with a made-up email gives **401** (proving the database answers).
4. **Frontend → Vercel:** `vercel pull`, `vercel build --prod`, `vercel deploy --prebuilt --prod` (CLI pinned `65.17.0`), then checks the site loads and that `/api/auth/me` gives **401** through the `/api` rewrite.

Render's auto-deploy is off (`autoDeployTrigger: "off"` in render.yaml) and Vercel's Git deploys are off (`"git": {"deploymentEnabled": false}` in vercel.json), so only this workflow deploys.

## Render (backend)

From [render.yaml](../render.yaml): service `omnishop-api`, free plan, region `oregon`, root `backend`.
- **Build:** `pip install uv && bash scripts/install_hermes.sh && uv sync --locked --no-dev && (.venv/bin/python -m compileall -q -x '/(tests|apps)/' .venv/lib vendor/hermes-agent || true) && .venv/bin/alembic upgrade head`. `compileall` keeps the first AI reply from taking minutes on 0.1 CPU. Migrations run at the end of the build, once per deploy. If one fails, the deploy fails and the old version keeps running. They're in the build because Render's pre-deploy command is only for paid services ([Render deploys](https://render.com/docs/deploys)).
- **Start:** `.venv/bin/uvicorn main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips="*"`. Health check: `/health`.
- **Free plan:** spins down after 15 minutes without traffic and takes about a minute to wake ([Render free](https://render.com/docs/free)). Open the site a minute before a demo.
- **Don't use Render's free Postgres:** it expires 30 days after creation ([Render free](https://render.com/docs/free)). That's why the database is on Neon.

## Vercel (frontend)

- The browser only talks to Vercel. [vercel.json](../frontend/vercel.json) sends `/api/*` to `https://omnishop-api.onrender.com/api/*` and everything else to `index.html` (so React Router's URLs work on refresh). Same origin means the login cookie works without CORS tricks.
- The Vercel project's Root Directory is `frontend`, so `deploy.yml` runs the CLI from the repo root *(not checked)*. Node 24 is also set in Vercel's project settings *(not checked)*.
- The Render address is hardcoded in vercel.json. It's only right if the name `omnishop-api` was free when the service was created. Check it on the first deploy.

## Neon (database)

- Neon and Render are both in AWS US West 2 (Oregon) *(not checked)*.
- **Connection string:** Neon → your project → **Connect**, with connection pooling **off** (no `-pooler` in the host). The same value goes in Render's `DATABASE_URL`. Keep it in double quotes in a shell: it contains `?` and `&`.
- **First admin** (Neon starts empty), from your own computer:
  ```bash
  cd backend
  DATABASE_URL="<Neon connection string>" uv run python -m modules.agents.create_admin "Full Name" email@example.com
  ```
  These commands read the other settings from `backend/.env`. Without one, also put `ALLOWED_ORIGINS=x SECRET_KEY=<32+ characters>` before `uv run`.
- **Migrations by hand** (e.g. before the first deploy): `DATABASE_URL="<Neon connection string>" uv run alembic upgrade head`.
- **No sample data on Neon:** `db.seed` refuses non-local databases. Add products on the Products page.
- **Look at the data:** Neon Console → SQL Editor ([Neon SQL editor](https://neon.com/docs/get-started/query-with-neon-sql-editor)).
- Product images are stored in Postgres (up to 2 MB each) against Neon's free storage limit. Watch the size.

| Error | Fix |
|---|---|
| `password authentication failed` | The string was copied incompletely |
| `zsh: no matches found` / `parse error` | The double quotes are missing |
| `could not translate host name` | Internet connection, or a wrong string |
| `The database has no tables yet` | `uv run alembic upgrade head` first |

## Where settings and secrets live

| Value | Where |
|---|---|
| `DATABASE_URL`, `ALLOWED_ORIGINS` (the Vercel URL) | Render → omnishop-api → Environment (`sync: false` in render.yaml) |
| `SECRET_KEY` | Render makes it once (`generateValue: true`) |
| `META_*`, `FACEBOOK_PAGE_ACCESS_TOKEN`, `WHATSAPP_*`, `OPENROUTER_API_KEY`, `HERMES_HOME`, `OMNISHOP_MODEL` | Render → Environment. Listed in render.yaml except `OMNISHOP_MODEL`; `HERMES_HOME` has its value there. Type the others into the dashboard yourself. |
| `RENDER_API_KEY`, `VERCEL_TOKEN` | GitHub → Settings → Environments → `production` → secrets (named in deploy.yml) |
| `RENDER_SERVICE_ID`, `BACKEND_URL`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `FRONTEND_URL` | same environment → **variables** (deploy.yml reads them as `vars.`) |

Never set `DEBUG` on Render: it makes `/docs` public.

## Before the first real deploy

These are in [TODO.md](TODO.md); they're here so you don't miss them:
1. Hermes now installs during the Render build. After the first deploy, send one AI message and watch the memory: the free plan has 512 MB.
2. Set the values of the env vars listed in render.yaml in the Render dashboard.
3. Update Render's `DATABASE_URL`: the Neon password was reset on 2026-12-23 and Render still has the old one (from the old status file; *not checked*).
4. Move the Meta Callback URLs to Render ([META_SETUP.md → Part D](META_SETUP.md#part-d-production)).

## Versions

Node 24 (CI, deploy), Python 3.14 (`.python-version`, `PYTHON_VERSION=3.14.10` in render.yaml), Hermes v1.0.4 (`backend/scripts/install_hermes.sh`), Postgres 17 (docker-compose, CI), Render CLI 2.43.0, Vercel CLI 65.17.0. TypeScript is pinned to `~6.0.3`, and Dependabot skips TypeScript 7 and `@types/node` majors, because typescript-eslint 8 didn't support TypeScript 7 when the project was created.
