# HR Spotify Backend

Node **http** server: `POST /hr`, optional Spotify Web API, OAuth helper routes.

## Quick start

```bash
cp .env.example .env
# fill .env (never commit — use backend/.gitignore)
node server.js
```

On startup the server **loads `.env`** automatically (via `env.js`) and calls **Spotify `GET /v1/me`** once to verify the refresh token. You should see:

`[spotify] API OK — user id: <id> (display name) [premium|free]`

In production (IBM Code Engine), prefer **injected env vars** and omit the `.env` file.

### Call Spotify APIs from the CLI

After `SPOTIFY_REFRESH_TOKEN` is valid:

```bash
cd backend
node scripts/spotify-request.js devices
node scripts/spotify-request.js me
node scripts/spotify-request.js player
node scripts/play-liked.js              # first liked track
node scripts/play-liked.js --random     # random from first 50 liked
node scripts/show-spotify-scopes.js     # verify scopes (must include user-library-read for Liked Songs)
```

Needs scope **`user-library-read`**. If `/v1/me/tracks` returns 403, **remove your app** at [Spotify → Account → Apps](https://www.spotify.com/account/apps/), visit **`/auth/spotify`** again, then replace **`SPOTIFY_REFRESH_TOKEN`** (a re-used refresh token keeps **old** scopes until you get a **new** one after full re-consent).

**Raw `curl`** to `https://api.spotify.com/v1/me/player/devices`:

```bash
cd backend
TOKEN=$(node scripts/print-access-token.js)
curl -sS -H "Authorization: Bearer $TOKEN" "https://api.spotify.com/v1/me/player/devices"
```

If you see `invalid_grant`, visit `/auth/spotify` again and replace `SPOTIFY_REFRESH_TOKEN` in `.env`.

### Client credentials (same as this `curl`)

The backend mirrors:

```bash
curl -X POST "https://accounts.spotify.com/api/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials&client_id=$SPOTIFY_CLIENT_ID&client_secret=$SPOTIFY_CLIENT_SECRET"
```

Implemented as `getClientCredentialsAccessToken()` in `spotify.js`. **This token is not a user token:** it cannot access `/v1/me`, `/v1/me/player`, or control playback. For HR → Spotify you still need **`SPOTIFY_REFRESH_TOKEN`** (or a user `SPOTIFY_ACCESS_TOKEN`).

**Token order** (`getAccessToken` / `apiAccessToken`): manual user bearer → **refresh_token** (if `SPOTIFY_REFRESH_TOKEN` set) → **client_credentials**. Clear `SPOTIFY_ACCESS_TOKEN` / `SPOTIFY_AUTHORIZATION_TOKEN` if they hold a wrong value so the chain can fall through.

Optional: `SPOTIFY_PREFER_CLIENT_CREDENTIALS=1` skips refresh when you explicitly want app-only tokens.

Test app-only API (works with client id + secret only):

```bash
node scripts/spotify-request.js raw GET "/v1/browse/new-releases?limit=1"
```

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | `{ ok, spotify, spotify_user_id }` |
| GET | `/spotify/me` | Full profile from Spotify (`id`, `display_name`, `product`, …). **Auth:** `Authorization: Bearer <APP_API_KEY>` if set; else **localhost only**. |
| GET | `/spotify/devices` | Connect devices (set `SPOTIFY_DEVICE_ID`). Same auth as `/spotify/me`. |
| POST | `/spotify/play/liked` | Play one track from **Liked Songs** (`user-library-read`). Body optional `{"random":true}`. Same auth as `/spotify/me`. |
| POST | `/hr` | Body `{ "user_id", "hr", "timestamp"? }`. Optional `Authorization: Bearer` if `APP_API_KEY` set. |
| GET | `/auth/spotify` | Redirects to Spotify login (needs `SPOTIFY_CLIENT_ID`, `SPOTIFY_REDIRECT_URI`) |
| GET | `/auth/spotify/callback` | Exchanges `code`; shows **refresh token** — save as `SPOTIFY_REFRESH_TOKEN` |

## Spotify setup

1. [Dashboard](https://developer.spotify.com/dashboard) → Create app → copy **Client ID** and **Client Secret**.
2. Add **Redirect URI** exactly matching `SPOTIFY_REDIRECT_URI`. **Spotify does not allow the hostname `localhost`** — for local dev use **`http://127.0.0.1:PORT/.../callback`** (HTTP is allowed for loopback only). Production: `https://your-codeengine-url/.../callback`.
3. User must have **Spotify Premium** for Web API playback control.
4. Start server, visit **`/auth/spotify`**, approve, copy **refresh token** from the HTML into secrets / `.env`.
5. Set **`ZONE1_PLAYLIST_URI` … `ZONE4_PLAYLIST_URI`** (`spotify:playlist:...`).
6. If playback goes to the wrong device, set **`SPOTIFY_DEVICE_ID`** (from [Get a User's Available Devices](https://developer.spotify.com/documentation/web-api/reference/get-a-users-available-devices)).

## HR zones

| Zone | HR (bpm) |
|------|-----------|
| 1 | &lt; 100 |
| 2 | 100–129 |
| 3 | 130–159 |
| 4 | ≥ 160 |

Pending zone applies when:

- No active player (API `204`), or  
- Track **changed** (natural advance), or  
- **Paused** and not in the “mid-track” window (roughly &lt; duration − 2s), or  
- Not playing otherwise  

Does **not** switch while paused mid-song (progress far from end).

## IBM Cloud Code Engine

1. Build image from this folder (`Dockerfile`).
2. Create app → map **PORT** (8080).
3. Set env vars / secrets: `SPOTIFY_*`, `ZONE*_PLAYLIST_URI`, `APP_API_KEY`, `SPOTIFY_REDIRECT_URI` to your public URL.
4. Use the public **HTTPS** base URL in the Mini Program settings on the phone.

## No Spotify (dev)

Leave `SPOTIFY_REFRESH_TOKEN` unset: server uses a **stub** player (always “playing”) so playlists never auto-switch until you configure Spotify.
