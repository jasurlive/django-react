// who is logged in: one shared store (like useTheme) so every component sees login/logout at once.
// the token is a signed string from POST /api/auth/login/; the server decides what it allows.
// api.ts sends it on every request and logs out by itself when the server answers 401.
import { useSyncExternalStore } from 'react'

export type User = {
  id: number
  username: string
  is_superuser: boolean
  role: Role
  // only on GET /auth/me/: SIMPLE_PASSWORDS in back/.env
  password_rules?: { simple_passwords: boolean; password_min_length: number }
}

// admin: everything; manager: records only; member: sees everything, changes nothing (apps/accounts/roles.py)
export type Role = 'admin' | 'manager' | 'member'

type Session = { token: string; user: User } | null

const KEY = 'session'
const listeners = new Set<() => void>()

function load(): Session {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

let session: Session = load()

function emit() {
  listeners.forEach((l) => l())
}

export function setSession(next: Session) {
  session = next
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next))
    else localStorage.removeItem(KEY)
  } catch {
    // storage blocked: logged in for this tab only
  }
  emit()
}

export const clearSession = () => setSession(null)
export const getToken = () => session?.token ?? null

export function updateUser(user: User) {
  if (session && JSON.stringify(session.user) !== JSON.stringify(user)) setSession({ ...session, user })
}

// another tab logged in or out: follow it
window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    session = load()
    emit()
  }
})

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useAuth() {
  const current = useSyncExternalStore(subscribe, () => session)
  const user = current?.user ?? null
  // a session saved before roles existed has no role: fall back to the superuser flag until /auth/me/ refreshes it
  const role: Role = user?.role ?? (user?.is_superuser ? 'admin' : 'member')
  // the buttons follow these; the server checks every write anyway
  return { user, token: current?.token ?? null, role, isAdmin: role === 'admin', canEdit: role !== 'member' }
}
