import { BaseSideService, settingsLib } from '@zeppos/zml/base-side'
import { STORAGE_KEYS } from '../utils/config/constants'

function getConfig() {
  const backendUrl = (settingsLib.getItem(STORAGE_KEYS.BACKEND_URL) || '').trim()
  const appApiKey = (settingsLib.getItem(STORAGE_KEYS.APP_API_KEY) || '').trim()
  const userId = (settingsLib.getItem(STORAGE_KEYS.USER_ID) || 'mvp-user').trim()
  return { backendUrl, appApiKey, userId }
}

async function postHrToBackend(hr, timestamp) {
  const { backendUrl, appApiKey, userId } = getConfig()

  if (!backendUrl) {
    throw new Error('BACKEND_URL not configured in Mini Program settings')
  }

  const url = `${backendUrl.replace(/\/$/, '')}/hr`
  const headers = {
    'Content-Type': 'application/json'
  }
  if (appApiKey) {
    headers.Authorization = `Bearer ${appApiKey}`
  }

  const response = await fetch({
    url,
    method: 'POST',
    headers,
    body: JSON.stringify({
      user_id: userId,
      hr,
      timestamp
    })
  })

  const raw = response.body
  const body = typeof raw === 'string' ? JSON.parse(raw) : raw
  if (body && body.error) {
    throw new Error(body.error)
  }
  return body
}

AppSideService(
  BaseSideService({
    onInit() {},
    onRequest(req, res) {
      if (req.method === 'POST_HR') {
        const { hr, timestamp } = req.params || {}
        if (typeof hr !== 'number' || hr <= 0) {
          res(new Error('invalid hr'), { result: null })
          return
        }
        postHrToBackend(hr, timestamp)
          .then((body) => {
            res(null, {
              result: {
                ok: true,
                message: (body && body.message) || 'HR sent',
                zone: body && body.zone
              }
            })
          })
          .catch((err) => {
            console.log('[hr-spotify-sync] post failed', err)
            res(err, { result: null })
          })
        return
      }
      res(new Error('unknown method'), { result: null })
    },
    onRun() {},
    onDestroy() {}
  })
)
