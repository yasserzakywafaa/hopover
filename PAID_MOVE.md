# Paid full move: flow and API contract

The free preview runs on our dev store pool. After payment, the **full move** runs into the
**merchant's own Shopify store** (they install the Hopover app with OAuth). Types live in
`server/src/models/types/move.ts` (`MovePayment`, `MoveTarget`, `MoveProductSource`,
`FullMoveReport`, `PublicMove` fields `phase`, `paymentsEnabled`, `offer`, `payment`, `target`,
`productSource`, `fullMissing`).

## Merchant flow (all on `/m/:token`)
1. **Preview ready** → offer card: plan picked by products found (`offer`). Starter $49 up to
   1,000 products, Growth $99 up to 5,000, Scale $499 up to 20,000, above that = quote
   (contact form). Hidden when `paymentsEnabled` is false (shows "Payments open soon").
2. **Pay** → `POST /api/v1/moves/:token/checkout` → `{ url }` (Stripe Checkout). Back on
   `/m/:token?paid=1`; the webhook sets `payment.status = "paid"`.
3. **Connect your Shopify store** → `GET /api/v1/shopify/install?token=…&shop=<name>.myshopify.com`
   (browser redirect to Shopify's install screen) → callback stores the token pair (see "Shopify tokens") →
   back on `/m/:token?connected=1`. Link for merchants without a store: Shopify free trial.
4. **Products source (optional, recommended):**
   - `POST /api/v1/moves/:token/source` JSON `{ "kind": "api", "apiKey": "…" }`: Squarespace
     Commerce API key (read-only Products + Inventory; Commerce Advanced plans). Validated
     before saving. → `{ productSource }` or 422 `{ error: "invalid_api_key" | "api_not_available" }`.
   - `POST /api/v1/moves/:token/source/csv` multipart field `file`: Squarespace product CSV
     export (all products, hidden ones too). → `{ productSource }` or 422 `{ error: "invalid_csv" }`.
   - Default without either: `public` (published products only; the page says so).
5. **Theme Access password (optional)** → `POST /api/v1/moves/:token/theme-access` `{ "password": "shptka_…" }`.
   Only needed if the theme upload asks for it.
6. **Start** → `POST /api/v1/moves/:token/full` → 202. Needs `fullMissing` empty.
   Status `moving`; the same 4 steps run again (Reader full → Designer → Mover into their
   store → Checker re-reads the store and fills `summary.fullReport`). Status `moved`.
7. **Moved** → handover: theme is installed **unpublished** (we never replace a live theme);
   links to the theme editor/preview, publish, connect domain, what was not moved.

## Server endpoints
| Method | Path | Auth |
|---|---|---|
| POST | /api/v1/moves/:token/checkout | private link token |
| POST | /api/v1/payments/webhook | Stripe signature (raw body) |
| GET | /api/v1/shopify/install | token in query, signed `state` |
| GET | /api/v1/shopify/callback | Shopify HMAC + signed `state` |
| POST | /api/v1/shopify/webhooks | Shopify HMAC over the raw body (see "Shopify privacy webhooks") |
| POST | /api/v1/moves/:token/source | token |
| POST | /api/v1/moves/:token/source/csv | token (multipart, ≤ 20 MB) |
| POST | /api/v1/moves/:token/theme-access | token |
| POST | /api/v1/moves/:token/full | token |
| POST | /api/v1/admin/moves/:id/mark-paid | `Authorization: Bearer <ADMIN_API_KEY>` (comps, tests) |
| POST | /api/v1/admin/moves/:id/connect-dev-store | `Authorization: Bearer <ADMIN_API_KEY>` (tests: a pool dev store stands in for the merchant store) |

Errors are `{ error: "<code>" }`: `payments_not_configured` (503), `not_ready` (409, preview not done),
`quote_needed` (409, > 20,000 products), `not_paid` (409), `store_not_connected` (409),
`invalid_shop` (400), `already_running` (409).

## What you need to set up (owner)
- **Stripe:** `STRIPE_TEST_SECRET_KEY`, `STRIPE_TEST_PUB_KEY`, `STRIPE_TEST_WEBHOOK_SECRET` (and the
  `LIVE` ones for production) in Railway. Webhook endpoint:
  `https://api.hopover.net/api/v1/payments/webhook`, event
  `checkout.session.completed` (+ `charge.refunded`).
- **Shopify app:** the configuration is `server/shopify.app.toml`. Release it from your own computer:
  1. Paste the app's Client ID (Dev Dashboard > Settings; public, not a secret) into `client_id`. While it is
     empty the CLI starts `app config link`, which can overwrite the file with the dashboard's values.
  2. Compare the app URL, redirect URL, "embedded" and scopes with the dashboard: a deploy replaces them.
  3. `cd server && npx shopify app deploy --no-release`, check the version in the Dev Dashboard, then release it there.

  Merchants can install the app only after a distribution method is chosen (it cannot be changed later).
  The theme needs Shopify's theme-write exemption, or merchants paste a Theme Access password.

## Shopify tokens
- **Merchant stores:** the install returns an access token for 1 hour and a refresh token for 90 days.
  `services/shopify/merchantTokens.ts` keeps one encrypted pair per store in `shopifyTokens`, renews it a minute
  before it expires (or once when Shopify answers 401 or 403), and saves the new pair before using it. If Shopify no longer
  takes the refresh token, the running step (Mover or Checker) is `blocked` with `code: "store_disconnected"`: the dashboard
  shows "Store needs reconnecting", the team gets an email, and the merchant's page shows a "Reconnect store" button.
  Connecting the same store again continues the move at that step.
- **Old non-expiring tokens** (`moves.target.accessTokenEnc`) are swapped at every start; the log says
  `🔑 Shopify tokens: … old non-expiring tokens replaced`. Turn on "Admin API token expiry" after that line shows none failed.
- **Preview stores:** client credentials, 24 hours, no refresh token. Nothing changed there.
- **IP allowlist:** once enforced, every Admin API call must come from a listed address, previews too.
  Running the server on your own computer against the same app needs your address in the list as well.

## Shopify privacy webhooks
`POST https://api.hopover.net/api/v1/shopify/webhooks` takes all three topics (`services/shopify/privacy.ts`,
subscribed in `server/shopify.app.toml`). Bad signature: 401. Wrong topic or body: 400. Our fault: 500, Shopify sends it again.

- `customers/data_request`, `customers/redact`: logged, nothing to do. We have no customer or order scope and store
  nothing from Shopify about shoppers. (Copied product reviews and blog posts can name their authors. They come from the
  merchant's public Squarespace site, carry no Shopify customer ID, and go with `shop/redact`.)
- `shop/redact` (48 h after uninstall): an Agenda job (`shopify-redact`, retried for about 25 days) deletes the store's
  tokens, every file under `moves/<id>/`, free launch claims and unpaid moves, and wipes a preview store that still shows
  the merchant's content. Nothing is deleted if the merchant connected the store again after uninstalling.

**What we keep** of a paid, refunded or free-claimed move (`ArchivedMove`; the privacy policy must list the same):

| Field | What |
|---|---|
| `target.shop` | Shop domain |
| `tier`, `payment.tier` | Plan |
| `payment.amountTotal`, `payment.currency` | Amount and currency |
| `payment.status`, `payment.via` | Paid or refunded; Stripe, free launch or marked by staff |
| `payment.sessionId`, `payment.paymentIntentId` | Stripe IDs |
| `payment.paidAt`, `createdAt`, `fullStartedAt`, `fullFinishedAt`, `updatedAt` | Dates |
| `status` | Move status |
| `archivedAt`, `archiveReason: "shop_redact"` | When and why it was archived |
| `_id`, `tokenHash` | Our move ID (also in Stripe's metadata) and a random value; the private link stops working |
| `personalDataExpiresAt` | When the record is deleted |

No email, website address, IP address or content.

**For how long:** 10 years from the end of the calendar year of the payment or refund (Swiss Code of Obligations,
art. 958f; `BILLING_RECORD_RETENTION_YEARS` in `config.ts`). MongoDB then deletes the record by itself (the expiry index on
`personalDataExpiresAt`). Changing the constant applies to records archived from then on.

**In the dashboard:** Moves hides archived records until "Show archived" is switched on; they carry an "Archived" badge.
They have no email, so they cannot be listed under a customer.

## Return codes on `/m/:token?shop_error=<code>`
`not_configured`, `not_paid`, `invalid_shop`, `invalid_request` (HMAC or state check failed), `denied` (install cancelled).

## Tested
- Local end to end: preview → admin mark-paid → pool dev store connected as the "merchant" store →
  full move (33 products found, 32 moved: the gift card is skipped on purpose, 36 blog posts, 13 pages,
  menus, redirects, theme installed unpublished) → status `moved`, handover panel filled.
- Live checks: a fake Squarespace API key is rejected by Squarespace's real API (`invalid_api_key`);
  the install link redirects to Shopify's authorize screen with the app's scopes.
- Not testable here without your keys: a real Stripe Checkout/webhook (signature handling is unit-tested),
  a real merchant OAuth install, a real Squarespace API key or CSV export.
