# HR Spotify Sync — Zepp OS Mini Program

Sends **heart rate** from the watch to **your backend** over BLE → Side Service → HTTPS.  
Spotify stays **only on the server** (see `docs/ARCHITECTURE_HR_SPOTIFY.md` and `../backend/`).

Based on official patterns:

- [@zeppos/zml](https://github.com/zepp-health/zml) `BaseApp` / `BasePage` / `BaseSideService` (see `zeppos-samples/application/4.0/fetch-api`)
- [HeartRate](https://docs.zepp.com/docs/reference/device-app-api/newAPI/sensor/HeartRate/) sensor + `data:user.hd.heart_rate`
- [Side Service fetch](https://docs.zepp.com/docs/reference/side-service-api/fetch/)

## Prerequisites

- Node.js ≥ 16
- Zepp OS **API_LEVEL 4.2+** (Amazfit Bip 6)

**Zeus CLI** is installed **locally** in this project (no global install). Use `npm run dev` or `npx zeus <command>`.

`package.json` includes `_moduleAliases` so `npx zeus` can resolve `zeppos-app-utils` bundled inside `@zeppos/zeus-cli` (required when Zeus is not installed globally). Zeus also creates **`~/.zepp`** for its own config/cache on first run.

## Setup

```bash
cd hr-spotify-sync
npm install
```

1. In [Developer Console](https://console.zepp.com/) create an app and replace **`appId`** in `app.json` with your real id.
2. In Zepp phone app: open this Mini Program’s **Settings** and set:
   - **Backend base URL** (e.g. `https://your-service.us-south.codeengine.app`)
   - **App API key** (optional; must match backend `APP_API_KEY`)
   - **User id** (sent as `user_id` in JSON)

## Run (simulator / device)

```bash
npm run dev
```

Same as `npx zeus dev` — uses the local `@zeppos/zeus-cli` from `node_modules`.

Other commands without global install:

```bash
npx zeus build
npx zeus preview
npx zeus login
```

Or use the matching `npm run` scripts where defined in `package.json`.

Choose a square target for Bip 6–like layout (`st: s`, `dw: 390`).

## Behavior

- Starts **continuous** heart rate (`onCurrentChange`).
- Every **60 seconds** sends `{ user_id, hr, timestamp }` to `POST /hr` on your backend.
- First toast may say “No HR yet” until the sensor reports a value.

## Amazfit Bip 6 device packages

`app.json` uses `targets.common` with square + round for simulator. For **device-only** builds, add `deviceSource` entries for Bip 6 per [device list](https://docs.zepp.com/docs/reference/related-resources/device-list/) (`9765120`, `9765121`, `10158337`) following [code adaptations for new devices](https://docs.zepp.com/docs/guides/best-practice/code-adaptations-for-new-devices/).

## Backend

See `../backend/README.md` for:

- `POST /hr`, optional `APP_API_KEY`
- **Spotify**: refresh token, zone playlist URIs, `/auth/spotify` OAuth helper
- **IBM Cloud Code Engine** (`Dockerfile`)

Point the phone **Settings → Backend base URL** at your deployed HTTPS URL (no trailing slash required; Side Service appends `/hr`).
