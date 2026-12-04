import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '../../lib/api'

// generic GET for the Django API (base URL from VITE_API_URL, see lib/api.ts)
// returns { data, loading, error, status, retry } (status: HTTP code of a failed request); refetches when `path` changes, `null` = don't fetch yet
// the endpoint hooks next to this file wrap it with the right type and path
export function useGet<T>(path: string | null) {
  const [attempt, setAttempt] = useState(0)
  const key = `${path}#${attempt}`
  // the last finished request; while `key` differs from it, a new one is in flight
  const [result, setResult] = useState<{ key: string; data: T | null; error: string | null; status: number | null }>({
    key: '',
    data: null,
    error: null,
    status: null,
  })

  useEffect(() => {
    if (path === null) return
    const controller = new AbortController()

    api
      .get<T>(path, { signal: controller.signal })
      .then((data) => setResult({ key, data, error: null, status: null }))
      .catch((err: Error) => {
        if (err.name !== 'AbortError') setResult({ key, data: null, error: err.message, status: err instanceof ApiError ? err.status : null })
      })

    return () => controller.abort()
  }, [path, key])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const loading = path !== null && result.key !== key
  // on retry (same path) keep showing the old data until the new one arrives, so lists don't flash
  const sameData = result.key.startsWith(`${path}#`)

  return {
    data: path === null || (loading && !sameData) ? null : result.data,
    loading,
    error: loading ? null : result.error,
    status: loading ? null : result.status,
    retry,
  }
}

