/**
 * Load `.env` into process.env (does not override existing env vars).
 * Zero dependencies — safe for Code Engine if you inject env there instead.
 */

const fs = require('fs')
const path = require('path')

function loadDotEnv(filePath) {
  const p = filePath || path.join(__dirname, '.env')
  if (!fs.existsSync(p)) return
  const text = fs.readFileSync(p, 'utf8')
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    let val = trimmed.slice(eq + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    if (process.env[key] === undefined) {
      process.env[key] = val
    }
  }
}

module.exports = { loadDotEnv }
