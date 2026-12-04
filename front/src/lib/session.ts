// who is logged in: the token from POST /auth/login/ plus the username, kept in localStorage.
// One shared store (like useLocale): logging in or out re-renders every component that reads it.
// api.ts sends the token on every request and logs out by itself when the server answers 401.

export type SessionUser = { id: number; username: string; is_superuser: boolean }
type Session = { token: string; user: SessionUser | null } | null

const read = (): Session => {
  try {
    const token = localStorage.getItem('token')
    if (!token) return null
    const user = JSON.parse(localStorage.getItem('user') ?? 'null') as SessionUser | null
    return { token, user }
  } catch {
    return null
  }
}

let current: Session = read()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export const getSession = () => current
export const getToken = () => current?.token ?? null

export function setSession(token: string, user: SessionUser) {
  current = { token, user }
  try {
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(user))
  } catch {
    // storage blocked: logged in for this tab only
  }
  emit()
}

export function clearSession() {
  if (!current) return
  current = null
  try {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
  } catch {}
  emit()
}

export const subscribeSession = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// logged in or out in another tab: follow it here
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== 'token') return
    current = read()
    emit()
  })
}
