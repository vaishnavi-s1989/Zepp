/** How often to send HR to Side Service → backend (ms). Architecture: infrequent sampling. */
export const HR_REPORT_INTERVAL_MS = 60000

/** Settings Storage keys (Side Service / Settings App) */
export const STORAGE_KEYS = {
  BACKEND_URL: 'hr_spotify_backend_url',
  APP_API_KEY: 'hr_spotify_app_api_key',
  USER_ID: 'hr_spotify_user_id'
}
