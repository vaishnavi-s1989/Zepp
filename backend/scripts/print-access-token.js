#!/usr/bin/env node
/** Print one-line access token for curl (stderr logs go to console). */
const path = require('path')
const backendRoot = path.join(__dirname, '..')
require(path.join(backendRoot, 'env.js')).loadDotEnv(
  path.join(backendRoot, '.env')
)
const spotify = require(path.join(backendRoot, 'spotify.js'))
spotify
  .getAccessToken()
  .then((t) => process.stdout.write(t))
  .catch((e) => {
    console.error(e.message)
    process.exit(1)
  })
