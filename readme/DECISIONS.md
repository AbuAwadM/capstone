# Decisions

What was decided in planning, and the agreed specs for features not built yet. From the old PLANNING_NOTES.md and PROJECT_STATUS.md (2026-12-22/23), trimmed on 2026-12-25. Open questions are at the bottom of [TODO.md](TODO.md).

## Already decided (don't reopen without a reason)

- **Payment:** cash on delivery only. An order becomes paid when it's delivered ([orders/service.py](../backend/modules/orders/service.py)).
- **Stock** changes by itself: down when an order is placed, back up when it's cancelled or returned.
- **The AI can see out-of-stock products** (it tells customers "not available", never the count).
- **Customers only come from channels.** Nobody types them in, not even locally. No demo logins, no fake chats; the seed adds products only.
- **Roles:** Admin and Agent. Agent permissions should be configurable (hardcoded for now in `AGENT_ROLE_PERMISSIONS`).
- **The admin chooses the AI provider** (not built; depends on the Render decision).
- **Notifications** are in-app only.
- **Free services only.**
- **Never commit without asking.**
- **Posts** (publishing and promotions): dropped for now.
- **Facebook/Instagram comments and publishing the Meta app:** postponed, to be done together ([META_SETUP.md](META_SETUP.md#comments-and-publishing-postponed)).

## 1. Database

- **Alembic builds every table** (done 2026-12-22). The app, the seed and `create_admin` never create tables. Render runs `alembic upgrade head` at the end of its build, because the pre-deploy step is paid-only and the start command would rerun it on every wake-up.
- The local database is disposable. Real data lives only on Neon. Both were emptied and rebuilt by Alembic on 2026-12-22; Neon has one admin.
- **Product images stay in Postgres** (`product_images`, up to 2 MB each). Cloudinary and a GitHub image repo were considered and rejected. Watch Neon's free storage.
- **`CommentThread` stays a separate table**, even though with Alembic it could be columns on `conversations`. No need to change it.
- **Login throttling in memory** ([login_limit.py](../backend/modules/auth/login_limit.py)) is fine for one free instance.

## 2. How data gets into the app

- First admin: `create_admin` ([SETUP.md → 2.4](SETUP.md#24-build-the-database)). Everyone else: invite link from the Agents page.
- Products and categories: typed in on the Products page (CSV import later, §7). Locally, `db.seed` adds a sample catalog.
- Customers, conversations and orders: only from channels, the AI and agents. Locally: the simulator, the Test Customer chat, or real DMs through the tunnel.

## 3. Store settings: one source of truth

**Problem:** store information lives in three places: the AI reads `OMNISHOP_CURRENCY` and `OMNISHOP_DELIVERY_DAYS` from the environment, the Settings page shows dummy JSON, and the frontend formats every price as USD.

**Agreed:**
- A one-row `store_settings` table, added by an Alembic migration, with defaults filled in on first start: store name, currency, delivery days, delivery fee per city, free-delivery threshold, low-stock threshold, AI provider, Agent permissions.
- `GET`/`PUT /api/settings`, admins only. The Settings page, the AI (`shop_policy.py`) and price formatting all read it.
- **API keys stay in environment variables.** Only the chosen provider goes in the table. The Settings page shows keys as "connected / not connected".
- FAQ table (question/answer pairs for the AI): postponed.

## 4. Frontend pages on dummy data

- Dashboard: take the welcome name from the logged-in agent; show an empty state until a dashboard endpoint exists.
- Settings: an empty or "not saved yet" state until `/api/settings` exists.
- AI agents (Agents page): an empty state until they have a backend.
- Delete the unused `dummyAiDrafts.json` and `dummyInsightsData.json`.

### 5. AI sends product pictures (agreed)

- When a customer asks about a product, the AI replies with its picture.
- Images are served by `GET /api/products/{id}/image`, which needs a login, so Meta can't fetch it. Add a **public, no-login** route (e.g. `GET /public/products/{id}/image`) that serves only images of existing products.
- Messenger and Instagram: reply text plus the image link. WhatsApp: no images. Products without an image: text only.
- Risk: Render's free tier sleeps, so Meta's first download may time out. If so, upload the image bytes to each channel instead.
- Tests: the public route serves only existing products' images; the AI reply includes the image when there is one.

## 6. AI runtime on Render (undecided)

Hermes is installed by hand from the gitignored `backend/vendor/hermes-agent` (434 MB) and isn't in `pyproject.toml`, so Render can't install it. It accepts Python ≥ 3.11; the risk is its size against Render's 512 MB of RAM.
- **A:** keep Hermes, as a git dependency.
- **B (recommended in the planning notes):** our own small tool-calling loop against an OpenAI-compatible API. Smaller, and it lets the admin choose the provider.
- **C:** OpenRouter only.

### 7. Product CSV import (agreed)

- Admins (`manageProducts`) upload a CSV on the Products page.
- Columns: `sku, name, description, category, price, stock_quantity, visible_to_ai`. No images; add them per product afterwards.
- An unknown category is created. `price` is an integer, in the same unit as the Products page.
- **All or nothing:** any invalid row → nothing saved, and each bad row is shown with the reason.
- An existing SKU updates that product (so a CSV can change prices or stock in bulk). No SKU or a new SKU creates one.
- Before saving, show a preview: "X new, Y updated, Z errors".

## 8. Project tooling

- **Created with** `npm create vite@latest` (React, TypeScript, ESLint). TypeScript is pinned to `~6.0.3` because typescript-eslint 8 didn't support TypeScript 7; Dependabot skips TypeScript 7 and `@types/node` majors.
- **Styling:** Tailwind CSS v4 through `@tailwindcss/vite`. Bootstrap was tried and removed. shadcn/ui was discussed but isn't installed.
- **One `.gitignore` per app** (`frontend/`, `backend/`) plus a root one for shared entries.
- **Same origin in production:** the browser only talks to Vercel, which forwards `/api/*` to Render.
- **VS Code:** select `backend/.venv/bin/python` as the interpreter.
