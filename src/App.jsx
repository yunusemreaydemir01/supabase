import { useEffect, useState } from 'react'
import AskForm from './AskForm.jsx'
import JoinCode from './JoinCode.jsx'
import Login from './Login.jsx'
import Question from './Question.jsx'
import TrafficPanel from './TrafficPanel.jsx'
import { configured, isStage, oauthError, supabase } from './supabase.js'
import { receiveTraffic } from './traffic.js'
import { useQuestions } from './useQuestions.js'

export default function App() {
  if (!configured) {
    return (
      <main className="setup card">
        <h1>Kurulum eksik</h1>
        <p><code>.env.example</code> dosyasını <code>.env</code> adıyla kopyalayıp Supabase adresini ve publishable anahtarı yazın, sonra sunucuyu yeniden başlatın.</p>
      </main>
    )
  }
  return <Room />
}

function Room() {
  const [user, setUser] = useState(undefined) // undefined: oturum henüz okunmadı
  const [panel, setPanel] = useState(isStage)
  const { questions, votes, live, error, addQuestion, toggleVote } = useQuestions(user?.id)

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => (isStage ? receiveTraffic(supabase) : undefined), [])

  return (
    <div className={`layout ${isStage ? 'stage' : ''} ${panel ? 'with-panel' : ''}`}>
      <main>
        <header className="top">
          <h1>Canlı Soru-Cevap</h1>
          <span className={`live ${live ? 'on' : ''}`} role="status">{live ? 'Canlı' : 'Bağlanıyor…'}</span>
          <span className="spacer" />
          <button type="button" aria-pressed={panel} onClick={() => setPanel(!panel)}>Perde arkası</button>
          {user && <button type="button" onClick={() => supabase.auth.signOut({ scope: 'local' })}>Çıkış</button>}
        </header>
        {isStage && <JoinCode />}
        {oauthError && !user && <p className="notice" role="alert">GitHub girişi tamamlanamadı: {oauthError}</p>}
        {user === null && (isStage ? <details><summary>Giriş yap</summary><Login /></details> : <Login />)}
        {user && <AskForm user={user} onAsk={addQuestion} />}
        {error && <p className="notice" role="alert">Sorular alınamadı: {error}</p>}
        <ul className="questions">
          {questions.map((q) => (
            <Question key={q.id} question={q} user={user} voted={votes.has(q.id)} onVote={toggleVote} />
          ))}
        </ul>
        {!error && questions.length === 0 && <p className="hint">Henüz soru yok. İlk soruyu siz sorun.</p>}
      </main>
      {panel && <TrafficPanel />}
    </div>
  )
}
