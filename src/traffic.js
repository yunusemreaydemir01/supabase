// Supabase istemcisinin fetch ve WebSocket'ini sararak trafiği kaydeder.
import { useSyncExternalStore } from 'react'
import { describeFrame, parseRemote, redact, roleOf, safePath, serviceOf, toSql } from './describe.js'

export const TRAFFIC_CHANNEL = 'traffic'
const MAX_ENTRIES = 300
const MAX_BODY = 4000

// crypto.randomUUID yalnızca https'te var; demo http üzerinden de çalışmalı.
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
  return text.length > MAX_BODY ? `${text.slice(0, MAX_BODY)}\n… (kısaltıldı)` : text
}

function describeBody(body) {
  if (body == null) return null
  if (typeof body === 'string') return parse(body)
  if (body instanceof FormData) {
    const file = [...body.values()].find((v) => v instanceof Blob)
    return file ? `[dosya: ${file.type}, ${Math.ceil(file.size / 1024)} KB]` : '[form verisi]'
  }
  return '[ikili veri]'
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
    // Auth gövdeleri e-posta ve parola taşır; bu ekran yansıtılacağı için hiç göstermeyiz.
    request: body == null ? null : isAuth ? '••• gizlendi (kimlik bilgisi)' : pretty(redact(body)),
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
    finish(0, { response: `Bağlantı hatası: ${error.message}` })
    throw error
  }
  finish(response.status)
  if (isAuth) {
    patch(id, { response: '••• gizlendi (kimlik bilgisi)' })
  } else if (/json|text/.test(response.headers.get('content-type') ?? '')) {
    response
      .clone()
      .text()
      .then((text) => patch(id, { response: text ? pretty(redact(parse(text))) : '(boş)' }))
      .catch(() => {})
  }
  return response
}

// ---- WebSocket ----
export class LoggedWebSocket extends WebSocket {
  constructor(url, protocols) {
    super(url, protocols)
    // Adresin sorgu kısmında API anahtarı var; yalnızca yolu göster.
    const path = new URL(url).pathname
    this.addEventListener('open', () => add({ source: 'me', service: 'WS', dir: '•', path, title: 'Bağlantı açıldı' }))
    this.addEventListener('close', (e) =>
      add({ source: 'me', service: 'WS', dir: '•', path, title: `Bağlantı kapandı (${e.code})` }))
    this.addEventListener('message', (e) => logFrame('↓', e.data))
  }
  send(data) {
    logFrame('↑', data)
    super.send(data)
  }
}

function logFrame(dir, data) {
  if (typeof data !== 'string') {
    // Panelin kendi yayın kanalı ikili çerçeve kullanabilir; onu gösterme.
    if (data instanceof ArrayBuffer && new TextDecoder().decode(data).includes(`realtime:${TRAFFIC_CHANNEL}`)) return
    add({ source: 'me', service: 'WS', dir, title: 'İkili çerçeve' })
    return
  }
  const { topic, event, title, payload, heartbeat } = describeFrame(data)
  if (topic === `realtime:${TRAFFIC_CHANNEL}`) return
  add({ source: 'me', service: 'WS', dir, path: topic, event, title, heartbeat, request: payload && pretty(payload) })
}

// ---- Katılımcı isteklerini sunum ekranına iletme ----
// Katılımcılar kanala abone olmaz, HTTP ile yayın yapar. Böylece mesaj yalnızca
// sunum ekranına gider ve kalabalıkta trafik katlanarak büyümez.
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
    console.warn('İstek kaydı sunum ekranına iletilemedi:', error.message)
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
