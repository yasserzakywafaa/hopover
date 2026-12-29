# Launch offer: free full moves

The first `FREE_MOVES_LIMIT` full moves (planned: 100) of **Starter-size stores (up to 1,000 products)** are free.
While spots remain, bigger stores (Growth, Scale) get **$49 off** (the Starter price) at checkout.

## Rules
- **The count is in Mongo, not GA4.** `promotions` holds one counter (`_id: "launch"`); a claim bumps it with a conditional `$inc` (`claimed < limit`), so the limit can never be passed, even by simultaneous claims.
- **One free move per store and per email.** `freeClaims` has unique partial indexes on `sourceHost` (no `www.`) and `email` for active claims (`held`, `started`).
- **A spot is held 7 days.** An hourly Agenda job (`free-launch-sweep`) keeps claims whose full move started (`started`, for good) and releases the rest after 7 days: the move is unpaid again (and expires 14 days after it was created, like any preview) and the spot goes back.
- **The claimer agrees to a short testimonial** (`testimonialOk: true` is required).
- A free move is `payment: { status: "paid", via: "free_launch", amountTotal: 0, tier: "starter" }`; the rest of the full move is unchanged (connect Shopify, start). Like a paid move it is kept (no 14-day expiry), and the claimer gets a confirmation email.
- **Shopify's `shop/redact` deletes the claim** (it holds the email and the site). A spot whose move never started goes back to the offer; a started one stays counted. That store and email could then claim again.

## API
- `GET /api/v1/promo/launch` → `{ active, limit, claimed, remaining, freeMaxProducts, discountUsd }` (cached 60 s, public).
- `POST /api/v1/moves/:token/claim-free` `{ testimonialOk: true }` → 201 with the public move (+ `freeClaim.holdUntil`).
  Errors (409 unless noted): `offer_closed`, `sold_out`, `not_ready`, `already_paid`, `too_big`, `already_claimed`, `testimonial_required` (400).

## Turning it on / off
- `FREE_MOVES_LIMIT=100` on the Railway API service turns it on; unset or `0` turns it off (claims stop, no discount).
- Raising the limit later just adds spots; the counter is kept.

## Checking it
`MONGODB_URI=… FREE_MOVES_LIMIT=3 npx ts-node --transpile-only scripts/free-launch-db-check.ts` runs a race (10 stores, 3 spots), the sweep, and the one-per-store/email rules against a **non-production** database (it empties `moves`, `freeClaims`).
