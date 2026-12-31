# The AI agent

How the AI in [backend/integrations/ai_agent/](../backend/integrations/ai_agent) works, what it may do, and how the rest of the app calls it. Merged from the agent's old README, DEPLOYMENT and INTEGRATION_CONTRACT files and checked against the code on 2026-12-25. Where those files disagreed with the code, the code wins (see [What changed from the old AI docs](#what-changed-from-the-old-ai-docs)).

Setup (OpenRouter key, Hermes folder, install): [SETUP.md → 2.5](SETUP.md#25-set-up-the-ai-agent).

## In one paragraph

The agent runs **inside the backend process**. It uses the **Hermes** agent runtime (v1.0.4) to call a model on **OpenRouter** (default `openrouter/free`, or `OMNISHOP_MODEL`). The model can only use a small set of **business tools** that read the shop's database, and which tools it gets depends on who is asking. Simple questions (payment, "what do you sell?") and order confirmations are answered by plain code, without the model. The AI never sends messages itself: the caller decides what happens to the reply.

## Who can ask, and what it can see

The caller builds an `ActorContext` ([guardrails.py](../backend/integrations/ai_agent/guardrails.py)) from the logged-in user or the stored conversation. **It's never taken from the request body.**

| Actor | Comes from | Tools |
|---|---|---|
| `customer` | the conversation's customer, in `generate` and `auto_reply` | `search_products`, `list_categories`, `get_product_summary`, `get_order_status`, `get_order_summary`, `get_my_orders`, `prepare_order` (only their own orders; product availability as yes/no, never stock counts) |
| `admin` | the logged-in admin, in `/api/ai/ask` | `search_products`, `get_product_summary`, `get_customer_summary`, `get_customer_order_summary`, `get_sales_summary` |
| `agent` | (no REST route uses it today) | the admin tools whose permission the agent has, except sales |

Hermes' own general-purpose tools are never exposed. [hermes_runtime.py](../backend/integrations/ai_agent/hermes_runtime.py) checks that the agent got exactly the allowed tools and refuses to run otherwise. Requests are run one at a time (a lock), with at most 5 tool iterations and a 60-second budget.

## How a customer message is answered

`ask_agent` in [service.py](../backend/integrations/ai_agent/service.py), in order:
1. Checks the message is the latest stored customer message of that conversation, and that the AI may answer (not closed, not paused, after any reset).
2. **Abuse check** (rule-based patterns): the first two abusive messages get a warning, the third pauses the AI on that conversation (`ai_paused`). A human can still answer.
3. Without the model: **CONFIRM ORDER** → places the order ([checkout](#checkout)); a payment question → "cash on delivery only"; "what do you sell?" → the list of visible categories.
4. Otherwise Hermes answers, using the last messages as history ([memory.py](../backend/integrations/ai_agent/memory.py)). If the model called `prepare_order`, the reply is replaced by the exact quote.
5. The reply is filtered for leaked instructions ([response_safety.py](../backend/integrations/ai_agent/response_safety.py)). The conversation state is checked again; if it changed meanwhile, nothing is returned.

Prompt-injection detection and the reply filter are defence in depth, not a guarantee. The real protection is that identity, permissions and checkout are enforced in code.

## Endpoints

All need a login ([router.py](../backend/integrations/ai_agent/router.py)).

| Method and path | Who | Body | Does |
|---|---|---|---|
| `POST /api/ai/ask` | admins only | `{"message": "...", "history": [...]}` | The AI Assistant in the Agent Console. Stateless. |
| `POST /api/ai/conversations/{id}/generate` | any logged-in agent | `{"message_id": 123}` | A reply to that conversation's latest customer message. **Used by `auto_reply`; the frontend doesn't call it yet** (AI drafts, [TODO.md](TODO.md)). |
| `PATCH /api/ai/conversations/{id}/mode` | `switchAiMode` | `{"ai_mode": "review_first" \| "auto_send"}` | Changes the mode |
| `PATCH /api/ai/conversations/{id}/pause` | `switchAiMode` | `{"ai_paused": true}` | Pauses or resumes the AI |
| `POST /api/ai/conversations/{id}/reset` | `switchAiMode` | none | Fresh AI memory without deleting anything; returns `{"conversation_id", "reset_through_message_id"}` |

The frontend's conversation header changes the mode and pause through `PATCH /api/conversations/{id}` instead, which checks the same permission.

**Response** (from `ask` and `generate`):
```json
{"reply": "...", "action": "reply", "ai_mode": "review_first", "abuse_count": 0, "pause_requested": false, "requires_review": true}
```
`action` is one of `reply`, `warn_customer`, `pause_ai`, `reject_request`, `ai_unavailable`. A runtime failure becomes HTTP **503**. Other codes: 401 not logged in, 403 no permission, 404 no such conversation, 409 closed, paused, reset or a newer message arrived (refresh and try again), 422 bad body.

**`/ask` history rules:** send at most the last 10 earlier messages, oldest first, roles `user` and `assistant` only, each up to 2000 characters, not including the current message. Keep it per admin and clear it on logout. Never send customer chats to it. History is untrusted context, not proof of anything.

## Modes: who sends the reply

| Mode | What happens |
|---|---|
| `review_first` (default) | After each customer message the AI writes a draft (`ai_reply_attempts`), shown in the Agent Console. Nothing is sent until a human agent sends it. Not in the Test Customer's chat. |
| `auto_send` | After each customer message, `auto_reply` ([ai_agent/auto_reply.py](../backend/integrations/ai_agent/auto_reply.py)) generates the reply and sends it on Messenger or Instagram. On WhatsApp and the Test Customer it's only saved. Never on comments. |

If the AI fails, an Auto-Send customer gets a short "service unavailable" message; in Review First there is no draft, and the human agent writes the reply. Errors never break the webhook.

## Checkout

[checkout.py](../backend/integrations/ai_agent/checkout.py), table `ai_order_drafts`.

1. The model calls `prepare_order` with items and the delivery details. The code (not the model) builds a **quote** from current prices and the flat delivery fee (`DEFAULT_DELIVERY_FEE = 3` in [orders/service.py](../backend/modules/orders/service.py)), saves it, and the quote is sent word for word. It ends with "Reply CONFIRM ORDER within 15 minutes".
2. The customer replies `CONFIRM ORDER` (also `confirm`, with harmless punctuation; negations don't count).
3. The code checks: the quote was sent unchanged, it's under 15 minutes old, nothing else was said in between (otherwise it offers the same quote again), prices and fee are unchanged, products are visible and in stock.
4. It creates the order with the normal order service (stock goes down) in the same transaction as the draft, so a repeated confirmation returns the same order. Status `pending`, payment `unpaid`, source `ai`.
5. The customer gets a one-line receipt: order number, total, status, cash on delivery, expected delivery.

Expected delivery comes from `OMNISHOP_DELIVERY_DAYS` (Amman time zone) and is empty if that's unset. Prices show `OMNISHOP_CURRENCY` if set. Neither can go in `.env` today ([SETUP.md → 2.3](SETUP.md#23-fill-in-backendenv)).

## Sales numbers

`get_sales_summary` counts **paid and delivered** orders. Product revenue = stored item price × quantity. Best and worst sellers are ranked by units sold among products with sales. "Total collected" includes delivery fees.

## Tests

- `backend/integrations/ai_agent/tests/` run with the rest: `cd backend && uv run pytest -q`.
- `test_api.py` and `test_database_integration.py` (45 tests) are **skipped** unless `DATABASE_URL` points to a database named `omnishop_agent_test`. To run them, create that database, build it with `DATABASE_URL=<that database> uv run alembic upgrade head`, then run pytest with the same `DATABASE_URL`. **Never point them at a real database**: their fixtures delete data.
- Tests don't call OpenRouter; Hermes is replaced by fakes.

## Hermes install notes

From the old DEPLOYMENT.md. Not re-tested.
- It was tested on Ubuntu WSL with **Python 3.14** and Hermes **v1.0.4**, with Hermes' dependencies resolved together with the backend's: `uv pip compile pyproject.toml <hermes>/pyproject.toml --override <hermes overrides>`, then `uv pip sync`, then `uv pip install --no-deps -e <hermes>`.
- The project itself runs **Python 3.12** ([.python-version](../backend/.python-version)), and on this machine Hermes runs on 3.12 too. The old notes say Hermes accepts Python ≥ 3.11.
- Known conflict: Hermes v1.0.4 overrides Pillow to 13.0.0 while `browser-harness` 0.1.13 pins 12.3.0, so `uv pip check` reports one incompatibility. Browser tools aren't used.
- Hermes isn't in `pyproject.toml` or `uv.lock`, so `uv sync` removes it and Render can't install it. This is the top item in [TODO.md](TODO.md).

## What changed from the old AI docs

| Old docs said | The code says |
|---|---|
| Python 3.14 | the project is 3.12 |
| 8 business tools | 10 tools: `list_categories` and `prepare_order` were added; customers get 7, admins 5 |
| "Remaining dependencies": outbound delivery, automatic invocation after incoming messages | both exist now (`auto_reply`). Still missing: the draft and approval UI. |
| `ai_order_drafts` is "registered automatically at app startup" | tables come only from Alembic migrations |
| 109 tests passed | the whole backend: 313 passed, 45 skipped (2026-12-25) |
| set `OMNISHOP_CURRENCY` / `OMNISHOP_DELIVERY_DAYS` in the environment | true, but not in `.env` (the backend refuses to start) |
