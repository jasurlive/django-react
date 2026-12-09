import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import '../css/login.css'
import { ApiError, api, errorText } from '../lib/api'
import { setSession, useAuth, type User } from '../lib/auth'
import { APP_NAME } from '../lib/config'
import { useLocale } from '../hooks/LOCAL/useLocale'

// the account is the superuser from back/.env (SUPERUSER_USERNAME / SUPERUSER_PASSWORD, created by run-app.sh)
export default function Login() {
  const { user } = useAuth()
  const { t } = useLocale()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const from = (location.state as { from?: string } | null)?.from
  if (user) return <Navigate to={from && from !== '/login' ? from : '/'} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await api.post<{ token: string; user: User }>('/auth/login/', { username: username.trim(), password })
      setSession({ token: res.token, user: res.user }) // re-render redirects
    } catch (err) {
      setError(err instanceof ApiError && err.status === 400 ? t('login.wrong') : err instanceof ApiError && err.status === 429 ? t('login.slowDown') : errorText(err))
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <form className="login-card ui-form" onSubmit={submit} noValidate>
        <div className="login-brand">
          <span className="side-logo" aria-hidden>
            {APP_NAME.slice(0, 1).toUpperCase()}
          </span>
          <span>{APP_NAME}</span>
        </div>
        <div>
          <h1 className="page-title">{t('login.title')}</h1>
          <p className="ui-muted">{from && from !== '/' ? t('login.expired') : t('login.subtitle')}</p>
        </div>
        {error && (
          <p className="ui-form-error" role="alert">
            {error}
          </p>
        )}
        <label className="ui-field">
          <span>{t('login.username')}</span>
          <input className="ui-control" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            autoFocus required value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label className="ui-field">
          <span>{t('login.password')}</span>
          <input className="ui-control" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className="btn btn-primary login-submit" disabled={busy || !username || !password}>
          {busy ? t('login.busy') : t('login.submit')}
        </button>
      </form>
    </div>
  )
}
