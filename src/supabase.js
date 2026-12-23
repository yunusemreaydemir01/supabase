import { createClient } from '@supabase/supabase-js'
import { LoggedWebSocket, loggedFetch, shareTraffic } from './traffic.js'

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.replace(/\/+$/, '')
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY
export const configured = Boolean(SUPABASE_URL && SUPABASE_KEY)
const page = new URLSearchParams(location.search)
export const isStage = page.has('stage') || page.has('sunum')
export const isAdminPage = !isStage && page.has('admin')
export const IMAGE_BUCKET = 'question-images'

// OAuth errors come back in the address bar; read them before the client clears it.
export const oauthError =
  new URLSearchParams(location.hash.slice(1)).get('error_description') ??
  new URLSearchParams(location.search).get('error_description')

export const supabase = configured
  ? createClient(SUPABASE_URL, SUPABASE_KEY, {
      global: { fetch: loggedFetch },
      realtime: { transport: LoggedWebSocket },
    })
  : null

if (configured && !isStage) shareTraffic(SUPABASE_URL, SUPABASE_KEY)

// "Try the API" box: a REST request straight from the browser, with no backend in between.
export async function tryApi(path) {
  const { data } = await supabase.auth.getSession()
  const headers = { apikey: SUPABASE_KEY }
  if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`
  return loggedFetch(`${SUPABASE_URL}/rest/v1/${path.replace(/^\/?(rest\/v1\/)?/, '')}`, { headers })
}
