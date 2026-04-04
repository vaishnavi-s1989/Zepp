/**
 * HR → zone → pending Spotify playlist (apply when track ends / changes).
 * Spotify tokens only on server. See .env.example and README.md.
 */

const { loadDotEnv } = require('./env')
loadDotEnv()

const http = require('http')
const { URL } = require('url')
const spotify = require('./spotify')

/** Cached after successful Spotify GET /v1/me on startup */
let spotifyUserCache = null

const PORT = Number(process.env.PORT || 8080)
const APP_API_KEY = process.env.APP_API_KEY || ''
const SPOTIFY_REDIRECT_URI = process.env.SPOTIFY_REDIRECT_URI || ''

/** In-memory MVP state per user */
const stateByUser = new Map()

function hrToZone(hr) {
  if (hr < 100) return 1
  if (hr < 130) return 2
  if (hr < 160) return 3
  return 4
}

function getUserState(userId) {
  if (!stateByUser.has(userId)) {
    stateByUser.set(userId, {
      pendingZone: null,
      appliedZone: null,
      lastSeenTrackId: null
    })
  }
  return stateByUser.get(userId)
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (c) => {
      raw += c
      if (raw.length > 1e6) {
        req.destroy()
        reject(new Error('payload too large'))
      }
    })
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch (e) {
        reject(e)
      }
    })
  })
}

function json(res, status, obj) {
  const body = JSON.stringify(obj)
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body)
  })
  res.end(body)
}

function html(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  })
  res.end(body)
}

/** Debug routes: Bearer APP_API_KEY, or localhost only if APP_API_KEY unset */
function authorizeDebug(req, res) {
  if (APP_API_KEY) {
    const auth = req.headers.authorization || ''
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
    if (token !== APP_API_KEY) {
      json(res, 401, { error: 'unauthorized' })
      return false
    }
    return true
  }
  const a = req.socket.remoteAddress || ''
  const loopback =
    a === '127.0.0.1' ||
    a === '::1' ||
    a === '::ffff:127.0.0.1'
  if (!loopback) {
    json(res, 403, {
      error: 'Forbidden: set APP_API_KEY or call /spotify/me from localhost only'
    })
    return false
  }
  return true
}

async function verifySpotifyOnStart() {
  if (!spotify.spotifyConfigured()) return
  try {
    const me = await spotify.getCurrentUserProfile()
    spotifyUserCache = me
    console.log(
      '[spotify] API OK — user id:',
      me.id,
      me.display_name ? `(${me.display_name})` : '',
      me.product ? `[${me.product}]` : ''
    )
  } catch (e) {
    console.error('[spotify] GET /v1/me failed:', e.message)
    console.error(
      '[spotify] Hint: client_credentials tokens cannot access /v1/me or user playback. Set SPOTIFY_REFRESH_TOKEN (OAuth) or a valid user SPOTIFY_ACCESS_TOKEN.'
    )
  }
}

/** Stub when Spotify env not set: never interrupt (always “playing”). */
function stubPlayback() {
  return {
    is_playing: true,
    item: { id: 'stub-track', duration_ms: 999999 },
    progress_ms: 30_000
  }
}

/** Whether we may start a new playlist now (no mid-song interrupt). */
function canApplyPending(playback, st) {
  if (!playback) return true

  const item = playback.item
  const { is_playing, progress_ms } = playback

  if (!item) {
    return !is_playing
  }

  const duration = item.duration_ms || 0
  const tid = item.id

  if (st.lastSeenTrackId && tid && tid !== st.lastSeenTrackId) {
    return true
  }

  if (!is_playing && duration > 0 && progress_ms < duration - 2000) {
    return false
  }

  if (!is_playing) {
    return true
  }

  return false
}

function updateLastTrack(st, playback) {
  if (playback && playback.item && playback.item.id) {
    st.lastSeenTrackId = playback.item.id
  }
}

async function readPlayback() {
  if (!spotify.spotifyConfigured()) {
    return stubPlayback()
  }
  try {
    return await spotify.getPlaybackState()
  } catch (e) {
    console.error('[spotify] getPlaybackState', e.message)
    return stubPlayback()
  }
}

async function tryStartPlaylist(userId, playlistUri) {
  if (!spotify.spotifyConfigured()) {
    console.log('[spotify] not configured; stub play:', playlistUri)
    return { ok: true, stub: true }
  }
  await spotify.startPlaylistPlayback(playlistUri)
  return { ok: true }
}

async function handleHr(userId, hr) {
  const zone = hrToZone(hr)
  const st = getUserState(userId)
  const playlists = {
    1: process.env.ZONE1_PLAYLIST_URI || '',
    2: process.env.ZONE2_PLAYLIST_URI || '',
    3: process.env.ZONE3_PLAYLIST_URI || '',
    4: process.env.ZONE4_PLAYLIST_URI || ''
  }

  if (st.appliedZone == null) {
    st.appliedZone = zone
    st.pendingZone = null
    const playback = await readPlayback()
    updateLastTrack(st, playback)
    return {
      zone,
      message: 'Initial zone recorded (no playlist switch yet)',
      pending_applied: false,
      spotify: spotify.spotifyConfigured()
    }
  }

  if (zone === st.appliedZone) {
    st.pendingZone = null
  } else if (zone !== st.pendingZone) {
    st.pendingZone = zone
  }

  const playback = await readPlayback()

  if (st.pendingZone != null && canApplyPending(playback, st)) {
    const uri = playlists[st.pendingZone]
    if (uri) {
      try {
        await tryStartPlaylist(userId, uri)
        st.appliedZone = st.pendingZone
        st.pendingZone = null
        updateLastTrack(st, await readPlayback())
        return {
          zone,
          message: spotify.spotifyConfigured()
            ? 'Pending zone applied via Spotify'
            : 'Pending zone applied (stub)',
          pending_applied: true
        }
      } catch (e) {
        return {
          zone,
          message: `Spotify error: ${e.message}`,
          pending_applied: false,
          error: true
        }
      }
    }
    st.appliedZone = st.pendingZone
    st.pendingZone = null
    return {
      zone,
      message: 'Pending zone cleared (no playlist URI for zone)',
      pending_applied: true
    }
  }

  updateLastTrack(st, playback)

  return {
    zone,
    message:
      st.pendingZone != null
        ? 'Zone queued; will switch when track ends or pauses (not mid-song)'
        : 'HR received',
    pending_applied: false
  }
}

const server = http.createServer(async (req, res) => {
  const base = `http://127.0.0.1:${PORT}`
  let u
  try {
    u = new URL(req.url || '/', base)
  } catch {
    json(res, 400, { error: 'bad url' })
    return
  }

  if (req.method === 'GET' && u.pathname === '/') {
    const authOk =
      Boolean(process.env.SPOTIFY_CLIENT_ID) && Boolean(SPOTIFY_REDIRECT_URI)
    const authPath = '/auth/spotify'
    html(
      res,
      200,
      `<!DOCTYPE html><html><head><meta charset="utf-8"><title>HR Spotify backend</title></head><body>
      <h1>HR Spotify backend</h1>
      <ul>
        <li><a href="/health"><code>/health</code></a> — status</li>
        <li>${
          authOk
            ? `<a href="${authPath}"><strong>Log in with Spotify</strong></a> → <code>${authPath}</code>`
            : `<strong>OAuth disabled</strong> — set <code>SPOTIFY_CLIENT_ID</code> and <code>SPOTIFY_REDIRECT_URI</code> in <code>.env</code>`
        }</li>
        <li><a href="/spotify/me"><code>/spotify/me</code></a> (localhost or <code>APP_API_KEY</code>)</li>
        <li><a href="/spotify/devices"><code>/spotify/devices</code></a></li>
        <li><code>POST /spotify/play/liked</code> — play from Liked Songs (body optional <code>{"random":true}</code>; needs <code>user-library-read</code> + localhost or <code>APP_API_KEY</code>)</li>
      </ul>
      <p>After login, copy <code>SPOTIFY_REFRESH_TOKEN</code> from the callback page into <code>.env</code> and restart.</p>
      </body></html>`
    )
    return
  }

  if (req.method === 'GET' && u.pathname === '/health') {
    json(res, 200, {
      ok: true,
      spotify: spotify.spotifyConfigured(),
      spotify_user_id: spotifyUserCache ? spotifyUserCache.id : null
    })
    return
  }

  if (req.method === 'GET' && u.pathname === '/spotify/me') {
    if (!authorizeDebug(req, res)) return
    if (!spotify.spotifyConfigured()) {
      json(res, 503, { error: 'Spotify not configured in .env' })
      return
    }
    try {
      const me = await spotify.getCurrentUserProfile()
      spotifyUserCache = me
      json(res, 200, me)
    } catch (e) {
      json(res, 502, { error: e.message })
    }
    return
  }

  if (req.method === 'GET' && u.pathname === '/spotify/devices') {
    if (!authorizeDebug(req, res)) return
    if (!spotify.spotifyConfigured()) {
      json(res, 503, { error: 'Spotify not configured in .env' })
      return
    }
    try {
      const out = await spotify.getPlayerDevices()
      json(res, 200, out)
    } catch (e) {
      json(res, 502, { error: e.message })
    }
    return
  }

  if (req.method === 'POST' && u.pathname === '/spotify/play/liked') {
    if (!authorizeDebug(req, res)) return
    if (!spotify.spotifyConfigured()) {
      json(res, 503, { error: 'Spotify not configured in .env' })
      return
    }
    try {
      let random = false
      try {
        const raw = await parseBody(req)
        if (raw && typeof raw.random === 'boolean') random = raw.random
      } catch {
        /* empty body OK */
      }
      const out = await spotify.playRandomOrFirstLikedTrack({ random })
      json(res, 200, { ok: true, track: out.track, saved_tracks_total: out.total })
    } catch (e) {
      json(res, 502, { error: e.message })
    }
    return
  }

  if (req.method === 'GET' && u.pathname === '/auth/spotify') {
    if (!process.env.SPOTIFY_CLIENT_ID || !SPOTIFY_REDIRECT_URI) {
      json(res, 500, {
        error: 'Set SPOTIFY_CLIENT_ID and SPOTIFY_REDIRECT_URI'
      })
      return
    }
    const url = spotify.buildAuthorizeUrl(SPOTIFY_REDIRECT_URI)
    res.writeHead(302, { Location: url })
    res.end()
    return
  }

  if (req.method === 'GET' && u.pathname === '/auth/spotify/callback') {
    const err = u.searchParams.get('error')
    const code = u.searchParams.get('code')
    if (err) {
      html(
        res,
        400,
        `<pre>Spotify auth error: ${err}</pre>`
      )
      return
    }
    if (!code) {
      html(res, 400, '<pre>Missing code</pre>')
      return
    }
    try {
      const tokens = await spotify.exchangeCodeForTokens(code, SPOTIFY_REDIRECT_URI)
      const refresh = tokens.refresh_token || ''
      const noRefresh = !refresh
      html(
        res,
        200,
        `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Spotify linked</title></head><body>
        <h1>Spotify linked</h1>
        ${
          noRefresh
            ? `<p><strong>No refresh token in response.</strong> Remove this app under
            <a href="https://www.spotify.com/account/apps/" target="_blank" rel="noopener">Spotify → Account → Apps</a>,
            then visit <a href="/auth/spotify">/auth/spotify</a> again.</p>`
            : ''
        }
        <p>Add this line to <code>backend/.env</code> (or your host secrets), then restart the server:</p>
        <pre style="background:#f4f4f4;padding:12px;">SPOTIFY_REFRESH_TOKEN=${refresh || '(paste from textarea below)'}</pre>
        <p><code>SPOTIFY_REFRESH_TOKEN</code> (secret):</p>
        <textarea readonly rows="5" cols="88" style="font-family:monospace;">${refresh}</textarea>
        <p>Clear wrong values: <code>SPOTIFY_ACCESS_TOKEN</code>, <code>SPOTIFY_AUTHORIZATION_TOKEN</code> (or leave unset).
        Optional: <code>ZONE1_PLAYLIST_URI</code> … <code>ZONE4_PLAYLIST_URI</code>, <code>SPOTIFY_DEVICE_ID</code>.</p>
        <p><a href="/">Home</a> · <a href="/health">/health</a></p>
        </body></html>`
      )
    } catch (e) {
      html(res, 500, `<pre>${e.message}</pre>`)
    }
    return
  }

  if (req.method === 'POST' && u.pathname === '/hr') {
    if (APP_API_KEY) {
      const auth = req.headers.authorization || ''
      const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
      if (token !== APP_API_KEY) {
        json(res, 401, { error: 'unauthorized' })
        return
      }
    }

    try {
      const body = await parseBody(req)
      const { user_id: userId, hr } = body
      if (!userId || typeof hr !== 'number') {
        json(res, 400, { error: 'user_id and hr required' })
        return
      }
      const out = await handleHr(String(userId), hr)
      json(res, 200, out)
    } catch (e) {
      json(res, 400, { error: String(e.message || e) })
    }
    return
  }

  json(res, 404, { error: 'not found' })
})

server.listen(PORT, async () => {
  console.log(`hr-spotify-backend listening on :${PORT}`)
  console.log('Spotify configured:', spotify.spotifyConfigured())
  if (process.env.SPOTIFY_CLIENT_ID && SPOTIFY_REDIRECT_URI) {
    console.log(
      `[spotify] OAuth: open http://127.0.0.1:${PORT}/ or http://127.0.0.1:${PORT}/auth/spotify`
    )
    console.log(
      `[spotify] Redirect URI must match dashboard exactly: ${SPOTIFY_REDIRECT_URI}`
    )
  }
  await verifySpotifyOnStart()
})
