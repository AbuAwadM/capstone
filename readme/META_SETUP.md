# Connecting Messenger, Instagram and WhatsApp

How to set up the Meta side so customers' messages reach OmniShop and replies go back.

- **Part A**: one Meta app for **Messenger and Instagram** (accounts, Page, app, permissions, a token that doesn't expire).
- **Part B**: receive real messages on your own computer through a safe tunnel, connect the webhooks, test.
- **Part C**: **WhatsApp**, which uses a separate Meta app.
- **Part D**: moving the webhooks to production.
- **Part E**: a separate test app, so local testing and production don't share webhooks.

Sources: Meta's official docs, linked at each step. The Messenger and Instagram steps were researched on 18–19 December 2026 and tested with real messages on 19 December 2026 (results kept from the old guide). Key facts were re-checked on 25 December 2026. Meta changes its dashboard often: when a menu name doesn't match, use the **Check** under each step, which proves the step worked whatever the menu is called.

**Never put secrets in git, chat, screenshots or a shared doc.** Keep the App Secret, tokens and verify tokens in a password manager.

---

## What the code expects

| Channel | Webhook route | Signature checked with | Replies sent with | Code |
|---|---|---|---|---|
| Messenger | `/api/webhooks/facebook` | `META_APP_SECRET` | `FACEBOOK_PAGE_ACCESS_TOKEN`, `POST /me/messages` | [webhooks.py](../backend/modules/conversations/webhooks.py), [channels/facebook.py](../backend/integrations/channels/facebook.py) |
| Instagram DMs | `/api/webhooks/instagram` | `META_APP_SECRET` | the same Page token, `POST /me/messages` | [channels/instagram.py](../backend/integrations/channels/instagram.py) |
| WhatsApp | `/api/webhooks/whatsapp` | `WHATSAPP_APP_SECRET` | `WHATSAPP_ACCESS_TOKEN`, `POST /{WHATSAPP_PHONE_NUMBER_ID}/messages` | [channels/whatsapp.py](../backend/integrations/channels/whatsapp.py) |
| Facebook / Instagram comments | same routes as above | same | `POST /{comment-id}/comments` or `/replies` | coded, tested with simulated events only, **postponed** ([below](#comments-and-publishing-postponed)) |

How the routes behave (all in [webhooks.py](../backend/modules/conversations/webhooks.py)):
- **GET** (Meta checks the URL once, when you save it): compares `hub.verify_token` with `META_VERIFY_TOKEN` (or `WHATSAPP_VERIFY_TOKEN`) and sends back `hub.challenge`. Wrong token: 403.
- **POST** (every event): checks `X-Hub-Signature-256` (HMAC-SHA256 of the raw body with the app secret, which is how Meta signs: [Messenger webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks)). **An empty secret refuses everything.** Then it saves the customer, conversation and message, skips IDs it has seen (`processed_webhooks`), answers 200, and lets the AI answer in the background.
- The code calls Graph API **v23.0**, which Meta lists as available until **8 October 2027**. The newest version listed is v26.0 ([versions](https://developers.facebook.com/docs/graph-api/changelog/versions)).

**Two Meta apps:** Messenger and Instagram share one app (`META_*` values). WhatsApp has its own (`WHATSAPP_*` values). Once production is live, add a separate **test app** for local work: [Part E](#part-e-a-separate-test-app-for-local-work).

**Testing without Meta:** [SETUP.md → 1.4](SETUP.md#14-get-customers-chats-and-orders) explains the simulator, which sends correctly signed fake events through the same routes.

---

## Part A: Messenger and Instagram

### What you need

- A Gmail account for the shop.
- A phone that can receive SMS (Meta developer registration sends a code to your phone and email: [register](https://developers.facebook.com/documentation/development/register)).
- The Instagram app on a phone (Step A6 is only documented for the app).
- **A second real person** with their own Facebook account, to play the Messenger customer. Facebook allows one personal account per person ([Terms](https://www.facebook.com/terms)); a second, fake account is a common reason Facebook disables accounts, and that takes the Page and app down too. For Instagram you can play the customer yourself with a second Instagram account.
- About 3–4 hours, mostly waiting for codes and invites.

**Names used below:** Page **OmniShop Capstone Store**, Instagram shop account **`omnishop.capstone`** (or a variant if taken), Meta app **OmniShop Channels**. Meta usually rejects app names that contain its brand names (Facebook, Instagram, Messenger, Meta, WhatsApp).

**Values you'll collect:**

| Value | Secret? | Step |
|---|---|---|
| App ID | no | A7 |
| App Secret | **yes** → `META_APP_SECRET` | A8 |
| Page ID, Instagram account ID | no | A11 |
| Long-lived Page token | **yes** → `FACEBOOK_PAGE_ACCESS_TOKEN` | A12 |
| Verify token | **yes** → `META_VERIFY_TOKEN` | B1 |

### How the pieces connect

```
 Your Facebook account ── admin of ──► Facebook Page ── linked to ──► Instagram professional account
        │ owns
        ▼
 Meta app "OmniShop Channels" (Development mode, no business portfolio)
        │ one long-lived Page token works for the Page AND the linked Instagram account
        ▼
 Webhooks:  Page object, field messages       → /api/webhooks/facebook
            Instagram object, field messages  → /api/webhooks/instagram
```

This is Meta's "Instagram API with **Facebook Login**" setup, which the code uses. It needs a professional Instagram account linked to a Facebook Page ([Instagram messaging: get started](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/get-started)). The "Instagram Login" setup uses a different host (`graph.instagram.com`) and tokens that last 60 days ([Instagram overview](https://developers.facebook.com/docs/instagram-platform/overview)), so it doesn't fit this code.

### A1. Facebook account

Use your existing personal account if you have one. Otherwise sign up at https://www.facebook.com/r.php with your real name (Facebook requires it) and the shop's Gmail. Add a phone number and turn on two-factor authentication in **Accounts Center → Password and security**.

**Check:** https://www.facebook.com/me opens your profile.

### A2. Register as a Meta developer

Go to https://developers.facebook.com/async/registration, accept the terms, and enter the codes sent to your phone and email ([register](https://developers.facebook.com/documentation/development/register)).

**Check:** https://developers.facebook.com/apps shows **Create app**.

### A3. Facebook Page

Go to https://www.facebook.com/pages/create, name it `OmniShop Capstone Store`, category `Shopping & retail`, bio "Student capstone project: a demo online shop. Not a real store." Add a profile picture and make **one post** (the comment tests use it).

You must be the Page's admin: the token needs the **MESSAGING** and **MODERATE** tasks ([Messenger webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks)). You'll see them in Step A11.

### A4. Instagram shop account, as a professional account

1. Sign up in the Instagram app with the shop's Gmail and the username `omnishop.capstone`. Add a photo and make one post.
2. **Profile → ☰ → Settings and activity → Account type and tools → Switch to professional account → Business**, category Shopping & retail.
3. Keep the account **public**: private accounts don't get comment notifications, and comments need the media owner to be public ([webhook setup](https://developers.facebook.com/documentation/instagram-platform/webhooks/setup)).

**Check:** your profile shows a **Professional dashboard**.

### A5. Link Instagram to the Page

On facebook.com, switch into the Page (profile picture → the Page) → **Settings & privacy → Settings → Linked accounts → Instagram → Connect account**, log in as the shop's Instagram account, and **allow access to Instagram messages** if asked. (Alternative: Meta Business Suite → Settings → Instagram accounts. If it asks for a business portfolio, use the Facebook path instead.)

**Check:** Step A11's call `{page-id}?fields=instagram_business_account` returns an ID.

### A6. Allow apps to read Instagram messages

In the Instagram app, as the shop account: **Settings → Messages and story replies → Message controls → Connected tools → Allow access to messages: on** ([get started](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/get-started)). Without it, Instagram DMs never reach the app.

### A7. Create the Meta app

Go to https://developers.facebook.com/apps/creation/ ([create an app](https://developers.facebook.com/docs/development/create-an-app)).

1. Name `OmniShop Channels`, contact email the shop's Gmail.
2. **Use cases:** pick **Engage with customers on Messenger from Meta**, then **Manage messaging and content on Instagram**, then **Manage everything on your Page** if it isn't greyed out (it's only needed for Facebook comments). Use cases can't be removed later. Don't pick "Authenticate and request data from users with Facebook Login" or "Create an app without a use case".
3. **Business:** **I don't want to connect a business portfolio yet.** You own the Page and the Instagram account, so none is needed.
4. Finish and open the dashboard.

**Check:** the app is listed at https://developers.facebook.com/apps. Write down the **App ID**. New apps start in Development mode ([app modes](https://developers.facebook.com/docs/development/build-and-test/app-modes)); leave it that way.

### A8. Basic settings and the App Secret

**App settings → Basic** ([basic settings](https://developers.facebook.com/docs/development/create-an-app/app-dashboard/basic-settings)):
- **App Secret → Show**, copy it to your password manager. This is `META_APP_SECRET`.
- Privacy Policy URL, Terms of Service URL and **Data deletion instructions URL**: only needed to publish, but filling them now costs nothing. Publish the text in [PRIVACY_POLICY.md](PRIVACY_POLICY.md) (e.g. as a published Google Doc) and use that one link for all three. Replace `[YOUR CONTACT EMAIL]` first.
- Icon 512–1024 px without Meta logos, category Business, purpose **Yourself or your own business**. **Save changes.**

### A9. Permissions

In Development mode an app can use every permission, but only for people with a role on the app (Standard Access, approved automatically: [access levels](https://developers.facebook.com/docs/graph-api/overview/access-levels)). **No App Review is needed for that.** Add the permissions under **Use cases → Customize → Permissions and features → Add**:

| Use case | Permissions that must end up added | For |
|---|---|---|
| Messenger | `pages_messaging`, `pages_manage_metadata`, `pages_show_list`, `business_management`, `public_profile` (already there); add `pages_read_engagement`, `instagram_basic`, `instagram_manage_messages` | Messenger DMs, customer names, Instagram DMs |
| Instagram (its "API setup with Facebook login" part) | `instagram_basic`, `instagram_manage_messages`, `instagram_manage_comments`, `pages_show_list`, `pages_read_engagement` | Instagram DMs and comments |
| Page | `pages_manage_engagement`, `pages_show_list`, `pages_read_user_content` if offered | Facebook comments |

Instagram DM webhooks need `instagram_basic`, `instagram_manage_messages`, `pages_manage_metadata`, `pages_read_engagement`, `pages_show_list`; comments need `instagram_manage_comments` instead of `instagram_manage_messages` ([webhook fields](https://developers.facebook.com/documentation/instagram-platform/webhooks/fields)). If a use case was greyed out in A7, look for its permissions as optional ones in a use case you do have.

### A10. Test customers (app roles)

In Development mode, webhooks only arrive for people with a role on the app ([Messenger webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks), [Instagram webhooks](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/webhooks)). Most apps can have up to 50 testers ([app roles](https://developers.facebook.com/docs/development/build-and-test/app-roles)).

- **Messenger customer:** **App roles → Roles → Add people → Tester**, type your teammate's name. They accept **on a computer** at https://www.facebook.com/settings/?tab=applications (in this project the invite didn't show in the phone app). **Check:** they're listed as Tester with no "pending" label.
- **Instagram customer:** in the Instagram app, **Add Instagram account → Create new account** (`omnishop.tester…`, personal account), then link it to **your** Facebook account at https://accountscenter.facebook.com → Accounts → Add accounts. Meta doesn't document how an Instagram sender is matched to an app role; this link is what worked here on 19 December 2026. Have it follow the shop account so messages land in the main inbox.

### A11. Get a token and check every ID

Open the Graph API Explorer: https://developers.facebook.com/tools/explorer/ ([guide](https://developers.facebook.com/docs/graph-api/guides/explorer)).

1. **Meta App:** OmniShop Channels. **User or Page:** Get User Access Token.
2. Add these permissions: `pages_show_list`, `pages_messaging`, `pages_manage_metadata`, `pages_read_engagement`, `pages_manage_engagement`, `pages_read_user_content`, `business_management`, `instagram_basic`, `instagram_manage_messages`, `instagram_manage_comments`.
3. **Generate Access Token**. In the Facebook window, select the Page **and** the Instagram account, and allow everything.
4. Run these GET requests:

| Request | Expected | Proves |
|---|---|---|
| `me?fields=id,name` | your name | the token works |
| `me/accounts` | the Page with its `id` (**Page ID**) and `tasks` including `MESSAGING` and `MODERATE` | you're the Page admin |
| `{page-id}?fields=instagram_business_account{id,username}` | an `id` (**Instagram account ID**) and your shop username | A4–A5 worked |
| `me/permissions` | each permission `"status": "granted"` | permissions are granted |

No `instagram_business_account`? The account isn't professional (A4), isn't linked (A5), or wasn't selected in step 3.

### A12. A Page token that doesn't expire

A Page token made from a **long-lived user token** has no expiry date ([long-lived tokens](https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived)). The exchange uses the App Secret, so run it in your own Terminal, not a browser. Copy the user token from A11 first, then paste this block. It asks for three values (the secret and token stay hidden), keeps them out of your shell history, and puts the new token on your clipboard:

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

1. Expect `expires_in` of about 5184000 (60 days): that's the **long-lived user token**.
2. Paste it into the Explorer and run `me/accounts`. The `access_token` next to your Page is the **long-lived Page token** → `FACEBOOK_PAGE_ACCESS_TOKEN`.
3. **Check:** https://developers.facebook.com/tools/debug/accesstoken/ shows Type **Page**, **Expires: Never**.

The debugger also shows **Data Access Expires**, about 90 days ahead ([data access](https://developers.facebook.com/docs/facebook-login/auth-vs-data)). Meta exempts `pages_messaging`, `pages_manage_metadata`, `pages_show_list` and `pages_read_engagement`, but not the Instagram permissions, and doesn't say how it affects Page tokens. Note the date and repeat A11–A12 before it, especially before a demo. Tokens also stop working when you change your Facebook password or log out (error 190), and Meta doesn't warn you.

---

## Part B: Receive real messages on your computer

Meta needs a public HTTPS address. Locally, **ngrok** forwards one to `localhost:8000`. Its free plan gives one fixed domain that "doesn't change when you restart the agent" ([free plan](https://ngrok.com/docs/pricing-limits/free-plan-limits)), so you enter the Callback URLs in Meta once. ngrok's own Facebook page says Facebook needs a paid plan; in this project Meta accepted the free domain on 19 December 2026.

### B1. Put the Meta values in backend/.env

Make a verify token, then fill in the three lines and restart the backend (it reads `.env` only at startup):
```bash
python3 -c "import secrets; print(secrets.token_urlsafe(24))"
```
```
META_APP_SECRET=<App Secret, A8>
META_VERIFY_TOKEN=<the token you just made>
FACEBOOK_PAGE_ACCESS_TOKEN=<long-lived Page token, A12>
```

### B2. Install ngrok with a path filter (first time only)

**Never open a tunnel to the whole backend:** anyone with the address could reach the login route and every API route, and `/docs` when `DEBUG=True`. The filter below lets only `/health` and `/api/webhooks/...` through ([deny action](https://ngrok.com/docs/gateway/traffic-policy/actions/deny)).

Sign up at https://dashboard.ngrok.com and copy your authtoken, then:
```bash
brew install ngrok
( printf 'ngrok authtoken (hidden): '; read -rs T; echo; ngrok config add-authtoken "$T" )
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

### B3. Start the tunnel (every time)

With the backend running:
```bash
ngrok http 8000 --traffic-policy-file ~/omnishop-ngrok-policy.yml
```
The **Forwarding** line shows your address (`https://<name>.ngrok-free.dev`, or `.ngrok-free.app`). http://localhost:4040 shows every request, including message text: don't share screenshots of it.

### B4. Check the tunnel, the filter and the verify token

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
Expect: `12345` with 200 for your token and 403 for `wrong`, on both routes; `/health` 200; `/docs` and `/api/auth/me` **404**. **If either isn't 404, stop ngrok** and fix the policy file.

### B5. Connect the Page webhook (Messenger)

1. **Use cases → Engage with customers on Messenger → Customize → Messenger API Settings** ([Messenger use case](https://developers.facebook.com/docs/development/create-an-app/messenger-use-case)).
2. **Configure webhooks:** Callback URL `https://<your-ngrok-domain>/api/webhooks/facebook`, your verify token, **Verify and save**. The backend logs `GET /api/webhooks/facebook?... 200`.
3. **Generate access tokens → Connect** the Page (you don't need the token it shows).
4. **Add Subscriptions** next to the Page: tick **`messages`** (and `feed` only when you work on comments). Don't tick `message_echoes`; the code ignores echoes anyway.
5. **Subscribe the Page by API too.** In the Explorer with the **Page token**: `POST {page-id}/subscribed_apps?subscribed_fields=messages` → `{"success": true}` ([Messenger webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks)). Only fields subscribed at **both** Page and app level are delivered ([subscribed apps](https://developers.facebook.com/docs/graph-api/reference/page/subscribed_apps)).

### B6. Connect the Instagram webhook

1. **Use cases → Engage with customers on Messenger → Customize → Instagram settings → Webhooks.** That's where the form was on 19 December 2026; Meta's docs say this tool is under Messenger → Instagram Settings and is "rolling out" ([get started](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/get-started)).
2. Callback URL `https://<your-ngrok-domain>/api/webhooks/instagram`, the same verify token, **Verify and save**. Subscribe to **`messages`**.
3. ⚠️ **Check the Page subscription again.** Saving this form once removed `messages` from the Page. Explorer, Page token: `GET {page-id}/subscribed_apps`. If `messages` is missing, repeat B5.5.

**Check (both channels):** Explorer → App Token → `GET {app-id}/subscriptions` lists `"object": "page"` and `"object": "instagram"`, both `active: true` with `messages` ([app subscriptions](https://developers.facebook.com/docs/graph-api/reference/app/subscriptions)).

### B7. Test

Watch the backend window: each real event shows `POST /api/webhooks/... 200`.

| Test | How | Result on 19 Dec 2026 |
|---|---|---|
| Messenger DM | Your Tester messages the Page, you reply from the Agent Console | ✅ received and replied |
| Instagram DM | Your test Instagram account DMs the shop, you reply | ✅ received and replied (Meta also sends the reply back as an "echo"; the backend ignores it) |
| Facebook comment | Tester comments on the Page post | ❌ no webhook while the app was unpublished |
| Instagram comment | Test account comments on the shop's post | not tested |

Replies must go out within **24 hours** of the customer's last message ([Messenger overview](https://developers.facebook.com/docs/messenger-platform/overview)). The AI answers only conversations in **Auto-Send** ([SETUP.md → 1.4](SETUP.md#14-get-customers-chats-and-orders)).

If Instagram DMs don't arrive, check that Meta lets you send at all: Explorer, Page token, `GET {page-id}/conversations?platform=instagram&fields=participants` to find the account ID, then `POST me/messages` with `{"recipient": {"id": "<IGSID>"}, "message": {"text": "test"}}`. If that works but no webhook arrives, it's a webhook or publishing problem.

### B8. Check the token and subscriptions later

From the repo root. It only reads and prints no secrets:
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
Expect a valid token, `App: page` and `App: instagram` lines with `messages` and `active: True`, and a `Page:` line with `messages`. A missing line is the part to redo.

**While the tunnel is off,** nothing fails unless someone writes. If they do, Meta retries; after 15 minutes it alerts you, and after **1 hour** of failures it unsubscribes the Page ([Messenger webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks)). Then repeat B5.5. Messages sent meanwhile stay readable in the Page's and Instagram's own inboxes.

**Fallback tunnel**, only if Meta refuses the ngrok domain while B4 passes: `brew install cloudflared && cloudflared tunnel --url http://localhost:8000`. Its address changes on every restart ([Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)), so you re-save both Callback URLs each time, and **the path filter doesn't apply: the whole backend is public.**

---

## Part C: WhatsApp

WhatsApp uses the **WhatsApp Business Cloud API**, in its own Meta app. Unlike Part A, **it needs a business portfolio**: "You must have a business portfolio to use the platform" ([about the platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/about-the-platform)).

**What the code does today:** receives text messages (anything else is saved as `[image message]` and so on), finds the customer by phone number, and saves the chat. A **human** reply from the Agent Console is sent through the API. An **AI** reply is only saved, never sent (`STORE_ONLY` in [conversations/service.py](../backend/modules/conversations/service.py)). There's no WhatsApp event in the simulator.

> I couldn't find in the repo whether WhatsApp was ever tested with real messages, or which Meta app holds it. See the open questions in [TODO.md](TODO.md).

### C1. Create the app and get a test number

1. https://developers.facebook.com/apps/creation/ → use case **Connect with customers through WhatsApp** → connect your business portfolio ([get started](https://developers.facebook.com/docs/whatsapp/cloud-api/get-started)).
2. In **API Setup**, Meta creates a **test business phone number** for you. Copy the **Phone number ID** → `WHATSAPP_PHONE_NUMBER_ID`.
3. **Generate access token** gives a temporary token for testing → `WHATSAPP_ACCESS_TOKEN`. Meta says user tokens "expire quickly"; generate a new one every few hours ([access tokens](https://developers.facebook.com/documentation/business-messaging/whatsapp/access-tokens)).
4. Add your own phone as a **To** number and send the sample template message to prove the number works.
5. **App settings → Basic → App Secret** of *this* app → `WHATSAPP_APP_SECRET`.

### C2. Connect the webhook

1. Make a verify token (as in B1) → `WHATSAPP_VERIFY_TOKEN`. Restart the backend.
2. Add `/api/webhooks/whatsapp` to your local tunnel: the policy in B2 already allows every `/api/webhooks/...` path.
3. **Use cases → Customize → Configuration** (or **WhatsApp → Configuration**): Callback URL `https://<your-ngrok-domain>/api/webhooks/whatsapp`, your verify token, **Verify and save** ([create a webhook endpoint](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint)).
4. Subscribe to the **`messages`** field.

Meta notes that "some webhooks will not be sent if your app is in Dev mode" ([set up webhooks](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/set-up-webhooks)). If messages don't arrive, publishing the app is the first thing to try.

### C3. Test

Send a WhatsApp message from your phone to the test number. Expect `POST /api/webhooks/whatsapp 200` in the backend window and a new WhatsApp conversation in the inbox. Reply from the Agent Console: it should arrive on your phone. With empty `WHATSAPP_*` values the reply fails with 502.

### C4. A token that lasts (for anything beyond a quick test)

Use a **system user** in your business portfolio: **Business settings → System users → Add**, assign the app and the WhatsApp account, then **Generate token** with `whatsapp_business_messaging` and `whatsapp_business_management` (Meta's page also lists `business_management`) and pick an expiry ([get started, step 5](https://developers.facebook.com/docs/whatsapp/cloud-api/get-started), [access tokens](https://developers.facebook.com/documentation/business-messaging/whatsapp/access-tokens)).

### WhatsApp rules to know

- **24-hour customer service window:** after a customer writes, you may send any normal message for 24 hours; the timer resets when they write again. After that, only pre-approved **template** messages ([send messages](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages)). The code sends only plain text, so replies after 24 hours will fail.
- **Cost:** Meta doesn't charge for messages from customers. Each business number gets **1,000 free service messages a month**; more need a payment method ([pricing](https://developers.facebook.com/docs/whatsapp/pricing), rules in effect since 1 October 2026).
- **Phone numbers may be missing:** Meta's payload reference says that when a user has adopted a username, `wa_id` and `from` "may be omitted". The code skips messages without `from`, so those customers are silently lost ([CODE_REVIEW.md](CODE_REVIEW.md)).

---

## Part D: Production

When the code is deployed ([DEPLOYMENT.md](DEPLOYMENT.md)):

1. In Render → omnishop-api → Environment, add `META_APP_SECRET`, `META_VERIFY_TOKEN`, `FACEBOOK_PAGE_ACCESS_TOKEN` and the `WHATSAPP_*` values (a different verify token from your local one), and **Save and deploy** ([env vars](https://render.com/docs/configure-environment-variables)). The keys are already listed in [render.yaml](../render.yaml), without their values.
2. Change the Callback URLs in B5, B6 and C2 to `https://omnishop-api.onrender.com/api/webhooks/{facebook|instagram|whatsapp}`. Give Meta the **Render** address, not Vercel's: Vercel's docs don't say whether a rewrite forwards the body unchanged, and the signature check depends on it.
3. **Render's free service sleeps after 15 minutes** without traffic and takes about a minute to wake ([Render free](https://render.com/docs/free)), but Meta wants a 200 within 5 seconds. Open `https://omnishop-api.onrender.com/health` before a demo. If Meta unsubscribed you, repeat B5.5.
4. Re-run the tests in B7 against production. Watch them in Render's **Logs → Live tail** ([logging](https://render.com/docs/logging)).

---

## Part E: A separate test app for local work

**Not needed until production is live.** Until then, keep the existing app pointed at ngrok. After Part D its webhooks go to Render, so local testing needs its own app. The same Meta developer account can own both.

| | Production app (**OmniShop Channels**) | Test app (e.g. **OmniShop Channels Test**) |
|---|---|---|
| Callback URLs | Render | ngrok |
| Facebook Page | the shop's Page | a separate test Page |
| Instagram | the shop's account | optional: a second professional account, linked to the test Page |
| Values go in | Render → Environment | `backend/.env` |
| Database | Neon | local Postgres (Docker) |

**Don't connect both apps to the same Page.** Both would normally receive every message, so the customer could get two AI replies.

These steps follow general knowledge of Meta's platform and haven't been tried in this project yet:

1. Finish Part D first. The current values in `backend/.env` belong to the production app, so make sure they are in Render (and your password manager) before you replace them.
2. Create a test Page (A3). For Instagram, also repeat A4 to A6 with the second account.
3. Create the test app (A7 to A9) and give your teammates roles on it (A10). While it's unpublished, only people with a role can message it.
4. Get a long-lived token for the **test Page** (A11, A12).
5. Put the test app's three values in `backend/.env` with a new verify token (B1), and restart the backend.
6. Connect the test app's webhooks to ngrok (B5, and B6 for Instagram), then run the tests in B7.

---

## Comments and publishing (postponed)

Decided on 19 December 2026: Facebook comments, Instagram comments and publishing the app will be done together, later. The code is ready (tested with simulated events): new comments open a conversation labelled **Comment**, and replies are posted publicly. Edits and deletions are ignored, and the AI never answers comments.

**Publishing:** Meta's docs disagree on whether Development-mode apps get webhooks. Messenger's page lists "Publish your Meta app" as a prerequisite, and Instagram's says "Your app must be published, regardless of app review status, to receive webhooks" ([Instagram webhooks](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/webhooks)). Yet DMs arrived unpublished in this project on 19 December 2026. Apps used only by people with a role need no App Review ([App Review](https://developers.facebook.com/docs/app-review)), and Business apps have no modes, only access levels ([publish](https://developers.facebook.com/docs/development/release)).

To do, in order:
- [ ] Replace `[YOUR CONTACT EMAIL]` in the published privacy page ([PRIVACY_POLICY.md](PRIVACY_POLICY.md)); it was still there on 19 December.
- [ ] Fill in the Terms of Service URL (it was empty) and set User data deletion to the same link (A8).
- [ ] Publish from the dashboard's **Publish** page. Don't submit App Review or start business verification.
- [ ] Subscribe the Page to `feed` (B5.4–B5.5, `subscribed_fields=messages,feed`) and Instagram to `comments` (B6).
- [ ] Test a new Facebook and Instagram comment from the Tester and from your own profile.
- [ ] Expect Instagram comments to stay blocked: "Advanced Access is required for `comments`" ([webhook setup](https://developers.facebook.com/documentation/instagram-platform/webhooks/setup)), and Advanced Access needs business verification ([access levels](https://developers.facebook.com/docs/graph-api/overview/access-levels)). Fallback: fetch comments with `GET {media-id}/comments` on a timer.

What was seen unpublished, with `feed` subscribed at app and Page level: a comment from the admin's own profile showed in the API without its author and sent no webhook; the Tester's comment didn't show in the API at all (Facebook may have filtered it). Facebook comment replies were tested by hand with `POST {comment-id}/comments?message=Thanks!` and Instagram's with `POST {comment-id}/replies?message=...` ([comment moderation](https://developers.facebook.com/documentation/instagram-platform/comment-moderation)).

Still to check against real payloads: Facebook comment fields (Meta documents them without an example); Instagram's comment ID is `comment_id` in one example and `id` in another (the code accepts both); whether a person has the same ID in Messenger and in comments (if not, they show up as two customers).

---

## Limits you can't avoid (and what they cost)

- **Only people with a role on the app can be customers.** Serving the public needs Advanced Access, which needs business verification and usually App Review ([access levels](https://developers.facebook.com/docs/graph-api/overview/access-levels), [App Review](https://developers.facebook.com/docs/app-review)). For the capstone, demo with testers and explain this.
- **Up to 50 testers** for an app without a verified business.
- **24-hour reply window** on Messenger, Instagram and WhatsApp.
- **Messenger is free** ([overview](https://developers.facebook.com/docs/messenger-platform/overview)); WhatsApp gives 1,000 free service messages per number per month; ngrok's free plan gives 20,000 requests and 1 GB a month.
- **Render's free tier sleeps;** wake it before demos.

---

## Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| **Verify and save** fails | Run B4. If B4 passes, Meta may refuse the ngrok domain: use the fallback tunnel. Otherwise ngrok or the backend isn't running, the URL lacks `/api/webhooks/...`, or the verify token doesn't match `.env` (restart the backend after editing it). |
| Backend logs `POST ... 403` | The app secret in `.env` isn't this app's secret (A8 or C1), or you started the backend with `META_APP_SECRET=local-test`. |
| The public URL gives **404** on a webhook path | Typo in the path, or the policy file is wrong (B2). |
| ngrok shows **502** / `ERR_NGROK_8012` | The backend isn't running on 8000. |
| No `POST` line at all | Field not subscribed at **both** Page and app level (B5–B6); the sender has no role (A10); the app needs publishing; or Meta unsubscribed you after failures (repeat B5.5). |
| A permission is missing in the Explorer | Its use case wasn't added (A7, A9). |
| `instagram_business_account` missing | Not professional (A4), not linked (A5), or not selected when making the token (A11). |
| Error **190** | Token expired or cancelled: password change or log-out. Redo A11–A12, update `.env`, restart. |
| Error **10** or **200** | A permission isn't granted: redo A11 and tick everything. |
| Error **551** / "This person isn't available" | They haven't messaged the Page, or the 24-hour window passed. |
| Customer shows as "Facebook user" / "Instagram user" | `pages_read_engagement` missing, or Meta refused the name lookup. Messages still save. |
| Instagram DMs never arrive | A6 toggle off; test account not linked to a Facebook account with a role (A10); or publishing needed. |
| Reply fails with 502 | Meta refused it: simulated customer, 24-hour window passed, wrong token, or (WhatsApp) empty `WHATSAPP_*` values. |
| Facebook restricts the account | Appeal through Facebook's prompts. Never use second or fake personal accounts. |

## Official references

| Topic | Link |
|---|---|
| Create an app, use cases | https://developers.facebook.com/docs/development/create-an-app |
| Messenger webhooks, send API, overview | https://developers.facebook.com/docs/messenger-platform/webhooks, https://developers.facebook.com/docs/messenger-platform/send-messages, https://developers.facebook.com/docs/messenger-platform/overview |
| Instagram messaging: get started, webhooks | https://developers.facebook.com/documentation/business-messaging/instagram-messaging/get-started, https://developers.facebook.com/documentation/business-messaging/instagram-messaging/webhooks |
| Instagram webhook setup and fields | https://developers.facebook.com/documentation/instagram-platform/webhooks/setup, https://developers.facebook.com/documentation/instagram-platform/webhooks/fields |
| WhatsApp Cloud API: get started, webhooks, sending, tokens, pricing | https://developers.facebook.com/docs/whatsapp/cloud-api/get-started, https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint, https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages, https://developers.facebook.com/documentation/business-messaging/whatsapp/access-tokens, https://developers.facebook.com/docs/whatsapp/pricing |
| Access levels, app modes, roles, App Review, publishing | https://developers.facebook.com/docs/graph-api/overview/access-levels, https://developers.facebook.com/docs/development/build-and-test/app-modes, https://developers.facebook.com/docs/development/build-and-test/app-roles, https://developers.facebook.com/docs/app-review, https://developers.facebook.com/docs/development/release |
| Permissions reference | https://developers.facebook.com/docs/permissions |
| Long-lived tokens, token debugger, data access | https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived, https://developers.facebook.com/tools/debug/accesstoken/, https://developers.facebook.com/docs/facebook-login/auth-vs-data |
| Page and app subscriptions | https://developers.facebook.com/docs/graph-api/reference/page/subscribed_apps, https://developers.facebook.com/docs/graph-api/reference/app/subscriptions |
| Graph API versions | https://developers.facebook.com/docs/graph-api/changelog/versions |
| ngrok, Cloudflare tunnel | https://ngrok.com/docs/pricing-limits/free-plan-limits, https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/ |
