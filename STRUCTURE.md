# Repository layout

```
hopover/
├── web/             # Vite + React landing, status page (Vercel)
├── server/          # Express + MongoDB API and pipeline jobs (Railway)
├── README.md
├── PLAN.md
├── DECISIONS.md
└── STRUCTURE.md
```

## `web/`

- `src/application/` — routes, theme (Swissli brand system), axios, global store
- `src/Pages/` — route-level screens, each with an optional `store/` (state, store, manager, Provider)
- `src/components/shared/` — header, footer, page shell, section, pricing
- `src/i18n/` — locales (EN, DE, FR) and locale routing config
- `src/shared/` — types and utilities

## `server/`

- `src/routes/` — Express routers (`/api/v1/...`)
- `src/controllers/` — HTTP handlers
- `src/services/` — domain logic: moves, pipeline steps, email, payments, S3, Agenda
- `src/middleware/` — admin API key guard
- `src/models/` — MongoDB access and types
