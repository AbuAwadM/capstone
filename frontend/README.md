# OmniShop frontend

React 19 + TypeScript + Vite, Tailwind CSS v4, React Router v8 and lucide-react icons. See the [root README](../README.md) for the backend, deployment and CI.

- [Running locally](#running-locally)
- [Project structure](#project-structure)
- [Conventions](#conventions)
- [Shared building blocks](#shared-building-blocks)
- [Frontend audit, December 2026](#frontend-audit-december-2026)

## Running locally

```bash
npm install
npm run dev        # http://localhost:5173; /api is proxied to the backend on :8000
npm run lint
npm run build      # tsc -b, then vite build
```

Log in with username `admin` or `omnishop`. The password isn't checked yet (see [Remaining issues](#remaining-issues-and-recommendations)).

| Environment variable | Used for |
|---|---|
| `VITE_API_URL` | The public backend URL, shown as the webhook callback in **Settings → Channels**. Without it, the frontend's own address is shown, which is wrong in production. |

## Project structure

```
src/
├── api/              fetch helpers for the backend (only conversations so far)
├── components/
│   ├── layout/       MainLayout, Sidebar, TabularPageLayout (+ Table, ToolBox), ErrorBoundary
│   ├── ui/           generic building blocks: Button, DropDown, Drawer, SidePanel, FormFooter, ...
│   └── customer/     CustomerProfile + customer lookups, shared by Customers and the Agent Console
├── constants/        option lists and labels used by more than one page (orders, platforms, nav links)
├── context/          AuthContext + AuthProvider
├── data/             mock JSON, plus mocks.ts: the only file that imports it
├── hooks/            useAuth, useSearchParamState, useMediaQuery, useModalDialog
├── pages/<Page>/     <Page>Page.tsx, Components/, and page-only constants.ts / utils.ts
├── routes/           AppRouter, ProtectedRoute, paths (+ deep-link helpers)
├── types/            domain types (agent, conversation, customer, order, product, settings, ...)
└── utils/            format (prices and dates), search, options
```

Rules of thumb:
- **Pages never import from other pages.** If two pages need something, it moves to `components/`, `constants/`, `utils/` or `hooks/`.
- **Only `data/mocks.ts` imports the JSON.** When an endpoint exists, replace that page's mock with an API call. Each place that needs one is marked `// TODO:`.
- **Domain types live in `types/`.** `api/` is for fetch code only.
- A table's columns stay inline in the page when they're static. They move to `columns.tsx` when they need callbacks (Products).

## Conventions

- **Styling:** Tailwind utilities only, with no CSS modules.
  - Primary colour: `blue-600` (hover `blue-700`).
  - Focus ring: `focus-visible:ring-2 focus-visible:ring-blue-600`.
  - Cards: `bg-white rounded-lg shadow`.
  - Real text is never lighter than `gray-500`, because `gray-400` fails WCAG AA contrast. Keep `gray-400` for icons.
- **Responsive breakpoints:**
  - Below `lg` (1024px): the sidebar becomes a drawer.
  - Below `xl` (1280px): the detail panel on table pages opens as a drawer only while a row is selected.
  - Below `lg`: the Agent Console shows one pane at a time.
  - Use `Column.hideBelow` to drop low-priority table columns on narrow screens.
- **Selection lives in the URL**, e.g. `/orders?order=ORD-1001` or `/customers?customer=3`. Read and write it with `useSearchParamState(PARAM)`, and build links with `orderPath()`, `customerPath()` or `conversationPath()` from `routes/paths.ts`.
  - An id that doesn't exist shows a "not found" message, not the empty state.
- **Forms:**
  - `noValidate` plus a single validator. Trim text; a name made only of spaces is invalid.
  - On error: show the message in `FormFooter`, set `aria-invalid` on the field and focus it.
  - Save and Reset stay disabled until something changes.
- **Labels:** every input and select has a visible label through `FormField`, or an `aria-label`. Pass the `FormField` id to `DropDown` so the label names it.
- **Buttons:** `Button` defaults to `type="button"`. Pass `type="submit"` when it should submit.

## Shared building blocks

| Component / helper | Use it for |
|---|---|
| `layout/TabularPageLayout` | Table pages: toolbox (title, stats, search, filters, add button), table, and detail panel (`aside`, `emptyAsideMessage`, `onAsideClose`) |
| `layout/TabularPageLayout/Table` | Generic table with row selection, keyboard support and `hideBelow` columns. Clicks on controls inside a row don't select the row. |
| `ui/SidePanel`, `PanelSection` | The detail-panel card and its sections, with one padding and divider style |
| `ui/FormFooter` | Pinned form footer: error alert, optional destructive action on the left, a status line, Reset and Save |
| `ui/Drawer` | Panel that slides in from one edge (mobile menu, detail panel). Built on native `<dialog>`, so Esc, focus trapping and the backdrop work. |
| `ui/ConfirmDialog` | Confirm a destructive action |
| `ui/Button`, `ButtonGroup` | Buttons (primary, danger, clear) and segmented controls |
| `ui/FormField`, `DropDown`, `NumberInput`, `Toggle`, `SearchBar`, `ImageUpload` | Form controls. `DropDown` is typed by its option values. `NumberInput` holds `NaN` while empty. |
| `ui/Avatar`, `ContactRow`, `Badge`, `OptionBadge`, `PlatformBadge`, `Thumbnail`, `ProgressBar`, `StatCard` | Display. `Avatar` draws initials in the browser when there's no picture. |
| `customer/CustomerProfile` | Customer header, stats, contact details, orders and conversations (Customers page and the Agent Console's Info column) |
| `hooks/useSearchParamState` | Like `useState` for one URL search param |
| `hooks/useMediaQuery` | Switch layouts in JS when CSS isn't enough (`MEDIA.lg`, `MEDIA.xl`) |
| `utils/search` → `matchesSearch(query, ...fields)` | Case-insensitive search across fields |
| `utils/options` → `getOptionLabel(options, value)` | The label for a value in an option list |
| `utils/format` | `formatPrice`, `formatDate`, `formatRelativeTime`, `toTelHref` |

---

## Frontend audit, December 2026

A full audit of the frontend before backend and API work starts. The goal was a frontend that is clean, consistent, responsive and genuinely working, not one that only looks finished. Nothing in it invents backend behaviour: local state stands in for the API, with `// TODO:` comments where calls will go.

### How it was done

1. **Baseline.** Ran type-check, lint and build, which all passed; there were no tests. Took screenshots of every route at 390px (mobile), 820px (tablet) and 1440px (desktop) in Chrome through Playwright.
2. **Parallel audits.** Four read-only reviews, each clicking through the real UI:
   - Agent Console + Customers
   - Orders + Products
   - Agents + Settings
   - Architecture, duplication and dead code across `src/`
3. **Shared layer first.** The responsive shell, routing, auth, UI primitives and the shared components the audits agreed on were built once, before any page work, so pages wouldn't each invent their own.
4. **Page fixes.** Three page groups were fixed in parallel, each owning its own files. Requests for shared-code changes came back to the shared layer rather than being made in place.
5. **Verification.** Type-check, lint and production build; screenshots at all three widths; and 18 end-to-end checks against the production build.

### Ratings

Honest ratings out of 10. "Before" is the state at the start of the audit.

| Area | Before | After | What still holds it back |
|---|---|---|---|
| **Overall** | 4.5 | **7** | No tests, placeholder auth, no data-loading layer |
| Architecture | 5 | 7 | Pages hold their own data in local state, and settings don't reach other pages |
| UI/UX | 6 | 7.5 | Orders can't be acted on (no status change, no "mark cash collected") |
| Responsiveness | 2 | 8 | Mobile was unusable before; now no page overflows at 390, 820 or 1440px |
| Reusability | 5 | 7.5 | Shared components exist only where there are at least two real uses |
| Accessibility | 5 | 7 | No automated (axe) or screen-reader testing yet |
| Performance | 7 | 8.5 | Small app; pages now load on demand |
| Code quality | 6 | 7 | Clean and consistent, but untested |

**Not production-ready yet.** The main gaps are tests, real authentication and a data-loading layer; see [Remaining issues](#remaining-issues-and-recommendations).

### Issues found and fixed

**Fake or broken functionality**
- Product **Save, Add and Delete only called `console.log`**. They now update the page. Editing a product also wiped its SKU, image, AI description and AI visibility; these are now kept.
- **No real login.**
  - Before: the password was ignored, no page was protected, and "Log out" only navigated to `/login`. Login used `alert()` and printed the credentials in it.
  - Now: a session is kept in an auth context. Pages are protected by `ProtectedRoute`, and logging in returns you to the page you came from, including its `?order=…` part. Errors show inline, and logout ends the session.
- **Delivery date** saved on every keystroke, and clearing the box silently removed the date. It now has an explicit "Save date" button.
- **Settings showed fake status.**
  - A "Connected" badge appeared as soon as fields were filled. It now says "Configured" based on saved values only.
  - The page promised a verify token that never appeared. That text has been reworded.
  - The Store name hint said it appeared in the sidebar, which it didn't. That hint has been reworded.
- **Agent Console.**
  - The Info column was a placeholder sentence; it now shows the customer's profile and orders.
  - The AI mode toggle had no visible effect; it now explains the selected mode.
  - Conversations couldn't be closed or reopened.
  - The composer's `disabled` prop was never used.
- **Chat jumped to the bottom** on every re-render, losing the agent's place.
- **A name made only of spaces** was saved as an empty name (Agents and Products).
- **Leaving Agents with unsaved edits** discarded them silently; it now asks first.
- **Any `Button` without a type** could submit its form by accident. It now defaults to `type="button"`.
- **Cancelled and returned orders** showed a red "Unpaid", which reads as money owed. They now show "—", and payment filters skip them.

**Responsiveness**
- The fixed 256px sidebar and a permanent 30%-width side panel squeezed every page to an unusable width on mobile and tablet.
  - The sidebar is now a drawer below 1024px.
  - The detail panel is a drawer below 1280px.
  - The empty panel no longer takes space on narrow screens.
- The Agent Console's fixed four-column grid left a 108px-wide inbox at 768px. It now shows one pane at a time with a Back button.
- The Settings form collapsed to 0px wide on mobile; it now has a sideways-scrolling tab strip.
- Toolbox filters shrank to empty boxes on tablet; they now wrap.
- Tables hide low-priority columns on narrow screens.

**Accessibility**
- Primary and danger buttons were below the WCAG AA contrast ratio (white on `blue-500` / `red-500`). They now use the `600` shades.
- Text in `gray-400` was raised to `gray-500`.
- Selects that had a `<span>` instead of a label now have real labels.
- Validation errors are tied to their field (`aria-invalid` plus focus).
- The chat log is announced to screen readers (`role="log"`).
- Pages had a duplicate `h1`, since the sidebar logo was also one. There is now one `h1` per page.
- The dialogs and drawers use native `<dialog>`, which gives focus trapping and Esc for free.

**Privacy**
- Avatars without a picture loaded `placehold.co/...?text=<initials>`, which sent customer initials to a third-party server and broke offline. Initials are now drawn in the browser.

**Routing, resilience and performance**
- Unknown URLs used to redirect to `/login`; there is now a 404 page.
- `/` goes to the dashboard.
- Each page has an error boundary, so one crash doesn't blank the app.
- Selections are kept in the URL on every table page, so deep links, refresh and Back work. Unknown ids show "not found".
- Pages load on demand: the first download went from **114 kB to 91 kB** gzipped.
- Settings no longer builds its ~400-entry time-zone list on every app load.

**Smaller fixes**
- The dashboard greeting was hard-coded to "Welcome, Mohammad"; it now uses the signed-in user.
- The page title was "frontend"; it's now OmniShop. The brand name was spelled "Omnishop" and "OmniShop"; it's now OmniShop everywhere.
- Products' categories and low-stock threshold duplicated the settings data; they now read it.
- Webhook URLs used the frontend's origin; they now use `VITE_API_URL`.
- Clipboard failures showed "Copied"; they now say "Couldn't copy".
- City rows used array indexes as keys; they now have stable ids.
- Receipt line keys could collide.
- Settings showed "Changes saved." for a section with no changes.
- "Browser notifications" settings were removed: the confirmed rule is in-app notifications only.

### Reusable components created

**New**
- `ui/SidePanel` + `PanelSection`
- `ui/FormFooter`
- `ui/Drawer`
- `layout/ErrorBoundary`
- `customer/CustomerProfile` + `customerData`
- `hooks/useModalDialog`, `hooks/useMediaQuery`
- `utils/search`, `utils/options`
- `context/AuthContext` + `AuthProvider`, `hooks/useAuth`, `routes/ProtectedRoute`
- `data/mocks.ts`
- Page-level: `Agents/useAgentForm`, `Orders/PaymentBadge`, `AgentConsole/BackButton`

**Moved to shared code**
- `NumberInput`, from Settings, now used for every number field.
- `ContactRow`, formerly the inbox's `InboxItem`, which the Orders page imported across pages.
- Conversation types moved from `api/` to `types/conversation.ts`.
- Order option lists moved to `constants/orders.ts`.

**Extended**
- `Button`: all native button props, disabled state, AA colours.
- `ButtonGroup`: restyled to match the app instead of a dark slate theme; accessible name.
- `DropDown`: typed values (removed about 10 type casts), `id`/label support, invalid state.
- `Table`: `hideBelow`, and controls inside rows.
- `ToolBox`: responsive, and a custom search placeholder.
- `Avatar`: initials drawn locally, with a fallback for broken images.

### Duplicated and dead code removed

**Duplicates replaced by one shared version**
- Two different detail-panel frame styles, used across five panels
- Three copies of the form footer
- Five hand-written search filters
- Four copies of the option-label lookup
- Four `EMPTY_FILTERS` constants
- Repeated `Object.keys(PLATFORMS) as Platform[]`
- The JSON mocks were cast to their types separately in up to four files each; they are now cast once in `data/mocks.ts`
- Duplicated customer and order lookups in Customers and the Agent Console
- Categories and threshold kept twice (Products and Settings)

**Dead code removed**
- 17 empty stub files and empty CSS modules
- The only non-empty CSS module (converted to Tailwind)
- The unused `Panel` component
- `dummyConversationsData.json`, `dummyInsightsData.json`
- `assets/hero.png`, `react.svg`, `vite.svg`, `public/icons.svg`
- `initialsAvatar` and the unused `showAddIcon` and `addLabel` props
- Every page-to-page import

### Testing results

| Check | Result |
|---|---|
| `npx tsc -b` | ✅ clean |
| `npm run lint` | ✅ clean |
| `npm run build` | ✅ passes; initial JS 91 kB gzipped, each page 0.5–11 kB |
| Unit / component tests | ❌ none exist, and there is no test runner |
| Screenshots, 9 routes × 390 / 820 / 1440px | ✅ no page overflows horizontally |
| End-to-end checks against the production build (Playwright, Chrome) | ✅ 18 / 18 pass, no console errors |

The end-to-end checks covered:
- the route guard, login errors, and keeping deep links through login
- the 404 page, `/` → dashboard, the dashboard greeting
- logout, and pages staying protected afterwards
- the AI toggle inside a table row
- row selection in the URL
- the chat keeping its scroll position on a long conversation
- the mobile drawer opening, closing with Esc and closing on navigation
- the detail drawer on mobile

Each page group was also clicked through at three to six widths during the fixes. That covered:
- validation errors and focus, and add / edit / delete flows
- not-found deep links
- unsaved-changes prompts, and Save / Reset disabled while nothing has changed
- Close / Reopen, the inbox status filter, and phone search

**Not verified:**
- Keeping a product's existing image on save, because no mock product has an image.
- No screen-reader or automated accessibility testing.
- No testing in Safari or Firefox.

### Remaining issues and recommendations

These are ordered by priority. Fix them before, or alongside, backend integration.

1. **Add tests.** Add Vitest and React Testing Library.
   - Start with the pure helpers: order status and overdue logic, filters, the Settings and Products validators.
   - Then cover the form flows.
   - Add `npm test` to CI.
2. **Real authentication and roles.**
   - Today the session is a placeholder: only the username is checked, against `data/users.json`.
   - Replace `AuthProvider.login` with the auth endpoint.
   - Enforce Admin/Agent roles in the UI, e.g. hide Settings and Agents from agents.
3. **A data-loading layer.**
   - Pages keep mock data in `useState`.
   - Add an API client by lifting `getJson` out of `api/conversations.ts`, with one module per resource.
   - Add a small hook for loading and error states, and replace each `MOCK_*` import as its endpoint lands.
   - Loading, error and empty states will need design. Note that `fetchConversations` exists but no page calls it yet.
4. **Shared settings.**
   - Currency, categories and the low-stock threshold edited in Settings don't reach other pages, and changes are lost on reload.
   - Load settings from the API into a context that every page reads.
5. **Switch to `createBrowserRouter`.**
   - Clicking another page from Settings still drops unsaved edits silently; only closing or reloading the tab warns.
   - `useBlocker` needs this router (a data router).
6. **Product decisions needed:**
   - Order actions: change status, mark cash collected, cancel.
   - Whether "Awaiting payment" should count COD orders still in transit, or only delivered-but-unpaid orders.
   - A draft-approval screen for "Review First" AI mode. Messages also need to record whether the AI or a human sent them.
7. **Naming convention.** Conversation types use the API's `snake_case`, while every other type uses `camelCase`. Agree on one with the backend before writing the API client, and convert at the boundary if needed.
8. **Accessibility pass.**
   - Run axe and a screen reader (VoiceOver) over each page.
   - Table rows are focusable `<tr>` elements without a role.
9. **Deployment:** set `VITE_API_URL`.
