// Records traffic by wrapping the fetch and WebSocket used by the Supabase client.
import { useSyncExternalStore } from 'react'
import { describeFrame, parseRemote, redact, roleOf, safePath, serviceOf, toSql } from './describe.js'

export const TRAFFIC_CHANNEL = 'traffic'
const MAX_ENTRIES = 300
const MAX_BODY = 4000

// crypto.randomUUID exists only on https; the demo must also work over http.
export const randomId = (bytes = 8) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('')

const clientId = randomId(2)
let entries = []
let nextId = 1
const listeners = new Set()

function commit(next) {
  entries = next.slice(-MAX_ENTRIES)
  listeners.forEach((l) => l())
}
function add(entry) {
  const id = nextId++
  commit([...entries, { id, time: new Date(), ...entry }])
  return id
}
const patch = (id, change) => commit(entries.map((e) => (e.id === id ? { ...e, ...change } : e)))

export const clearTraffic = () => commit([])
export const useTraffic = () =>
  useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => entries)

const parse = (text) => {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}
const pretty = (value) => {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
  return text.length > MAX_BODY ? `${text.slice(0, MAX_BODY)}\n… (truncated)` : text
}

function describeBody(body) {
  if (body == null) return null
  if (typeof body === 'string') return parse(body)
  if (body instanceof FormData) {
    const file = [...body.values()].find((v) => v instanceof Blob)
    return file ? `[file: ${file.type}, ${Math.ceil(file.size / 1024)} KB]` : '[form data]'
  }
  return '[binary data]'
}

// ---- HTTP ----
export async function loggedFetch(input, init = {}) {
  const url = String(input instanceof Request ? input.url : input)
  const method = (init.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  const service = serviceOf(new URL(url).pathname)
  const isAuth = service === 'AUTH'
  const headers = new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined))
  const body = describeBody(init.body)
  const entry = {
    source: 'me',
    service,
    method,
    path: safePath(url),
    role: roleOf(headers.get('authorization')),
    sql: toSql(method, url, body),
    // Auth bodies carry emails and passwords; this screen is projected, so never show them.
    request: body == null ? null : isAuth ? '••• hidden (credentials)' : pretty(redact(body)),
  }
  const id = add(entry)
  const start = performance.now()
  const finish = (status, change) => {
    const ms = Math.round(performance.now() - start)
    patch(id, { status, ms, ...change })
    share({ client: clientId, method, path: entry.path, role: entry.role, status, ms })
  }

  let response
  try {
    response = await fetch(input, init)
  } catch (error) {
    finish(0, { response: `Connection error: ${error.message}` })
    throw error
  }
  finish(response.status)
  if (isAuth) {
    patch(id, { response: '••• hidden (credentials)' })
  } else if (/json|text/.test(response.headers.get('content-type') ?? '')) {
    response
      .clone()
      .text()
      .then((text) => patch(id, { response: text ? pretty(redact(parse(text))) : '(empty)' }))
      .catch(() => {})
  }
  return response
}

// ---- WebSocket ----
export class LoggedWebSocket extends WebSocket {
  constructor(url, protocols) {
    super(url, protocols)
    // The query string holds the API key; show only the path.
    const path = new URL(url).pathname
    this.addEventListener('open', () => add({ source: 'me', service: 'WS', dir: '•', path, title: 'Connection opened' }))
    this.addEventListener('close', (e) =>
      add({ source: 'me', service: 'WS', dir: '•', path, title: `Connection closed (${e.code})` }))
    this.addEventListener('message', (e) => logFrame('↓', e.data))
  }
  send(data) {
    logFrame('↑', data)
    super.send(data)
  }
}

function logFrame(dir, data) {
  if (typeof data !== 'string') {
    // The panel's own broadcast channel may use binary frames; skip those.
    if (data instanceof ArrayBuffer && new TextDecoder().decode(data).includes(`realtime:${TRAFFIC_CHANNEL}`)) return
    add({ source: 'me', service: 'WS', dir, title: 'Binary frame' })
    return
  }
  const { topic, event, title, payload, heartbeat } = describeFrame(data)
  if (topic === `realtime:${TRAFFIC_CHANNEL}`) return
  add({ source: 'me', service: 'WS', dir, path: topic, event, title, heartbeat, request: payload && pretty(payload) })
}

// ---- Forwarding participant requests to the stage screen ----
// Participants broadcast over HTTP without subscribing to the channel. Messages reach
// only the stage screen, so traffic does not multiply with a large audience.
let shareTarget = null
let queue = []
let timer = null

export function shareTraffic(url, key) {
  shareTarget = { url: `${url}/realtime/v1/api/broadcast`, key }
}

function share(entry) {
  if (!shareTarget) return
  queue.push(entry)
  timer ??= setTimeout(flush, 400)
}

async function flush() {
  timer = null
  const messages = [{ topic: TRAFFIC_CHANNEL, event: 'http', payload: { entries: queue.splice(0, 50) } }]
  try {
    const res = await fetch(shareTarget.url, {
      method: 'POST',
      headers: { apikey: shareTarget.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
  } catch (error) {
    console.warn('Could not forward the request log to the stage screen:', error.message)
  }
}

export function receiveTraffic(supabase) {
  const channel = supabase
    .channel(TRAFFIC_CHANNEL)
    .on('broadcast', { event: 'http' }, ({ payload }) => {
      if (!Array.isArray(payload?.entries)) return
      for (const raw of payload.entries.slice(0, 50)) {
        const entry = parseRemote(raw)
        if (entry) add({ source: entry.client, ...entry })
      }
    })
    .subscribe()
  return () => supabase.removeChannel(channel)
}
