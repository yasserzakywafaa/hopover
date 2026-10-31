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
