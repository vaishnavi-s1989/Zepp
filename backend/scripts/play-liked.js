#!/usr/bin/env node
/**
 * Play one track from Spotify "Liked Songs" (GET /v1/me/tracks + PUT /me/player/play).
 * Requires OAuth scope user-library-read (re-visit /auth/spotify after we added it).
 *
 * Usage (from backend/):
 *   node scripts/play-liked.js           # first liked track in first page
 *   node scripts/play-liked.js --random
 */

const path = require('path')
const backendRoot = path.join(__dirname, '..')
require(path.join(backendRoot, 'env.js')).loadDotEnv(path.join(backendRoot, '.env'))
const spotify = require(path.join(backendRoot, 'spotify.js'))

async function main() {
  const random = process.argv.includes('--random')
  try {
    const out = await spotify.playRandomOrFirstLikedTrack({ random })
    console.log('Playing:', out.track.name)
    console.log('URI:', out.track.uri)
    console.log('(saved tracks total:', out.total + ')')
  } catch (e) {
    const msg = e.message || String(e)
    console.error(msg)
    if (msg.includes('403') || msg.includes('Insufficient client scope')) {
      console.error(
        '\nGrant user-library-read: open http://127.0.0.1:8080/auth/spotify (or your server URL), approve, update SPOTIFY_REFRESH_TOKEN in .env, restart.'
      )
    }
    process.exit(1)
  }
}

main()
