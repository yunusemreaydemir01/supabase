import { useEffect, useState } from 'react'
import AdminBar from './AdminBar.jsx'
import AskForm from './AskForm.jsx'
import JoinCode from './JoinCode.jsx'
import Login from './Login.jsx'
import Question from './Question.jsx'
import TrafficPanel from './TrafficPanel.jsx'
import { configured, isAdminPage, isStage, oauthError, supabase } from './supabase.js'
import { receiveTraffic } from './traffic.js'
import { useAdmin } from './useAdmin.js'
import { useQuestions } from './useQuestions.js'

export default function App() {
  if (!configured) {
    return (
      <main className="setup card">
        <h1>Setup incomplete</h1>
        <p>Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_KEY</code>, then build again. For local development, copy <code>.env.example</code> to <code>.env</code> and fill them in.</p>
      </main>
    )
  }
  return <Room />
}

function Room() {
  const [user, setUser] = useState(undefined) // undefined: session not read yet
  const [panel, setPanel] = useState(isStage)
  const { questions, votes, live, error, addQuestion, toggleVote } = useQuestions(user?.id)
  const { isAdmin, error: adminError } = useAdmin(user?.id)

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => (isStage ? receiveTraffic(supabase) : undefined), [])

  return (
    <div className={`layout ${isStage ? 'stage' : ''} ${panel ? 'with-panel' : ''}`}>
      <main>
        <header className="top">
          <h1>Live Q&A</h1>
          <span className={`live ${live ? 'on' : ''}`} role="status">{live ? 'Live' : 'Connecting…'}</span>
          <span className="spacer" />
          <button type="button" aria-pressed={panel} onClick={() => setPanel(!panel)}>Behind the scenes</button>
          {isStage && isAdmin && <a className="button" href="?admin">Admin</a>}
          {user && <button type="button" onClick={() => supabase.auth.signOut({ scope: 'local' })}>Sign out</button>}
        </header>
        {!isAdminPage && <JoinCode />}
        {oauthError && !user && <p className="notice" role="alert">GitHub sign-in failed: {oauthError}</p>}
        {user === null && (isStage ? <details><summary>Sign in</summary><Login /></details> : <Login title={isAdminPage ? 'Sign in as admin' : undefined} />)}
        {user && isAdminPage && <AdminBar isAdmin={isAdmin} error={adminError} count={questions.length} />}
        {user && !isAdminPage && <AskForm user={user} onAsk={addQuestion} />}
        {error && <p className="notice" role="alert">Could not load questions: {error}</p>}
        <ul className="questions">
          {questions.map((q) => (
            <Question key={q.id} question={q} user={user} isAdmin={isAdmin} voted={votes.has(q.id)} onVote={toggleVote} />
          ))}
        </ul>
        {!error && questions.length === 0 && <p className="hint">No questions yet. Ask the first one.</p>}
      </main>
      {panel && <TrafficPanel />}
    </div>
  )
}
