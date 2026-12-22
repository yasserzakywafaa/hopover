# Hopover

Hopover moves a Squarespace store to Shopify, **design included**, and shows the merchant the finished Shopify store **before they pay**. A product of [Swissli](https://swissli.ch).

| Part | Stack | Hosting |
|---|---|---|
| `web/` | React + Vite + MUI, pre-rendered landing pages | Vercel (`www.hopover.net`, root `web/`) |
| `server/` | Node + Express + TypeScript, MongoDB, Agenda jobs | Railway (`hopover-api`, root `/server`, `server/Dockerfile`) |

Both use `@yasserzakywafaa/*` packages from GitHub Packages: set `GITHUB_PACKAGES_TOKEN`.

## Run locally

```bash
# API (http://localhost:16000)
cd server && cp .env.example .env && yarn install && yarn start:watch

# Web (http://localhost:1600)
cd web && cp .env.example .env && yarn install && yarn start
```

- Health check: `GET /health` → `{ ok, db, env }`.
- Stripe, email and S3 keys are optional: without them the API boots and those features are disabled.
- Staff dashboard: `http://localhost:1600/dashboard` (sign in at `/login`). Google, LinkedIn and phone OTP each stay off until their env vars are set (`JWT_SECRET`, `GOOGLE_OAUTH_*`, `LINKEDIN_*`, `TWILIO_*`). After the first sign-in, `cd server && yarn admin:promote you@hopover.net` grants admin. Scripts can still call `/api/v1/admin/*` with `Authorization: Bearer $ADMIN_API_KEY`.
- Session cookies are `SameSite=Strict`. They work on localhost and between `www.hopover.net` and `api.hopover.net`. They are not sent from a `*.vercel.app` preview to the Railway API.

## Build

```bash
cd web && yarn build      # build/: React Router framework mode, public pages prerendered; blog, sitemap.xml and llms.txt rendered on request
cd server && yarn build   # build/
```

Pre-rendering uses Puppeteer: `@sparticuz/chromium` on Vercel, local Chrome otherwise (`PUPPETEER_EXECUTABLE_PATH`).

## Run a move end to end

1. Open the landing page, paste a Squarespace URL and an email, tick "I own this site".
2. `POST /api/v1/moves` creates the move and returns a private token; the browser goes to `/m/<token>`.
3. The pipeline jobs (Reader → Designer → Mover → Checker) run on Agenda and update the move; the status page polls every 10 s.

### Try the Reader on a public store

```bash
cd server && yarn read-store grainandknot.com --out=.data/snapshots   # preview read
yarn read-store jarsofdust.com --full                                 # every product
yarn design-store grainandknot.com --no-ai                            # Reader + Designer (screens + Dawn theme)
yarn test                                                             # unit tests
```

The 10 week-1 test stores are in `server/scripts/test-stores.json`.

## Preview store pool

Free previews run in Shopify dev stores owned by Swissli (never handed to merchants; a paid move goes into the merchant's own store). Each store holds one preview at a time; a new preview takes a free store, else the idle one leased longest ago (wiped first; the older preview gets a "rebuild" button).

Add stores (on your own computer, Shopify CLI login opens in the browser):

```bash
cd server && node scripts/create-preview-stores.mjs --count 10 --start 2
```

For each store it prints three clicks: install the Hopover app, install Theme Access (password `shptka_…`), set the store's own storefront password. Then add the domains to `SHOPIFY_DEV_STORES`, the Theme Access passwords to `SHOPIFY_THEME_ACCESS_PASSWORDS` and the storefront passwords to `SHOPIFY_DEV_STORE_PASSWORDS` on Railway (no deploy needed). Check with `GET /api/v1/admin/preview-stores` (admin key): every store should say `"ready": true`.

See [`PLAN.md`](PLAN.md) for the build plan and [`DECISIONS.md`](DECISIONS.md) for decisions taken along the way.
