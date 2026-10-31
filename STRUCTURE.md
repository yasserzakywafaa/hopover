# Repository layout

```
reactjs-nodejs-boilerplate/
├── web/             # Vite + React web PWA
├── mobile/          # Expo + React Native app
├── server/          # Express + MongoDB API
├── README.md
└── STRUCTURE.md
```

## `web/`

- `src/application/` — routes, axios, global store, layouts
- `src/Pages/` — route-level screens and feature stores
- `src/components/` — shared UI
- `src/shared/` — types and utilities

## `mobile/`

- `src/application/` — navigation, API client, global store, shared constants/endpoints
- `src/screens/` — Login (phone OTP), Home (dashboard overview)
- `src/features/` — feature stores (e.g. dashboard overview)
- `src/shared/` — types, AsyncStorage auth helpers

## `server/`

- `src/routes/` — Express routers (`/api/v1/...`)
- `src/controllers/` — HTTP handlers
- `src/services/` — domain logic, auth tokens, integrations
- `src/middleware/` — cookie/Bearer auth, API keys
- `src/models/` — MongoDB access and types

Mobile clients send `X-Client-Platform: mobile` to receive JWTs in JSON and use `Authorization: Bearer` instead of cookies.
