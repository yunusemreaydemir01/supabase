import { useEffect, useState } from 'react'
import { SUPABASE_KEY, SUPABASE_URL, supabase } from './supabase.js'
import { loggedFetch } from './traffic.js'

const MESSAGES = {
  invalid_credentials: 'E-posta ya da parola hatalı.',
  user_already_exists: 'Bu e-posta zaten kayıtlı. Giriş yapmayı deneyin.',
  email_not_confirmed: 'E-postanızı henüz onaylamadınız.',
  weak_password: 'Parola çok zayıf. En az 6 karakter kullanın.',
  over_email_send_rate_limit: 'Çok fazla e-posta gönderildi. Biraz sonra yeniden deneyin.',
}

export default function Login() {
  const [mode, setMode] = useState('signup')
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)
  const [github, setGithub] = useState(null) // null: henüz bilinmiyor

  // Sunucuda hangi giriş yöntemlerinin açık olduğunu sor; GitHub kapalıysa düğmeyi pasif göster.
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
    else if (!data.session) setNotice('Kaydınız alındı. E-postanıza gelen bağlantıyla onaylayın.')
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
      <h2>Soru sormak ve oy vermek için katılın</h2>
      <button type="button" className="github" onClick={withGithub} disabled={!github}>
        GitHub ile devam et
      </button>
      {github === false && <p className="hint">GitHub girişi bu Supabase ortamında henüz açık değil.</p>}
      <div className="or">ya da e-postayla</div>
      <form onSubmit={submit}>
        {mode === 'signup' && (
          <label>
            Görünen ad
            <input name="name" required maxLength={40} autoComplete="nickname" />
          </label>
        )}
        <label>
          E-posta
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Parola
          <input
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          />
        </label>
        <button className="primary" disabled={busy}>
          {mode === 'signup' ? 'Kaydol' : 'Giriş yap'}
        </button>
      </form>
      {notice && <p className="notice" role="alert">{notice}</p>}
      <button type="button" className="link" onClick={() => setMode(mode === 'signup' ? 'signin' : 'signup')}>
        {mode === 'signup' ? 'Zaten hesabım var' : 'Yeni hesap oluştur'}
      </button>
    </section>
  )
}
