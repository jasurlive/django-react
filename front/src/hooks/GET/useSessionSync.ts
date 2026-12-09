// keeps the signed-in user (name, role, active) in step with the server: the copy saved at login goes stale
// when someone edits the user on the Users page, in /admin/ or with manage.py. Re-read on start, when the tab
// comes back into focus, and once a minute. A deactivated user or a changed password gets a 401 -> signed out.
import { useEffect } from 'react'
import { api } from '../../lib/api'
import { getToken, updateUser } from '../../lib/auth'
import type { User } from '../../lib/auth'

const EVERY_MS = 60_000

export function useSessionSync() {
  useEffect(() => {
    let busy = false
    const refresh = async () => {
      if (busy || !getToken() || document.visibilityState === 'hidden') return
      busy = true
      try {
        updateUser(await api.get<User>('/auth/me/'))
      } catch {
        // offline or server down: keep the saved copy; a 401 already signed the user out in api()
      } finally {
        busy = false
      }
    }
    refresh()
    const timer = setInterval(refresh, EVERY_MS)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
}
