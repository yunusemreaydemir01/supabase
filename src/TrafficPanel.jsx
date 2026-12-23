import { useState } from 'react'
import { isStage, tryApi } from './supabase.js'
import { clearTraffic, useTraffic } from './traffic.js'

const FILTERS = ['All', 'REST', 'WS', 'AUTH', 'STORAGE']
const METHOD_LABEL = { WS: 'WebSocket' }

export default function TrafficPanel() {
  const entries = useTraffic()
  const [filter, setFilter] = useState('All')
  const [heartbeats, setHeartbeats] = useState(false)
  const [openId, setOpenId] = useState(null)
  const [path, setPath] = useState('questions?select=body,vote_count&limit=3')

  const visible = entries
    .filter((e) => (filter === 'All' || e.service === filter) && (heartbeats || !e.heartbeat))
    .reverse()

  return (
    <aside className="traffic" aria-label="Live requests">
      <header>
        <h2>Behind the scenes</h2>
        <button type="button" onClick={clearTraffic}>Clear</button>
      </header>
      <form
        className="try"
        onSubmit={(e) => {
          e.preventDefault()
          tryApi(path).catch(() => {}) // the error shows up in the list
        }}
      >
        <label htmlFor="api">Try the API: GET /rest/v1/</label>
        <div>
          <input id="api" value={path} onChange={(e) => setPath(e.target.value)} spellCheck={false} autoCapitalize="none" required />
          <button>Send</button>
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
        {visible.length === 0 && <li className="empty">No requests yet.</li>}
      </ol>
      <footer>
        {isStage
          ? 'All traffic from this browser, plus participants’ HTTP requests. '
          : 'Traffic from this browser only. '}
        Tokens and passwords are hidden. The panel’s own broadcast traffic is not listed.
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
        <time>{e.time.toLocaleTimeString('en-GB')}</time>
        <span className="tag">{ws ? `WS ${e.dir}` : e.method}</span>
        <span className="what">{ws ? e.title : e.path}</span>
        {e.source !== 'me' && <span className="who">participant {e.source}</span>}
        {!ws && (
          <span className={`status ${state}`}>
            {state === 'pending' ? '…' : `${e.status || 'error'} · ${e.ms} ms`}
          </span>
        )}
      </button>
      {open && (
        <div className="detail">
          {ws ? <Block title="Channel" text={e.path} /> : <Block title="Request" text={`${e.method} ${e.path}`} />}
          {e.role && <Block title="Database role" text={e.role} />}
          {e.sql && <Block title="Approximate SQL (RLS conditions are added on top)" text={e.sql} />}
          {e.request && <Block title={ws ? 'Message' : 'Request body'} text={e.request} />}
          {e.response && <Block title="Response" text={e.response} />}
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
