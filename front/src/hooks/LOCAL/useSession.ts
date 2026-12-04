import { useSyncExternalStore } from 'react'
import { clearSession, getSession, subscribeSession } from '../../lib/session'

// { session, logout }: session is null when logged out (App then shows the login page)
export function useSession() {
  const session = useSyncExternalStore(subscribeSession, getSession)
  return { session, logout: clearSession }
}
