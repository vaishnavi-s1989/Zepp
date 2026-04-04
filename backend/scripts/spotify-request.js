#!/usr/bin/env node
/**
 * Call Spotify Web API using tokens from backend/.env
 * Usage (from repo root or backend/):
 *   node scripts/spotify-request.js devices
 *   node scripts/spotify-request.js me
 *   node scripts/spotify-request.js player
 *   node scripts/spotify-request.js raw GET /v1/me/following?type=artist
 */

const path = require('path')
const https = require('https')

const backendRoot = path.join(__dirname, '..')
require(path.join(backendRoot, 'env.js')).loadDotEnv(
  path.join(backendRoot, '.env')
)

const spotify = require(path.join(backendRoot, 'spotify.js'))

const PATHS = {
  devices: '/v1/me/player/devices',
  me: '/v1/me',
  player: '/v1/me/player'
}

function httpsGet(hostname, pathname, headers) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      { hostname, path: pathname, method: 'GET', headers },
      (res) => {
        let data = ''
        res.on('data', (c) => {
          data += c
        })
        res.on('end', () => {
          resolve({ status: res.statusCode, body: data })
        })
      }
    )
    req.on('error', reject)
    req.end()
  })
}

async function main() {
  const mode = process.argv[2] || 'devices'
  const token = await spotify.getAccessToken()

  if (mode === 'raw') {
    const method = process.argv[3] || 'GET'
    const p = process.argv[4] || '/v1/me'
    if (method !== 'GET') {
      console.error('Only GET supported in raw mode for now')
      process.exit(1)
    }
    const { status, body } = await httpsGet('api.spotify.com', p, {
      Authorization: `Bearer ${token}`
    })
    console.log('status', status)
    try {
      console.log(JSON.stringify(JSON.parse(body), null, 2))
    } catch {
      console.log(body)
    }
    return
  }

  const apiPath = PATHS[mode]
  if (!apiPath) {
    console.error('Unknown mode. Use: devices | me | player | raw GET <path>')
    process.exit(1)
  }

  const { status, body } = await httpsGet('api.spotify.com', apiPath, {
    Authorization: `Bearer ${token}`
  })
  console.log('HTTP', status, apiPath)
  try {
    console.log(JSON.stringify(JSON.parse(body), null, 2))
  } catch {
    console.log(body)
  }
}

main().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
