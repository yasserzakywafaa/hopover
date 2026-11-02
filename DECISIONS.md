# Decisions

| Date | Decision | Why |
|---|---|---|
| 2026-10-31 | Stripe, OAuth and Twilio keys are optional at boot; payment routes return 503 when Stripe is not configured. | Railway crashed on `new Stripe("")`. Payments land in week 3. |
| 2026-10-31 | API listens before connecting to MongoDB/Agenda; `GET /health` reports `db: up/down`. | Railway healthchecks pass while a dependency is down, and the logs say why. |
| 2026-10-31 | Removed all login code (Google/LinkedIn OAuth, phone OTP, JWT, dashboard, users). Admin endpoints use a single `ADMIN_API_KEY`. | Brief: no login in v1; every move has a private link. |
| 2026-10-31 | Removed the boilerplate's subscription payments; kept a lean optional Stripe client. | Hopover sells one-off moves (CHF 49 / $649), not subscriptions. |
| 2026-10-31 | Locales: EN, DE, FR. AR dropped. Locale config lives in `web/src/i18n/localeConfig.ts`. | Approved by Yasser. DE/FR for the Swiss market. |
| 2026-10-31 | Design: Swissli brand system (Swiss red `#E3141B`, Ink/Paper, hairlines, square corners, Plus Jakarta Sans + Geist Mono), ported into the existing `themes.ts`. Dark by default. | Approved: "close to swissli-website, keep the hopover layout". |
| 2026-10-31 | Logo: two blocks (old store outlined, new store solid) joined by one red arc, plus a lowercase "hopover" wordmark. SVG, no image assets. | Yasser asked for a logo matching the theme and idea. |
| 2026-10-31 | Removed mocked testimonials and default 4.5★ ratings from structured data. | No fabricated reviews; add real ones after the first free moves. |
| 2026-10-31 | No custom domain: `https://hopover.vercel.app` is the canonical URL (overridable with `APP_URL` / `REACT_APP_APP_URL`). | Test phase; approved by Yasser. |
| 2026-10-31 | Object storage: AWS S3 (existing account, `HOST_AWS_*` keys). | Approved by Yasser instead of Cloudflare R2. |
| 2026-10-31 | Jobs run on Agenda (MongoDB) inside `hopover-api` for week 1, no Redis/BullMQ. | Zero extra cost. Revisit at paid launch. |
| 2026-10-31 | Squarespace's default robots.txt disallows `?format=json` for every user agent, so the Reader respects it and reads HTML: JSON-LD `Product`, the inline `Static.SQUARESPACE_CONTEXT` (variants, SKUs, prices, stock, weights) and the gallery. `?format=json` is used only where robots allows it. | Brief: respect robots.txt; the HTML parser must do the whole job alone. If Saeed/Yasser want an owner-authorised exception, that is a scope decision for them. |
| 2026-10-31 | Alt text that looks like a filename (`IMG_1234.jpg`) is treated as missing. | Squarespace stores the upload filename as alt by default; moving it would hurt SEO. Most test stores have no real alt text. |
| 2026-10-31 | Private move token: 32 random bytes (base64url); only its sha256 is stored. | Unguessable link without login; a DB leak does not expose the links. |
| 2026-10-31 | `POST /api/v1/moves`: 5 per IP per hour, 5 per email per day; public hostnames only. | Protects crawl time and model budget; basic SSRF guard. |
| 2026-10-31 | Preview moves get `personalDataExpiresAt` = +14 days (Mongo TTL index). | Unpaid previews are deleted after 14 days (brief §5). |
| 2026-10-31 | Test stores for the week-1 gate: `server/scripts/test-stores.json` (5 × 7.0, 5 × 7.1, found and verified with `yarn read-store`). | Brief §13. No merchant is contacted. |
| 2026-10-31 | Designer targets Dawn (Online Store 2.0) rather than Horizon. | Dawn's settings and section schema are stable and well documented; Horizon's block-based schema is newer. Revisit once a dev store is available to test both. |
| 2026-10-31 | Designer = plain code first (Playwright render at 1440/390 px, computed styles, section bands, classifier), one optional vision call to correct section types. | Brief §0: AI only where judgment is needed. Works with no OpenRouter key. |
| 2026-10-31 | OpenRouter spend capped at $20 per rolling 7 days (sum of `metrics.modelCostUsd`); over budget, the AI review is skipped, never the move. Model `google/gemini-2.5-flash` (`OPENROUTER_DESIGN_MODEL`). | Approved by Yasser. |
| 2026-10-31 | Fonts map to Shopify's font library; Adobe Fonts are swapped for the closest library font and the swap is listed in `designNotes`. | Adobe Fonts cannot be copied (brief §5). |
| 2026-10-31 | Theme files reference images as `hopover-image:<url>` and collections as `hopover-collection:<handle>`; the Mover resolves them after upload. | The Designer runs before any Shopify store exists. |
| 2026-10-31 | Server runtime image: `mcr.microsoft.com/playwright:v1.63.0-noble`, matching `playwright-core@1.63.0`. | Playwright needs Chromium system libraries; Alpine can't run it. |
| 2026-11-02 | All prices in USD: Switch $49 (was CHF 49), Standard $649. | Yasser asked for one currency. Every competitor price on the page is in USD and Shopify merchants are global. Stripe checkout must use USD too. |
| 2026-11-02 | Swissli link comes from `APP_CONSTANTS.SWISSLI_URL` (`REACT_APP_SWISSLI_URL`, default `https://swissli.vercel.app`). | swissli.ch was wrong; the Swissli site has no custom domain yet. |
| 2026-11-02 | A step that needs a person is `blocked` and the move `needs_person` (not `failed`); the merchant sees a calm "a person takes it from here" panel. | It is our wait, not the merchant's error; red "failed" hurt trust. |
| 2026-11-02 | Move status page shows real data: weighted % and ETA from per-step sub-progress, Reader counts, Designer screenshots (token-gated route), extracted design, 3 sample products, plain-language notes, before/after slider once the Checker has Shopify screenshots. | Transparency builds trust before payment; everything shown is already produced by the pipeline. |
| 2026-11-02 | On SIGTERM, running pipeline jobs are re-scheduled for "now" (not just unlocked); job lock 5 min, extended on every progress report. | Deploys killed in-flight steps; Agenda clears a one-off job's nextRunAt at start, so an unlocked job was never picked up again and a locked one waited 20 min. |
| 2026-11-02 | Mover v1 on one dev store: client credentials token, productSet (upsert by handle) + Online Store publish, collections, pages, Dawn 16 (GitHub main, re-packed and served by our API) as an unpublished theme, Designer files via themeFilesUpsert, then themePublish. A theme failure keeps the products and asks a person. | Brief §4; idempotent phases so retries are safe. Designer output validated against Dawn 16 schemas (all section/setting ids exist). |
