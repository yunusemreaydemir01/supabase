import { useState } from 'react'
import { isStage, tryApi } from './supabase.js'
import { clearTraffic, useTraffic } from './traffic.js'

const FILTERS = ['Tümü', 'REST', 'WS', 'AUTH', 'STORAGE']
const METHOD_LABEL = { WS: 'WebSocket' }

export default function TrafficPanel() {
  const entries = useTraffic()
  const [filter, setFilter] = useState('Tümü')
  const [heartbeats, setHeartbeats] = useState(false)
  const [openId, setOpenId] = useState(null)
  const [path, setPath] = useState('questions?select=body,vote_count&limit=3')

  const visible = entries
    .filter((e) => (filter === 'Tümü' || e.service === filter) && (heartbeats || !e.heartbeat))
    .reverse()

  return (
    <aside className="traffic" aria-label="Canlı istekler">
      <header>
        <h2>Perde arkası</h2>
        <button type="button" onClick={clearTraffic}>Temizle</button>
      </header>
      <form
        className="try"
        onSubmit={(e) => {
          e.preventDefault()
          tryApi(path).catch(() => {}) // hata listede görünür
        }}
      >
        <label htmlFor="api">API dene: GET /rest/v1/</label>
        <div>
          <input id="api" value={path} onChange={(e) => setPath(e.target.value)} spellCheck={false} autoCapitalize="none" required />
          <button>Gönder</button>
        </div>
      </form>
      <div className="filters">
        {FILTERS.map((f) => (
          <button type="button" key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {METHOD_LABEL[f] ?? f}
          </button>
        ))}
        <label>
          <input type="checkbox" checked={heartbeats} onChange={(e) => setHeartbeats(e.target.checked)} /> heartbeat
        </label>
      </div>
      <ol>
        {visible.map((e) => (
          <Entry key={e.id} entry={e} open={openId === e.id} onToggle={() => setOpenId(openId === e.id ? null : e.id)} />
        ))}
        {visible.length === 0 && <li className="empty">Henüz istek yok.</li>}
      </ol>
      <footer>
        {isStage
          ? 'Bu tarayıcının tüm trafiği ve katılımcıların HTTP istekleri. '
          : 'Yalnızca bu tarayıcının trafiği. '}
        Jeton ve parolalar gizlenir. Panelin kendi yayın trafiği listelenmez.
      </footer>
    </aside>
  )
}

function Entry({ entry: e, open, onToggle }) {
  const ws = e.service === 'WS'
  const state = ws ? '' : e.status === undefined ? 'pending' : e.status >= 200 && e.status < 400 ? 'ok' : 'fail'
  return (
    <li className={`entry ${e.service.toLowerCase()}`}>
      <button type="button" aria-expanded={open} onClick={onToggle}>
        <time>{e.time.toLocaleTimeString('tr-TR')}</time>
        <span className="tag">{ws ? `WS ${e.dir}` : e.method}</span>
        <span className="what">{ws ? e.title : e.path}</span>
        {e.source !== 'me' && <span className="who">katılımcı {e.source}</span>}
        {!ws && (
          <span className={`status ${state}`}>
            {state === 'pending' ? '…' : `${e.status || 'hata'} · ${e.ms} ms`}
          </span>
        )}
      </button>
      {open && (
        <div className="detail">
          {ws ? <Block title="Kanal" text={e.path} /> : <Block title="İstek" text={`${e.method} ${e.path}`} />}
          {e.role && <Block title="Veritabanı rolü" text={e.role} />}
          {e.sql && <Block title="Yaklaşık SQL karşılığı (RLS koşulları ayrıca eklenir)" text={e.sql} />}
          {e.request && <Block title={ws ? 'Mesaj' : 'Gönderilen'} text={e.request} />}
          {e.response && <Block title="Yanıt" text={e.response} />}
        </div>
      )}
    </li>
  )
}

function Block({ title, text }) {
  if (!text) return null
  return (
    <>
      <h3>{title}</h3>
      <pre>{text}</pre>
    </>
  )
}
