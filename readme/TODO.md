# TODO

Most important first. One line each; details are in the linked file. Tick a box when it's merged. Last updated 2026-12-25.

## Now: fixes

- [ ] Decide how the AI runs on Render (Hermes isn't a dependency, so it can't be installed there, and `uv sync` removes it locally): keep Hermes as a git dependency, or replace it with a small tool-calling loop against an OpenAI-compatible API (recommended in the old notes, and it would also give the admin a provider choice). [AI_AGENT.md](AI_AGENT.md#hermes-install-notes)
- [ ] Save WhatsApp messages from users without a phone number (`from` missing) instead of dropping them. [CODE_REVIEW.md R1](CODE_REVIEW.md#bugs-and-risks)
- [ ] Decide whether humans may reply on WhatsApp, and make the code and docs agree. [R2](CODE_REVIEW.md#bugs-and-risks)
- [ ] Answer 409 instead of 500 when a customer has no identity on the conversation's channel. [R3](CODE_REVIEW.md#bugs-and-risks)
- [ ] Make `OMNISHOP_CURRENCY` / `OMNISHOP_DELIVERY_DAYS` work from `.env` (optional `Settings` fields) until the settings table exists. [R4](CODE_REVIEW.md#bugs-and-risks)

## Before the first real deploy

- [ ] Add every backend env var to [render.yaml](../render.yaml) with `sync: false`, and set them in Render. [DEPLOYMENT.md](DEPLOYMENT.md#where-settings-and-secrets-live)
- [ ] Put the new Neon password in Render's `DATABASE_URL`. [DEPLOYMENT.md](DEPLOYMENT.md#before-the-first-real-deploy)
- [ ] Check the Render address in [frontend/vercel.json](../frontend/vercel.json).
- [ ] Move the Meta Callback URLs to Render and re-test. [META_SETUP.md → Part D](META_SETUP.md#part-d-production)
- [ ] Restrict the Test Customer routes to admins (or to `DEBUG`). [R6](CODE_REVIEW.md#bugs-and-risks)

## Code cleanup (small, mechanical)

- [ ] Share `DbSession`, `utc_now`, `ORMModel`, `UTCDateTime`, the Meta signature check and the Graph API URL. [S1, S2, S4, M3, S9](CODE_REVIEW.md#s-repeated-code-that-should-be-shared)
- [ ] Add Ruff to the backend and CI. [T1](CODE_REVIEW.md#t-missing-tooling-and-tests)
- [ ] Move the products and conversations logic from routers into `service.py`, with the shared helpers. [M1, M5, S3, S5, S6](CODE_REVIEW.md#m-code-in-the-wrong-place)
- [ ] Frontend: one set of fetch helpers in `api/client.ts`; use the backend's stock `status`. [S10, S11](CODE_REVIEW.md#s-repeated-code-that-should-be-shared)
- [ ] Delete dead code, empty placeholder files, unused assets and dummy JSON. [U1–U11](CODE_REVIEW.md#u-unused-or-empty)
- [ ] Fix the two deprecation warnings. [T4](CODE_REVIEW.md#t-missing-tooling-and-tests)

## Orders and store settings

- [ ] A one-row `store_settings` table + `GET`/`PUT /api/settings` (admins): store name, currency, delivery days, city delivery fees, free-delivery threshold, low-stock threshold, AI provider, Agent permissions. [DECISIONS.md §3](DECISIONS.md#3-store-settings-one-source-of-truth)
- [ ] Make the Settings page load and save it; show channel and API keys as "connected / not connected" instead of fields that store nothing.
- [ ] Delivery fee by city and a free-delivery threshold, instead of the flat `DEFAULT_DELIVERY_FEE`.
- [ ] Save the currency on each order (`orders.currency`) and use it in quotes, receipts and the frontend (today always USD).
- [ ] Fill in the expected delivery date on AI orders, and show it in the quote.
- [ ] Send the customer a full receipt after CONFIRM ORDER: items, quantities, prices, delivery fee, recipient, phone, address, expected date.
- [ ] Message the customer when an order's status changes.

## AI and the Agent Console

- [ ] AI drafts for human agents: call `POST /api/ai/conversations/{id}/generate` from the Agent Console (TODO at `AgentConsolePage.tsx:166`). [AI_AGENT.md](AI_AGENT.md#modes-who-sends-the-reply)
- [ ] Let the AI send product pictures through a public image route. [DECISIONS.md §5](DECISIONS.md#5-ai-sends-product-pictures-agreed)
- [ ] Let the admin choose the AI provider (after the Render decision).

## Pages still on dummy data

- [ ] Dashboard: a real endpoint, and the admin's name from the login instead of "Mohammad".
- [ ] AI agents on the Agents page: an empty state until they have a backend.

## Tests

- [ ] Run the 45 skipped AI database tests in CI. [T2](CODE_REVIEW.md#t-missing-tooling-and-tests)
- [ ] Tests for the dashboard and settings endpoints when they exist.
- [ ] A few frontend unit tests (Vitest) for the pure helpers. [T3](CODE_REVIEW.md#t-missing-tooling-and-tests)

## Later

- [ ] Facebook and Instagram comments, and publishing the Meta app. [META_SETUP.md](META_SETUP.md#comments-and-publishing-postponed)
- [ ] Product CSV import. [DECISIONS.md §7](DECISIONS.md#7-product-csv-import-agreed)
- [ ] FAQ / knowledge table for the AI.
- [ ] Telegram, or hide it from the frontend.

---

## Open questions (need your answer)

1. **WhatsApp:** has it been tested with real messages? Which Meta app holds it, and should humans be able to reply (R2)?
2. **Is anything deployed?** The old README says "Nothing is on Render yet", but also lists live URLs. Is the Render service running, and on which commit?
3. **Was the Neon password updated in Render?** The 2026-12-23 notes say it still had the old one.
4. **The `Suppliers` leftovers** (`backend/modules/suppliers/`, `frontend/src/pages/Suppliers/`): abandoned, or planned?
5. **Telegram:** build it or hide it?
6. **`dashboard` and `settings` placeholder modules:** delete until built, or keep as reminders?
7. **Hermes on a new computer:** the setup steps were never tried from scratch here. Do you have a working install recipe beyond `uv pip install -e vendor/hermes-agent`?
8. **The live Vercel URL** `capstone-gray-seven.vercel.app` and the Render name `omnishop-api`: still correct?
