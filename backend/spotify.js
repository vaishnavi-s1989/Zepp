/**
 * Spotify Web API helpers (Node built-in https only).
 * @see https://developer.spotify.com/documentation/web-api
 */

const https = require('https')
const querystring = require('querystring')

const ACCOUNTS = 'accounts.spotify.com'
const API = 'api.spotify.com'

/** User-delegated token (refresh_token grant) */
let userCachedAccessToken = ''
let userCachedAccessExpiry = 0

/** App-only token (client_credentials grant) — cannot call /v1/me or user playback */
let clientCredentialsCachedToken = ''
let clientCredentialsCachedExpiry = 0

function httpsJson(method, hostname, path, headers, bodyObj) {
  return new Promise((resolve, reject) => {
    const body = bodyObj ? JSON.stringify(bodyObj) : null
    const req = https.request(
      {
        hostname,
        path,
        method,
        headers: {
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...headers
        }
      },
      (res) => {
        let data = ''
        res.on('data', (c) => {
          data += c
        })
        res.on('end', () => {
          if (res.statusCode === 204 || data === '') {
            resolve({ statusCode: res.statusCode, body: null })
            return
          }
          try {
            resolve({ statusCode: res.statusCode, body: JSON.parse(data) })
          } catch (e) {
            resolve({ statusCode: res.statusCode, body: data, raw: true })
          }
        })
      }
    )
    req.on('error', reject)
    if (body) req.write(body)
    req.end()
  })
}

async function refreshAccessToken() {
  const id = process.env.SPOTIFY_CLIENT_ID
  const secret = process.env.SPOTIFY_CLIENT_SECRET
  const refresh = process.env.SPOTIFY_REFRESH_TOKEN
  if (!id || !secret || !refresh) {
    throw new Error('SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN required')
  }
  const now = Date.now()
  if (userCachedAccessToken && now < userCachedAccessExpiry - 60_000) {
    return userCachedAccessToken
  }
  const basicAuth = Buffer.from(`${id}:${secret}`).toString('base64')
  const { statusCode, body } = await httpsFormPost('/api/token', {
    grant_type: 'refresh_token',
    refresh_token: refresh
  }, basicAuth)

  if (statusCode !== 200 || !body.access_token) {
    throw new Error(`Spotify token refresh failed: ${JSON.stringify(body)}`)
  }
  userCachedAccessToken = body.access_token
  userCachedAccessExpiry = now + (body.expires_in || 3600) * 1000
  return userCachedAccessToken
}

/**
 * @param {string} path
 * @param {Record<string, string>} form
 * @param {string} basicAuth base64 client_id:client_secret
 */
async function httpsFormPost(path, form, basicAuth) {
  const body = querystring.stringify(form)
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: ACCOUNTS,
        path,
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(body)
        }
      },
      (res) => {
        let data = ''
        res.on('data', (c) => {
          data += c
        })
        res.on('end', () => {
          try {
            resolve({ statusCode: res.statusCode, body: JSON.parse(data) })
          } catch (e) {
            reject(new Error(data))
          }
        })
      }
    )
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

/**
 * POST /api/token with grant_type=client_credentials (no user context).
 * Equivalent to:
 * curl -X POST "https://accounts.spotify.com/api/token" \
 *   -H "Content-Type: application/x-www-form-urlencoded" \
 *   -d "grant_type=client_credentials&client_id=...&client_secret=..."
 * @see https://developer.spotify.com/documentation/web-api/tutorials/client-credentials-flow
 */
async function httpsFormPostClientCredentials(form) {
  const body = querystring.stringify(form)
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: ACCOUNTS,
        path: '/api/token',
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(body)
        }
      },
      (res) => {
        let data = ''
        res.on('data', (c) => {
          data += c
        })
        res.on('end', () => {
          try {
            resolve({ statusCode: res.statusCode, body: JSON.parse(data) })
          } catch (e) {
            reject(new Error(data))
          }
        })
      }
    )
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

async function getClientCredentialsAccessToken() {
  const id = process.env.SPOTIFY_CLIENT_ID
  const secret = process.env.SPOTIFY_CLIENT_SECRET
  if (!id || !secret) {
    throw new Error(
      'SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET required for client_credentials'
    )
  }
  const now = Date.now()
  if (
    clientCredentialsCachedToken &&
    now < clientCredentialsCachedExpiry - 60_000
  ) {
    return clientCredentialsCachedToken
  }
  const { statusCode, body } = await httpsFormPostClientCredentials({
    grant_type: 'client_credentials',
    client_id: id,
    client_secret: secret
  })
  if (statusCode !== 200 || !body.access_token) {
    throw new Error(
      `Spotify client_credentials failed: ${JSON.stringify(body)}`
    )
  }
  clientCredentialsCachedToken = body.access_token
  clientCredentialsCachedExpiry =
    now + (body.expires_in || 3600) * 1000
  return clientCredentialsCachedToken
}

/** Short-lived user access token (from OAuth). Alias: SPOTIFY_AUTHORIZATION_TOKEN */
function accessTokenFromEnv() {
  return (
    process.env.SPOTIFY_ACCESS_TOKEN ||
    process.env.SPOTIFY_AUTHORIZATION_TOKEN ||
    ''
  )
}

/**
 * Access token for Web API calls.
 * 1) SPOTIFY_ACCESS_TOKEN / SPOTIFY_AUTHORIZATION_TOKEN (manual user token)
 * 2) Else refresh_token grant if SPOTIFY_REFRESH_TOKEN is set (user playback + /v1/me)
 * 3) Else client_credentials (app-only; NOT for /v1/me or user player — use for search etc.)
 *
 * Set SPOTIFY_PREFER_CLIENT_CREDENTIALS=1 to skip refresh and use client_credentials
 * when both are possible (only if you know you need app-only APIs).
 */
async function apiAccessToken() {
  const direct = accessTokenFromEnv()
  if (direct) return direct

  const preferCc = process.env.SPOTIFY_PREFER_CLIENT_CREDENTIALS === '1'
  const hasRefresh = Boolean(process.env.SPOTIFY_REFRESH_TOKEN)

  if (!preferCc && hasRefresh) {
    return refreshAccessToken()
  }

  return getClientCredentialsAccessToken()
}

/**
 * GET /v1/me/player — 204 = no active state
 * @returns {Promise<{ is_playing: boolean, item: { id: string, duration_ms: number } | null, progress_ms: number } | null>}
 */
async function getPlaybackState() {
  const token = await apiAccessToken()
  const { statusCode, body } = await httpsJson('GET', API, '/v1/me/player', {
    Authorization: `Bearer ${token}`
  })
  if (statusCode === 204 || !body) return null
  if (statusCode !== 200) {
    console.warn('[spotify] getPlaybackState', statusCode, body)
    return null
  }
  return {
    is_playing: Boolean(body.is_playing),
    item: body.item
      ? { id: body.item.id, duration_ms: body.item.duration_ms || 0 }
      : null,
    progress_ms: body.progress_ms || 0
  }
}

/**
 * Start playback with a playlist context.
 * @param {string} playlistUri spotify:playlist:...
 */
async function startPlaylistPlayback(playlistUri) {
  const token = await apiAccessToken()
  const deviceId = process.env.SPOTIFY_DEVICE_ID
  const q = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : ''
  const { statusCode, body } = await httpsJson(
    'PUT',
    API,
    `/v1/me/player/play${q}`,
    { Authorization: `Bearer ${token}` },
    { context_uri: playlistUri }
  )
  if (statusCode !== 204 && statusCode !== 200) {
    const msg = body && !body.raw ? JSON.stringify(body) : String(body)
    throw new Error(`Spotify play failed ${statusCode}: ${msg}`)
  }
  return { ok: true }
}

/**
 * Start playback for explicit track URIs (e.g. from liked songs).
 * @param {string[]} uris spotify:track:... (max 100)
 */
async function startTrackUrisPlayback(uris) {
  if (!uris || !uris.length) {
    throw new Error('At least one spotify:track: URI required')
  }
  const token = await apiAccessToken()
  const deviceId = process.env.SPOTIFY_DEVICE_ID
  const q = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : ''
  const { statusCode, body } = await httpsJson(
    'PUT',
    API,
    `/v1/me/player/play${q}`,
    { Authorization: `Bearer ${token}` },
    { uris: uris.slice(0, 100) }
  )
  if (statusCode !== 204 && statusCode !== 200) {
    const msg = body && !body.raw ? JSON.stringify(body) : String(body)
    throw new Error(`Spotify play failed ${statusCode}: ${msg}`)
  }
  return { ok: true }
}

/**
 * GET /v1/me/tracks — saved ("liked") tracks. Requires OAuth scope user-library-read.
 * @see https://developer.spotify.com/documentation/web-api/reference/get-users-saved-tracks
 */
async function getSavedTracks(limit = 20, offset = 0) {
  const token = await apiAccessToken()
  const path = `/v1/me/tracks?limit=${encodeURIComponent(Math.min(limit, 50))}&offset=${encodeURIComponent(offset)}`
  const { statusCode, body } = await httpsJson('GET', API, path, {
    Authorization: `Bearer ${token}`
  })
  if (statusCode !== 200 || !body || body.raw) {
    throw new Error(`GET /v1/me/tracks failed ${statusCode}: ${JSON.stringify(body)}`)
  }
  const items = (body.items || [])
    .map((row) => {
      const t = row.track
      if (!t || !t.uri) return null
      return { uri: t.uri, name: t.name, id: t.id }
    })
    .filter(Boolean)
  return { items, total: body.total }
}

/**
 * Fetch liked tracks and start the first (or random) one.
 * @param {{ random?: boolean, offset?: number }} opts
 */
async function playRandomOrFirstLikedTrack(opts = {}) {
  const { random = false, offset = 0 } = opts
  const { items, total } = await getSavedTracks(50, offset)
  if (!items.length) {
    throw new Error('No saved tracks in your library')
  }
  let pick
  if (random && items.length > 1) {
    pick = items[Math.floor(Math.random() * items.length)]
  } else {
    pick = items[0]
  }
  await startTrackUrisPlayback([pick.uri])
  return { track: pick, total }
}

/**
 * Exchange authorization code for tokens (OAuth callback).
 */
async function exchangeCodeForTokens(code, redirectUri) {
  const id = process.env.SPOTIFY_CLIENT_ID
  const secret = process.env.SPOTIFY_CLIENT_SECRET
  if (!id || !secret) throw new Error('SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET required')
  const auth = Buffer.from(`${id}:${secret}`).toString('base64')
  const { statusCode, body } = await httpsFormPost(
    '/api/token',
    {
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri
    },
    auth
  )
  if (statusCode !== 200) {
    throw new Error(JSON.stringify(body))
  }
  return body
}

function buildAuthorizeUrl(redirectUri, state) {
  const id = process.env.SPOTIFY_CLIENT_ID
  const scopes = [
    'user-modify-playback-state',
    'user-read-playback-state',
    'user-read-currently-playing',
    'user-library-read',
    'user-read-email',
    'user-read-private'
  ].join(' ')
  const q = querystring.stringify({
    response_type: 'code',
    client_id: id,
    scope: scopes,
    redirect_uri: redirectUri,
    state: state || 'hr-spotify',
    // Show consent so Spotify returns refresh_token on re-link too
    prompt: 'consent'
  })
  return `https://accounts.spotify.com/authorize?${q}`
}

function spotifyConfigured() {
  const hasBearer = Boolean(accessTokenFromEnv())
  const hasRefresh = Boolean(
    process.env.SPOTIFY_CLIENT_ID &&
      process.env.SPOTIFY_CLIENT_SECRET &&
      process.env.SPOTIFY_REFRESH_TOKEN
  )
  const hasClientCreds = Boolean(
    process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET
  )
  return hasBearer || hasRefresh || hasClientCreds
}

/**
 * GET /v1/me — Spotify user id, display name, product (premium vs free), etc.
 * @see https://developer.spotify.com/documentation/web-api/reference/get-current-users-profile
 */
async function getCurrentUserProfile() {
  const token = await apiAccessToken()
  const { statusCode, body } = await httpsJson('GET', API, '/v1/me', {
    Authorization: `Bearer ${token}`
  })
  if (statusCode !== 200 || !body || body.raw) {
    throw new Error(`GET /v1/me failed ${statusCode}: ${JSON.stringify(body)}`)
  }
  return {
    id: body.id,
    display_name: body.display_name || null,
    email: body.email || null,
    product: body.product || null,
    uri: body.uri || null,
    country: body.country || null
  }
}

/**
 * GET /v1/me/player/devices — pick SPOTIFY_DEVICE_ID for playback target.
 */
async function getPlayerDevices() {
  const token = await apiAccessToken()
  const { statusCode, body } = await httpsJson(
    'GET',
    API,
    '/v1/me/player/devices',
    { Authorization: `Bearer ${token}` }
  )
  if (statusCode !== 200 || !body || body.raw) {
    throw new Error(`devices failed ${statusCode}: ${JSON.stringify(body)}`)
  }
  const devices = (body.devices || []).map((d) => ({
    id: d.id,
    name: d.name,
    type: d.type,
    is_active: d.is_active,
    is_restricted: d.is_restricted,
    volume_percent: d.volume_percent
  }))
  return { devices }
}

module.exports = {
  getPlaybackState,
  startPlaylistPlayback,
  startTrackUrisPlayback,
  getSavedTracks,
  playRandomOrFirstLikedTrack,
  exchangeCodeForTokens,
  buildAuthorizeUrl,
  spotifyConfigured,
  refreshAccessToken,
  getClientCredentialsAccessToken,
  /**
   * Env bearer → refresh_token (if set) → client_credentials.
   * User playback needs refresh or user bearer, not client_credentials alone.
   */
  getAccessToken: apiAccessToken,
  getCurrentUserProfile,
  getPlayerDevices
}
