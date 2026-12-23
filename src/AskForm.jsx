import { useRef, useState } from 'react'
import { IMAGE_BUCKET, supabase } from './supabase.js'
import { randomId } from './traffic.js'

const MAX_IMAGE = 10 * 1024 * 1024
const EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }

export default function AskForm({ user, onAsk }) {
  const [body, setBody] = useState('')
  const [file, setFile] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const picker = useRef(null)

  function pick(event) {
    const chosen = event.target.files[0]
    event.target.value = ''
    if (!chosen) return
    if (!EXTENSIONS[chosen.type]) return setError('Choose a PNG, JPEG, WebP or GIF.')
    if (chosen.size > MAX_IMAGE) return setError('The image must be smaller than 10 MB.')
    setError(null)
    setFile(chosen)
  }

  async function send() {
    const storage = supabase.storage.from(IMAGE_BUCKET)
    let path = null
    if (file) {
      path = `${user.id}/${randomId()}.${EXTENSIONS[file.type]}`
      const { error } = await storage.upload(path, file, { contentType: file.type })
      if (error) return `Could not upload the image: ${error.message}`
    }
    const row = path ? { body: body.trim(), image_path: path } : { body: body.trim() }
    const error = await onAsk(row)
    if (error) {
      if (path) await storage.remove([path])
      return `Could not send the question: ${error}`
    }
    setBody('')
    setFile(null)
    return null
  }

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError(await send())
    setBusy(false)
  }

  return (
    <form className="card ask" onSubmit={submit}>
      <textarea
        aria-label="Your question"
        placeholder="Type your question…"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={500}
        rows={3}
        required
      />
      <div className="row">
        <input ref={picker} type="file" accept={Object.keys(EXTENSIONS).join(',')} onChange={pick} hidden />
        {file ? (
          <button type="button" onClick={() => setFile(null)}>
            {file.name.slice(0, 24)} ✕
          </button>
        ) : (
          <button type="button" onClick={() => picker.current.click()}>Add image</button>
        )}
        <button className="primary" disabled={busy || !body.trim()}>
          {busy ? 'Sending…' : 'Send'}
        </button>
      </div>
      {error && <p className="notice" role="alert">{error}</p>}
    </form>
  )
}
