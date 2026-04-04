# Full-Stack Architecture: HR-Based Spotify Auto-Select (Amazfit Bip 6)

**Goal:** While running, the watch sends real-time heart rate to the phone; the backend maps HR to a zone and tells Spotify (on the user’s phone) which playlist to play. No manual song switching.

**Implementation in this repo:** Zepp Mini Program + Side Service → [`../hr-spotify-sync/`](../hr-spotify-sync/README.md); Node backend (`server.js`, `spotify.js`, OAuth routes, `Dockerfile`) → [`../backend/README.md`](../backend/README.md).

**Constraints (from idea.md):** Watch only sends HR; phone controls Spotify. User has Spotify Premium. MVP = pre-defined playlists per HR zone. No offline. Backend on IBM Cloud Code Engine. Single-user MVP. No privacy region constraints.

**UX rules:** (1) Sample HR **infrequently** (e.g. every 45–60 s), not every few seconds. (2) **Do not change the song unless it’s finished**—switch playlist only when the current track has ended, never mid-track.

**Integration boundary (important):** There is **no Spotify integration with Zepp** (no official Zepp↔Spotify linking). The **custom Mini Program** only talks to **your backend** (Device App → Side Service → HTTPS). **All Spotify authentication, API tokens, client credentials, refresh tokens, and playlist/zone configuration** are owned and configured **only on the backend** (IBM Code Engine secrets, env, or admin UI). The Zepp Side Service never calls Spotify and never stores Spotify tokens—at most it stores your **backend base URL** and an optional **app API key** (if you protect `POST /hr`) that you also issue from the backend.

---

## 1. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│  AMAZFIT BIP 6 (Zepp OS)                                                         │
│  ┌───────────────────────────────────────────────────────────────────────────┐  │
│  │  Device App                                                                │  │
│  │  • HeartRate sensor (continuous via onCurrentChange)                       │  │
│  │  • Sample HR infrequently (e.g. every 45–60 s), send to Side Service via BLE │  │
│  │  • Minimal UI optional (e.g. “Running – HR synced”)                        │  │
│  └───────────────────────────────────────────────────────────────────────────┘  │
│                                    │                                             │
│                                    │ BLE (MessageBuilder / peerSocket)           │
│                                    ▼                                             │
└────────────────────────────────────┼────────────────────────────────────────────┘
                                     │
┌────────────────────────────────────┼────────────────────────────────────────────┐
│  PHONE (Zepp App)                  │                                            │
│  ┌────────────────────────────────▼──────────────────────────────────────────┐  │
│  │  Side Service                                                              │  │
│  │  • Receives HR from Device App (messaging.peerSocket / MessageBuilder)      │  │
│  │  • POSTs to Backend: { user_id, hr, timestamp }                             │  │
│  │  • No Spotify logic here; backend owns playlist selection                  │  │
│  └───────────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────┼────────────────────────────────────────────┘
                                     │ HTTPS
                                     ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│  IBM CLOUD CODE ENGINE (Backend)                                                 │
│  ┌───────────────────────────────────────────────────────────────────────────┐  │
│  │  • POST /hr  → receive HR, map to zone; switch playlist only when track ends │  │
│  │  • Spotify: OAuth / tokens / client id+secret configured here only (not in Zepp) │  │
│  │  • Admin or env: zone playlists, optional API key for Mini Program calls      │  │
│  │  • Storage: spotify tokens, zone_playlist_ids, pending_zone (server-side only) │  │
│  └───────────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────┼────────────────────────────────────────────┘
                                     │ HTTPS (Spotify Web API)
                                     ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│  SPOTIFY (Web API)                                                               │
│  • Put playback only when current track finished; context_uri = zone playlist   │
│  • Target device = user’s phone (active device or default)                       │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Component Responsibilities

### 2.1 Device App (Zepp OS Mini Program – Bip 6)

| Concern | Detail |
|--------|--------|
| **Run environment** | Amazfit Bip 6, Zepp OS +3.0, API_LEVEL 4.2 |
| **Permission** | `data:user.hd.heart_rate` (HeartRate sensor) |
| **Sensor** | `@zos/sensor` → `HeartRate`; use `onCurrentChange()` for continuous HR; read value with `getCurrent()` in callback |
| **Sampling** | **Infrequent only** (e.g. every 45–60 s or 1–2 min). Do not sample every few seconds; this reduces BLE traffic, backend load, and avoids nagging the user. Use a timer: on each tick read latest HR and send once. |
| **Communication** | BLE to Side Service: use shared **MessageBuilder** pattern (see [Bluetooth Communication](zeppos-docs/docs/guides/best-practice/bluetooth-communication.mdx)): device uses `messageBuilder.request()` or equivalent to send `{ type: 'hr', hr, ts }` to Side Service. |
| **UI** | Optional: single screen “Running – HR synced” or current HR; no need to show song/playlist for MVP. |
| **Lifecycle** | Start HR listener when app/page is active; stop and disconnect MessageBuilder on exit. |

**References:**  
- [HeartRate sensor](zeppos-docs/docs/reference/device-app-api/newAPI/sensor/HeartRate.mdx)  
- [BLE / MessageBuilder](zeppos-docs/docs/guides/best-practice/bluetooth-communication.mdx)  
- [Side Service messaging](zeppos-docs/docs/reference/side-service-api/messaging.mdx)

### 2.2 Side Service (Zepp App on phone)

| Concern | Detail |
|--------|--------|
| **Run environment** | Zepp app on user’s phone (Android/iOS) |
| **Inbound** | Listen for BLE messages from Device App (MessageBuilder / `messaging.peerSocket.addListener('message', ...)`). Decode binary → `{ hr, ts }`. |
| **Outbound** | For each received HR sample: `fetch` to **your backend only** (e.g. `POST /hr` with `{ user_id, hr, timestamp }`). Optionally include `Authorization: Bearer <APP_API_KEY>` if the backend requires it—key is **not** a Spotify token; it is whatever you configure on the backend and optionally paste into Settings Storage. `BACKEND_URL` and optional key are the only remote config in Zepp. |
| **No Spotify** | Side Service **never** calls Spotify and **never** holds Spotify credentials. Only your backend talks to Spotify. |
| **Fetch** | Use [Side Service Fetch API](zeppos-docs/docs/reference/side-service-api/fetch.mdx); handle `res.body` possibly being string (parse JSON when needed). |

**References:**  
- [Architecture – BLE & Side Service](zeppos-docs/docs/guides/architecture/arc.mdx)  
- [Side Service Fetch](zeppos-docs/docs/reference/side-service-api/fetch.mdx)

### 2.3 Backend (IBM Cloud Code Engine)

| Concern | Detail |
|--------|--------|
| **Hosting** | IBM Cloud Code Engine (single service/app; MVP can be one container). |
| **Auth** | **Spotify:** Client ID, client secret, refresh/access tokens, and OAuth flows live **only** on the backend (env / secrets / secure store). Zepp never participates in Spotify OAuth. **Mini Program → backend:** Optional `APP_API_KEY` or mTLS for `POST /hr`, configured on the server and distributed to the user out-of-band (e.g. Settings App paste, or MVP single shared secret). **user_id** in the body can be a simple id from Settings Storage if you need to distinguish devices later. |
| **Endpoints** | (1) **POST /hr** – from Side Service only; validate optional app key; map HR → zone → **pending_zone**; apply Spotify playback only when track ends. (2) **Spotify admin** – OAuth callback, token refresh, playlist mapping: all **backend-internal** or a small web console you host on the same service—not Zepp. (3) No Spotify endpoints are exposed to or implemented in the Zepp stack. |
| **HR → Zone** | Simple bands (MVP): e.g. Zone 1: &lt;100, Zone 2: 100–130, Zone 3: 130–160, Zone 4: &gt;160 (bpm). Configurable later. |
| **No mid-track switch** | **Do not change the song unless it’s finished.** When zone changes, save as `pending_zone` for that user. Only call Spotify “Start/Resume Playback” when the **current track has ended**. Implement by: periodically call Spotify **Get Playback State** (or on each POST /hr) to get `item.id` and `progress_ms`; when track ends (e.g. `progress_ms` near 0 with new `item.id`, or no playback), apply `pending_zone` and start that playlist. Alternatively: after receiving /hr, if zone changed, set pending_zone; run a small loop or scheduled job that polls playback state every 10–15 s and, when track just finished, switches to pending playlist. |
| **Spotify API** | **Get Playback State** (to detect track end); **Start/Resume Playback** with `context_uri` = playlist URI when applying pending zone. Optionally set `device_id` to user’s phone. |
| **Storage** | MVP: in-memory or simple DB. Store: `user_id`, `spotify_refresh_token`, `spotify_access_token` (optional cache), `device_id` (optional), `zone_playlist_ids` (4 playlists), **`pending_zone`** (playlist to apply when current track ends). |

**Technically easier for MVP:** Pre-defined playlists per zone (not BPM matching). Backend just picks one of 4 playlists by zone and calls Spotify.

### 2.4 Spotify (Web API)

| Concern | Detail |
|--------|--------|
| **Requirement** | User must have Spotify Premium (for playback control). |
| **Actions** | Get user’s devices; **Get Playback State** (to detect when current track has finished); start playback with `context_uri` = selected playlist when applying pending zone, optionally `device_id` = phone. |
| **Scopes** | At least `user-modify-playback-state`, `user-read-playback-state` (device list + current track and `progress_ms` for track-end detection). |

---

## 3. Data Flows

### 3.1 One-time setup (MVP)

1. **Backend:** Configure Spotify (client id/secret, OAuth or long-lived tokens per your design), zone→playlist mapping, and optional `APP_API_KEY` for `POST /hr`—all on IBM Code Engine (secrets / env / admin UI). **No Zepp involvement** in Spotify auth.
2. User installs the Mini Program on Bip 6 and opens Zepp on phone.
3. **Settings App (optional):** User enters only **backend base URL** and, if required, **app API key** (issued by you—not Spotify). No “Connect Spotify” inside Zepp.
4. Spotify account linking, if needed for user-specific playback, is done via **your backend’s** web flow or is omitted for true single-user MVP where the backend uses one configured Spotify identity.

### 3.2 Running (real time)

1. User starts the Device App on the watch (e.g. “Start run” or app opens).
2. Device App starts HeartRate `onCurrentChange`, but **samples infrequently** (e.g. every 45–60 s): on a timer, read latest HR once and send `{ hr, ts }` to Side Service via BLE. Do not send on every sensor callback.
3. Side Service receives message, POSTs `{ user_id, hr, timestamp }` to backend `POST /hr`.
4. Backend maps `hr` to zone (e.g. 142 → Zone 3). If zone differs from current/pending, set **pending_zone** to that zone’s playlist. **Do not** call Spotify “Put Playback” yet.
5. Backend detects when the **current track has finished** (e.g. by polling Get Playback State and seeing track change or progress reset). Only then it calls Spotify “Put Playback” with `pending_zone`’s playlist and target device = user’s phone.
6. Spotify continues the current song to the end; the next track (or the new playlist) starts only after that. No mid-song interruption.

### 3.3 UX and latency

- **Infrequent sampling:** HR is sent every 45–60 s (or 1–2 min), not every few seconds. This avoids irritating the user and reduces BLE/backend load.
- **No mid-track switch:** Playlist changes only when the current song has finished. The user is never interrupted mid-song.
- Watch → phone: BLE. Phone → backend: one HTTP POST per sample (infrequent). Backend → Spotify: one “Put Playback” only when track has ended and there is a pending zone.

---

## 4. HR Zones (MVP)

| Zone | HR range (bpm) | Use case |
|------|----------------|----------|
| 1 | &lt; 100 | Rest / warm-up |
| 2 | 100 – 130 | Fat burn / easy run |
| 3 | 130 – 160 | Cardio / tempo |
| 4 | &gt; 160 | Peak / high intensity |

Store one playlist URI per zone per user. Optionally make boundaries configurable later.

---

## 5. Technology Choices Summary

| Layer | Technology |
|-------|------------|
| Watch | Zepp OS Mini Program (JS), HeartRate sensor, BLE (MessageBuilder) |
| Phone | Zepp app: Side Service (JS), Fetch to backend |
| Backend | IBM Cloud Code Engine (e.g. Node.js or Python); REST; Spotify Web API |
| Auth | Spotify + API credentials **backend-only**; Zepp may hold only backend URL + optional app API key |
| Storage | Per-user Spotify tokens + 4 playlist IDs (MVP: DB or file on Code Engine) |

---

## 6. Security Considerations (MVP)

- **HTTPS only** for backend and Spotify.
- Store Spotify **client secret**, **refresh_token**, and any **APP_API_KEY** server-side only (Code Engine secrets / env); **never** embed in the Mini Program or ship Spotify tokens to Zepp.
- Side Service holds at most **backend URL** + optional **app API key** for your API—not Spotify credentials.
- HR is health data: keep backend and logs minimal; no retention beyond what’s needed for zone logic if you want to stay compliance-ready.

---

## 7. Optional Extensions (Post-MVP)

- Settings App UI: backend URL + app API key only (playlist/Spotify config stays on backend).
- Show “current zone” or “current playlist” on watch (Side Service → Device App via BLE).
- Hysteresis: don’t switch zone on a single spike; require N consecutive samples in new zone.
- Multiple users: proper auth (e.g. Zepp Open Platform or custom login) and per-user tokens/playlists.

---

## 8. References (this repo)

- [Zepp OS architecture & BLE](zeppos-docs/docs/guides/architecture/arc.mdx)
- [Bluetooth communication (MessageBuilder)](zeppos-docs/docs/guides/best-practice/bluetooth-communication.mdx)
- [Side Service messaging](zeppos-docs/docs/reference/side-service-api/messaging.mdx)
- [Side Service fetch](zeppos-docs/docs/reference/side-service-api/fetch.mdx)
- [HeartRate sensor](zeppos-docs/docs/reference/device-app-api/newAPI/sensor/HeartRate.mdx)
- [Device list (Bip 6)](zeppos-docs/docs/reference/related-resources/device-list.mdx)
- [ZEPP_OS_AMAZFIT_BIP6_GUIDE.md](../ZEPP_OS_AMAZFIT_BIP6_GUIDE.md)

---

This architecture satisfies: **custom app calls backend only**; **no Zepp–Spotify integration**; Spotify auth and tokens **configured on the backend**; watch sends HR only; playback on user’s Spotify device via Web API; Premium user; playlist-per-zone; no offline; IBM Code Engine; single-user MVP. Implementation can follow this doc and the linked Zepp OS docs.
