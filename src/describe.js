// İzleme panelinin saf fonksiyonları: isteği insan diline ve yaklaşık SQL'e çevirir,
// sırları (jeton, parola, anahtar) ayıklar.

const OPS = {
  eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike', is: 'is',
}
const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'columns', 'on_conflict', 'or', 'and'])

export function serviceOf(pathname) {
  if (pathname.startsWith('/rest/')) return 'REST'
  if (pathname.startsWith('/auth/')) return 'AUTH'
  if (pathname.startsWith('/storage/')) return 'STORAGE'
  return 'HTTP'
}

const literal = (v) => {
  if (v === null) return 'null'
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  if (typeof v === 'object') return `'${JSON.stringify(v).replaceAll("'", "''")}'`
  return /^-?\d+(\.\d+)?$/.test(v) ? v : `'${String(v).replaceAll("'", "''")}'`
}

// PostgREST isteğinin yaklaşık SQL karşılığı. Çeviremediği bir şey varsa
// yanlış SQL göstermek yerine null döner.
export function toSql(method, url, body) {
  const { pathname, searchParams } = new URL(url)
  const table = pathname.match(/^\/rest\/v1\/(\w+)$/)?.[1]
  if (!table || searchParams.has('or') || searchParams.has('and')) return null

  const where = []
  for (const [column, raw] of searchParams) {
    if (RESERVED.has(column)) continue
    const dot = raw.indexOf('.')
    const op = OPS[raw.slice(0, dot)]
    if (dot < 0 || !op) return null
    const value = raw.slice(dot + 1)
    where.push(`${column} ${op} ${op === 'is' ? value : literal(value)}`)
  }
  const whereSql = where.length ? `\nwhere ${where.join(' and ')}` : ''

  if (method === 'GET') {
    const select = searchParams.get('select') || '*'
    if (select.includes('(')) return null
    let sql = `select ${select.replaceAll(',', ', ')}\nfrom ${table}${whereSql}`
    const order = searchParams.get('order')
    if (order) sql += `\norder by ${order.split(',').map((o) => o.replaceAll('.', ' ')).join(', ')}`
    if (searchParams.get('limit')) sql += `\nlimit ${searchParams.get('limit')}`
    if (searchParams.get('offset')) sql += `\noffset ${searchParams.get('offset')}`
    return sql + ';'
  }
  if (method === 'DELETE') return `delete from ${table}${whereSql};`
  if (method === 'POST' && body && typeof body === 'object' && !Array.isArray(body)) {
    const keys = Object.keys(body)
    return `insert into ${table} (${keys.join(', ')})\nvalues (${keys.map((k) => literal(body[k])).join(', ')});`
  }
  return null
}

// Auth isteklerinin sorgu dizesinde jeton olabilir; yalnızca zararsız grant_type kalır.
export function safePath(url) {
  const { pathname, search, searchParams } = new URL(url)
  if (serviceOf(pathname) !== 'AUTH') return pathname + decodeURIComponent(search.replaceAll('+', ' '))
  const grant = searchParams.get('grant_type')
  return pathname + (grant ? `?grant_type=${grant}` : '')
}

// Authorization başlığından veritabanı rolü. Oturum yoksa istek anon rolüyle çalışır.
export function roleOf(authorization) {
  const payload = authorization?.match(/^Bearer [\w-]+\.([\w-]+)\./)?.[1]
  if (!payload) return 'anon'
  try {
    return JSON.parse(atob(payload.replaceAll('-', '+').replaceAll('_', '/'))).role || 'anon'
  } catch {
    return 'anon'
  }
}

const SECRET_KEYS = /token|password|apikey|secret/i
export function redact(value) {
  if (Array.isArray(value)) return value.map(redact)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, SECRET_KEYS.test(k) && v ? '••• gizlendi' : redact(v)]),
    )
  }
  return value
}

// Realtime çerçevesi: dizi (protokol 2.0) ya da nesne (1.0) biçiminde gelir.
export function describeFrame(text) {
  let msg
  try {
    msg = JSON.parse(text)
  } catch {
    return { topic: '', event: 'metin', title: 'Metin çerçevesi', payload: null }
  }
  const [topic, event, raw] = Array.isArray(msg)
    ? [msg[2], msg[3], msg[4]]
    : [msg.topic, msg.event, msg.payload]
  const channel = String(topic).replace(/^realtime:/, '')
  const payload = redact(raw)
  const heartbeat = topic === 'phoenix'
  const title = {
    heartbeat: 'heartbeat',
    phx_join: `Kanala katıl: ${channel}`,
    phx_leave: `Kanaldan ayrıl: ${channel}`,
    phx_reply: heartbeat ? 'heartbeat yanıtı' : `Sunucu yanıtı: ${raw?.status ?? ''}`,
    access_token: 'Oturum jetonu iletildi',
    postgres_changes: `${raw?.data?.type ?? 'Değişiklik'} → ${raw?.data?.table ?? ''}`,
    system: `Sistem: ${raw?.message ?? raw?.status ?? ''}`,
    presence_state: 'Presence durumu',
  }[event] ?? event
  return { topic, event, title, payload, heartbeat }
}

// Başka tarayıcılardan gelen kayıtlar güvenilir değildir: biçimi denetle, uzunluğu sınırla.
export function parseRemote(entry) {
  if (!entry || typeof entry !== 'object') return null
  const { client, method, path, status, ms, role } = entry
  if (![client, method, path, role].every((v) => typeof v === 'string')) return null
  if (!Number.isFinite(status) || !Number.isFinite(ms) || !path.startsWith('/')) return null
  return {
    client: client.slice(0, 8),
    method: method.slice(0, 7),
    path: path.slice(0, 300),
    role: role.slice(0, 20),
    status,
    ms,
    service: serviceOf(path),
  }
}
