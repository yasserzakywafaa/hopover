# Paid full move: flow and API contract

The free preview runs on our dev store pool. After payment, the **full move** runs into the
**merchant's own Shopify store** (they install the Hopover app with OAuth). Types live in
`server/src/models/types/move.ts` (`MovePayment`, `MoveTarget`, `MoveProductSource`,
`FullMoveReport`, `PublicMove` fields `phase`, `paymentsEnabled`, `offer`, `payment`, `target`,
`productSource`, `fullMissing`).

## Merchant flow (all on `/m/:token`)
1. **Preview ready** → offer card: plan picked by products found (`offer`). Switch $49 ≤ 100
   products, Standard $649 ≤ 1,000, over 1,000 = quote (contact form). Hidden when
   `paymentsEnabled` is false (shows "Payments open soon").
2. **Pay** → `POST /api/v1/moves/:token/checkout` → `{ url }` (Stripe Checkout). Back on
   `/m/:token?paid=1`; the webhook sets `payment.status = "paid"`.
3. **Connect your Shopify store** → `GET /api/v1/shopify/install?token=…&shop=<name>.myshopify.com`
   (browser redirect to Shopify's install screen) → callback stores the token →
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
| POST | /api/v1/moves/:token/source | token |
| POST | /api/v1/moves/:token/source/csv | token (multipart, ≤ 20 MB) |
| POST | /api/v1/moves/:token/theme-access | token |
| POST | /api/v1/moves/:token/full | token |
| POST | /api/v1/admin/moves/:id/mark-paid | `x-admin-key` (comps, tests) |
| POST | /api/v1/admin/moves/:id/connect-dev-store | `x-admin-key` (tests: use a pool dev store as the target) |

Errors are `{ error: "<code>" }`: `payments_not_configured` (503), `not_ready` (409, preview not done),
`quote_needed` (409, > 1,000 products), `not_paid` (409), `store_not_connected` (409),
`invalid_shop` (400), `already_running` (409).

## What you need to set up (owner)
- **Stripe:** `STRIPE_TEST_SECRET_KEY`, `STRIPE_TEST_PUB_KEY`, `STRIPE_TEST_WEBHOOK_SECRET` (and the
  `LIVE` ones for production) in Railway. Webhook endpoint:
  `https://hopover-api-production.up.railway.app/api/v1/payments/webhook`, event
  `checkout.session.completed` (+ `charge.refunded`).
- **Shopify app:** in the Dev Dashboard, add the redirect URL
  `https://hopover-api-production.up.railway.app/api/v1/shopify/callback`, set distribution so
  merchants can install it (public, unlisted), and request the theme-write exemption (or merchants
  paste a Theme Access password).
