import { createClient } from '@supabase/supabase-js'
import { LoggedWebSocket, loggedFetch, shareTraffic } from './traffic.js'

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.replace(/\/+$/, '')
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY
export const configured = Boolean(SUPABASE_URL && SUPABASE_KEY)
export const isStage = new URLSearchParams(location.search).has('sunum')
export const IMAGE_BUCKET = 'question-images'

// OAuth hatası adres çubuğunda döner; istemci adresi temizlemeden önce oku.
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

// "API dene" kutusu: tarayıcıdan doğrudan REST isteği, arada backend yok.
export async function tryApi(path) {
  const { data } = await supabase.auth.getSession()
  const headers = { apikey: SUPABASE_KEY }
  if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`
  return loggedFetch(`${SUPABASE_URL}/rest/v1/${path.replace(/^\/?(rest\/v1\/)?/, '')}`, { headers })
}
