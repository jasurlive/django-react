import { useCallback, useState } from 'react'
import { errorText } from '../../lib/api'

// wraps a create/update/delete call: tracks busy + a readable error
//   const save = useAction()
//   await save.run(() => api.post('/notes/', body))   // returns the result, or undefined on error
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true)
    setError(null)
    try {
      return await fn()
    } catch (err) {
      setError(errorText(err))
      return undefined
    } finally {
      setBusy(false)
    }
  }, [])

  return { run, busy, error, clearError: () => setError(null) }
}
