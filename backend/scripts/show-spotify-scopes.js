#!/usr/bin/env node
/**
 * Print scopes Spotify attached to your current refresh token (from token refresh response).
 * If user-library-read is missing, remove the app at spotify.com/account/apps and visit /auth/spotify again.
 */
const path = require('path')
const https = require('https')
const qs = require('querystring')
const backendRoot = path.join(__dirname, '..')
require(path.join(backendRoot, 'env.js')).loadDotEnv(path.join(backendRoot, '.env'))

async function main() {
  const id = process.env.SPOTIFY_CLIENT_ID
  const secret = process.env.SPOTIFY_CLIENT_SECRET
  const refresh = process.env.SPOTIFY_REFRESH_TOKEN
  if (!id || !secret || !refresh) {
    console.error('Set SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN')
    process.exit(1)
  }
  const body = qs.stringify({
    grant_type: 'refresh_token',
    refresh_token: refresh
  })
  const auth = Buffer.from(`${id}:${secret}`).toString('base64')
  const res = await new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: 'accounts.spotify.com',
        path: '/api/token',
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(body)
        }
      },
      (r) => {
        let d = ''
        r.on('data', (c) => (d += c))
        r.on('end', () => resolve({ status: r.statusCode, d }))
      }
    )
    req.on('error', reject)
    req.write(body)
    req.end()
  })
  const j = JSON.parse(res.d)
  if (res.status !== 200) {
    console.error(JSON.stringify(j, null, 2))
    process.exit(1)
  }
  console.log('Scopes on this refresh token:')
  console.log(j.scope || '(none)')
  if (!String(j.scope || '').includes('user-library-read')) {
    console.error('\nMissing user-library-read → Liked Songs play will 403.')
    console.error('Fix: https://www.spotify.com/account/apps/ remove this app → open /auth/spotify → paste NEW SPOTIFY_REFRESH_TOKEN.')
    process.exit(2)
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
