import { useState } from 'react'
import { IMAGE_BUCKET, isStage, supabase } from './supabase.js'

export default function Question({ question, user, voted, onVote }) {
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)
  const own = user?.id === question.user_id
  const storage = supabase.storage.from(IMAGE_BUCKET)

  async function run(action) {
    setBusy(true)
    setNotice(await action())
    setBusy(false)
  }

  // Sunucuda sahiplik kontrolü yapan bir kod yok: kararı veritabanındaki RLS kuralı verir.
  async function remove() {
    const { data, error } = await supabase.from('questions').delete().eq('id', question.id).select('id')
    if (error) return error.message
    if (data.length === 0) return 'RLS engelledi: bu soru size ait değil, 0 satır silindi.'
    if (question.image_path) await storage.remove([question.image_path])
    return null
  }

  return (
    <li className="card question">
      <button
        type="button"
        className={`vote ${voted ? 'voted' : ''}`}
        aria-pressed={voted}
        aria-label={`Oy ver, ${question.vote_count} oy`}
        disabled={!user || busy}
        onClick={() => run(() => onVote(question.id))}
      >
        <span aria-hidden="true">▲</span>
        {question.vote_count}
      </button>
      <div className="content">
        <p className="body">{question.body}</p>
        {question.image_path && (
          <img src={storage.getPublicUrl(question.image_path).data.publicUrl} alt="Soruya eklenen görsel" loading="lazy" />
        )}
        <div className="meta">
          <span>{question.author_name}</span>
          {own && <button type="button" className="link" disabled={busy} onClick={() => run(remove)}>Sil</button>}
          {!own && user && isStage && (
            <button type="button" className="link" disabled={busy} onClick={() => run(remove)}>
              Silmeyi dene (RLS)
            </button>
          )}
        </div>
        {notice && <p className="notice" role="alert">{notice}</p>}
      </div>
    </li>
  )
}
