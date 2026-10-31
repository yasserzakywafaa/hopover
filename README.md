# React PWA / React Native / Node.js

Boilerplate for a Vite React web app, an Expo React Native mobile app, and an Express API. Shared client logic lives in `@yasserzakywafaa/client-core` (GitHub Packages). App-specific API URLs and types are duplicated in `web/` and `mobile/` following the same pattern as web vs `server/`.

---

## Quick Start

### Web client (Vite)

- `cd web && yarn install && yarn start`
- Production bundle: `cd web && yarn build` → `web/dist/`
- Preview production build: `cd web && yarn preview`
- Env: copy `web/.env.example` → `web/.env`

### Mobile (Expo)

- `cd mobile && yarn install && yarn start`
- Scan the QR code with **Expo Go** (iOS/Android) or press `a` / `i` for emulators.
- Env: copy `mobile/.env.example` → `mobile/.env`
- Set `EXPO_PUBLIC_API_URL` or `EXPO_PUBLIC_SERVER_PORT` for local API access.
- On a **physical device**, use your machine’s **LAN IP** (not `localhost`) for the API URL.
Mobile uses **React Native Paper** (not MUI — `@mui/material` is web-only). Theme colors match the web dark theme (`#76d6b6` primary). After `yarn install`, clear Metro cache once: `yarn start --clear`.

### Server

- `cd server && yarn install && yarn start:watch`
- Env: copy `server/.env.example` → `server/.env`

### GitHub Packages

`web/`, `mobile/`, and `server/` use `@yasserzakywafaa/*` packages. Set `GITHUB_PACKAGES_TOKEN` in your environment (see each app’s `.npmrc`).

---

## Web vs mobile

| Layer | Web (`web/`) | Mobile (`mobile/`) |
|--------|------------------|---------------------|
| UI | MUI + React Router | **React Native Paper** (Material on native) + React Navigation **drawer** (marketing menu right, dashboard sidebar left) |
| Shared package | `@yasserzakywafaa/client-core` + `/web` | `@yasserzakywafaa/client-core` + `/native` (e.g. `useResolvedThemeMode`) |
| App config | `application/shared/endpoints.ts`, `app_constants.ts` | Same layout under `mobile/src/application/shared/` |
| Auth | HTTP-only cookies + `setupAuthAxios` | AsyncStorage + Bearer `Authorization` header |
| State pattern | `store/` + `manager` + `Provider` | Same pattern (subset of providers for MVP) |

Theme preference (`system` / `light` / `dark`) is shared from `@yasserzakywafaa/client-core` — see the client-core README theme section.

Future RN helpers (`setupAuthAxios`, AsyncStorage auth) will ship from `@yasserzakywafaa/client-core/native`.
