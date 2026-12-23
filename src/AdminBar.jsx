import { useState } from 'react'
import { deleteQuestions } from './deleteQuestions.js'

export default function AdminBar({ isAdmin, error, count }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  if (error) return <p className="notice" role="alert">Could not check admin access: {error}. Has sql/05_admin.sql been run?</p>
  if (isAdmin === undefined) return null
  if (!isAdmin) return <p className="notice" role="alert">This account is not an admin. <a href="./">Go to the questions</a></p>

  async function removeAll() {
    setBusy(true)
    try {
      const deleted = await deleteQuestions()
      setNotice(`Questions deleted: ${deleted}`)
    } catch (e) {
      setNotice(`Could not delete the questions: ${e.message}`)
    }
    setBusy(false)
    setConfirming(false)
  }

  return (
    <section className="card admin">
      <div className="row">
        <h2>Admin</h2>
        <span className="spacer" />
        <a className="button" href="./">Participant view</a>
        <a className="button" href="?stage">Stage view</a>
      </div>
      <p className="hint">Delete questions one by one below, or all at once. Deletions appear on every screen immediately.</p>
      {confirming ? (
        <div className="row">
          <button type="button" className="primary" disabled={busy} onClick={removeAll}>
            {busy ? 'Deleting…' : 'Yes, delete every question and vote'}
          </button>
          <button type="button" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>
        </div>
      ) : (
        <div className="row">
          <button type="button" disabled={count === 0} onClick={() => { setNotice(null); setConfirming(true) }}>
            Delete all questions
          </button>
        </div>
      )}
      {notice && <p className="notice" role="status">{notice}</p>}
    </section>
  )
}
