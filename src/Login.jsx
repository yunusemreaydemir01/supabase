import { useEffect, useState } from 'react'
import { SUPABASE_KEY, SUPABASE_URL, isAdminPage, supabase } from './supabase.js'
import { loggedFetch } from './traffic.js'

const MESSAGES = {
  invalid_credentials: 'Wrong email or password.',
  user_already_exists: 'This email is already registered. Try signing in.',
  email_not_confirmed: 'You have not confirmed your email yet.',
  weak_password: 'The password is too weak. Use at least 6 characters.',
  over_email_send_rate_limit: 'Too many emails sent. Try again in a little while.',
}

export default function Login() {
  const [mode, setMode] = useState(isAdminPage ? 'signin' : 'signup')
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)
  const [github, setGithub] = useState(null) // null: not known yet

  // Ask the server which sign-in methods are on; disable the button if GitHub is off.
  useEffect(() => {
    let active = true
    loggedFetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } })
      .then((res) => res.json())
      .then((settings) => active && setGithub(Boolean(settings.external?.github)))
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = form.get('email')
    const password = form.get('password')
    setBusy(true)
    setNotice(null)
    const { data, error } =
      mode === 'signup'
        ? await supabase.auth.signUp({
            email,
            password,
            options: { data: { display_name: form.get('name').trim() }, emailRedirectTo: location.href.split('#')[0] },
          })
        : await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) setNotice(MESSAGES[error.code] ?? error.message)
    else if (!data.session) setNotice('You are signed up. Confirm using the link sent to your email.')
  }

  async function withGithub() {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: location.href.split('#')[0] },
    })
    if (error) setNotice(error.message)
  }

  return (
    <section className="card login">
      <nav className="tabs" aria-label="Sign-in type">
        <a className="button" href="./" aria-current={isAdminPage ? undefined : 'page'}>Participant</a>
        <a className="button" href="?admin" aria-current={isAdminPage ? 'page' : undefined}>Admin</a>
      </nav>
      <h2>{isAdminPage ? 'Admin sign-in' : 'Join to ask questions and vote'}</h2>
      <button type="button" className="github" onClick={withGithub} disabled={!github}>
        Continue with GitHub
      </button>
      {github === false && <p className="hint">GitHub sign-in is not enabled on this Supabase instance yet.</p>}
      <div className="or">or with email</div>
      <form onSubmit={submit}>
        {mode === 'signup' && (
          <label>
            Display name
            <input name="name" required maxLength={40} autoComplete="nickname" />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          />
        </label>
        <button className="primary" disabled={busy}>
          {mode === 'signup' ? 'Sign up' : 'Sign in'}
        </button>
      </form>
      {notice && <p className="notice" role="alert">{notice}</p>}
      {!isAdminPage && (
        <button type="button" className="link" onClick={() => setMode(mode === 'signup' ? 'signin' : 'signup')}>
          {mode === 'signup' ? 'I already have an account' : 'Create a new account'}
        </button>
      )}
    </section>
  )
}
