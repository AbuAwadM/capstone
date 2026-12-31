# OmniShop AI Agent — bilingual and image update

## Scope

This patch addresses the AI-agent part of the Technical Checkpoint (FR9):
Arabic/English customer assistance; verified product discovery, price/availability,
authorized order information and off-topic refusal. Existing sales summaries,
authorization, checkout, and human handoff remain in place. Dashboard analytics
(FR5), notifications (FR8), audio and unrelated application features are not changed.

## What changed

- `localization.py`: matching reply language; deterministic bilingual reset,
  service failures, image recovery and off-topic replies.
- `prompts.py`, `guardrails.py`, `response_safety.py`: bilingual instructions,
  common Arabic/English abuse and prompt injection patterns, no internal tool names
  in ordinary replies. Pattern checks and instructions are layers of protection,
  not guarantees against all adversarial inputs or hallucinations.
- `vision.py`, `media.py`: actual JPEG/PNG/WebP input (up to 2 MiB, one
  image per message), validate and remove metadata, then send image to a separate
  OpenRouter multimodal request with no tools. The observation is only an
  untrusted product search hint; current pricing, availability and order status
  still come from authorized OmniShop tools. No exact visual-product matching
  claim; unclear photos produce a clarification/recovery reply. No audio.
- `webhooks.py`: signed WhatsApp/Messenger/Instagram private chats store an
  image reference from the verified event. No arbitrary customer image URLs
  are downloaded. Expired/unavailable Meta references require a resend.
- `session_reset.py`: exact command reset, /reset, ريست, إعادة المحادثة
  and similar listed variants atomically establish an AI context boundary.
  Messages, orders and customer identity are retained; old quotes cannot
  be confirmed via a reset context; reset never resumes paused AI or
  clears abuse history. An admin assistant reset clears browser-held history.
- `auto_reply.py`: opt-in automatic delivery after a verified webhook commits.
  Review First stays manual; only private active Auto-Send conversations
  get an automatic reply, with durable per-message delivery claim and
  duplicate/stale checks. No automatic retry after ambiguous channel delivery.
  The background task is best-effort, not a durable job queue: a process crash
  may leave a claimed/unsent response for manual review.
- Agent Console: admin-only Business AI Assistant with image attachment,
  Arabic/English text and reset, plus generate/edit/send/discard review drafts.
  The backend rejects stale AI drafts. Human messages remain available.
- Database: two new private tables (`ai_message_images`, `ai_reply_attempts`).
  Existing `ai_conversation_resets` table continues to track context. Existing
  create_tables() creates the new tables at startup; no destructive migration.

## Runtime configuration

Use the existing combined Python/Hermes environment as in DEPLOYMENT.md.
Pillow 13.0.0 is already the pinned upstream Hermes override. Set the variables
in the launching shell or deployment environment (not in Git).

```bash
export HERMES_HOME="$HOME/.omnishop-hermes"
# Type a valid key; silent input intentionally does not display it.
read -rsp "OpenRouter API key: " OPENROUTER_API_KEY; echo
export OPENROUTER_API_KEY
export OMNISHOP_MODEL="openrouter/free"
export OMNISHOP_VISION_MODEL="openrouter/free"
# Start with Review First/manual testing; no real outbound Meta messages.
export OMNISHOP_ENABLE_AUTO_SEND=0
python main.py
```

Hermes still uses 5 iterations and a 60-second run budget. The vision call is
separate. Free-model routing is not itself a fixed model or a guarantee of
availability. For reliable production use, select a tested tool-capable text
model and an image-capable vision model, and review provider privacy, spending
limits and policies. Vision sends the sanitized image to OpenRouter; do not
test with personal documents or sensitive photos. The requested privacy
routing setting may limit available providers; choose a verified compatible
vision model if free routing cannot serve a request.

Enable `OMNISHOP_ENABLE_AUTO_SEND=1` only after team approval and an isolated
signed webhook/channel test. This enables real outbound messages from the
configured Meta accounts, so test with a dedicated/test customer account.
Review First is the default conversation mode for new chats. Send an incoming
message after switching to Auto-Send; old messages are not replayed.

## Verification

Run the AI suite with an isolated test database only (see DEPLOYMENT.md).
Never point the isolated test suite at the production database or existing data.

The new test file, `tests/test_bilingual_media_reset.py`, uses its own
temporary SQLite databases and mocks provider delivery and vision calls.
Real PostgreSQL row locking, live Hermes inference, OpenRouter vision model
availability, and real Meta media download/delivery need local end-to-end tests.

Manual checks:
- Login as admin, Agent Console > Business AI Assistant; ask in each language.
- Ask about categories, actual product price/stock and an authorized order.
- Upload a small sample product photo with and without text. Test invalid
  format and oversized image; no raw tool calls/errors should appear.
- Type reset after providing a test detail and ask what you said before.
- For a private customer chat, Generate AI reply, Edit/Send or Discard.
- Verify a new customer message invalidates the old draft.
- Verify unrelated requests and injection attempts get safe refusals.
- Test reset on an already-paused chat; AI must stay paused.
- Check provider failures using an isolated local shell with unavailable
  credentials (not by revoking shared keys).
- With local/test Meta credentials only, enable Auto-Send and test messages
  in each language, image, reset, then human pause. Avoid duplicate messages
  and verify reply rows in the inbox.
