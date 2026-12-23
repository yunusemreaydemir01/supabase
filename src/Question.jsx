import { useState } from 'react'
import { deleteQuestions } from './deleteQuestions.js'
import { IMAGE_BUCKET, isStage, supabase } from './supabase.js'

export default function Question({ question, user, isAdmin, voted, onVote }) {
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)
  const own = user?.id === question.user_id
  const storage = supabase.storage.from(IMAGE_BUCKET)

  async function run(action) {
    setBusy(true)
    setNotice(await action())
    setBusy(false)
  }

  async function remove() {
    try {
      const deleted = await deleteQuestions(question.id)
      return deleted === 0 ? 'Blocked by RLS: this question is not yours, 0 rows deleted.' : null
    } catch (error) {
      return error.message
    }
  }

  return (
    <li className="card question">
      <button
        type="button"
        className={`vote ${voted ? 'voted' : ''}`}
        aria-pressed={voted}
        aria-label={`Vote, current votes: ${question.vote_count}`}
        disabled={!user || busy}
        onClick={() => run(() => onVote(question.id))}
      >
        <span aria-hidden="true">▲</span>
        {question.vote_count}
      </button>
      <div className="content">
        <p className="body">{question.body}</p>
        {question.image_path && (
          <img src={storage.getPublicUrl(question.image_path).data.publicUrl} alt="Image attached to the question" loading="lazy" />
        )}
        <div className="meta">
          <span>{question.author_name}</span>
          {(own || isAdmin) && <button type="button" className="link" disabled={busy} onClick={() => run(remove)}>Delete</button>}
          {!own && !isAdmin && user && isStage && (
            <button type="button" className="link" disabled={busy} onClick={() => run(remove)}>
              Try to delete (RLS)
            </button>
          )}
        </div>
        {notice && <p className="notice" role="alert">{notice}</p>}
      </div>
    </li>
  )
}
