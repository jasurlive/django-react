import { clearSession, getToken } from './auth'

// tiny fetch wrapper: base URL from .env, JSON in/out, errors thrown as ApiError
// token: from the login page (lib/auth.ts); a 401 answer logs out, App then shows the login page

export class ApiError extends Error {
  status: number
  data: unknown

  constructor(status: number, message: string, data?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

type Options = Omit<RequestInit, 'body'> & { body?: unknown }

// "/api" (same origin: the dev server proxies it, nginx in production) or a full URL to another domain
export const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')

export async function api<T = unknown>(path: string, { body, headers, ...options }: Options = {}): Promise<T> {
  const token = getToken()
  // FormData (file uploads) goes as-is: the browser sets the multipart Content-Type + boundary
  const isForm = body instanceof FormData

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined && !isForm && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: isForm ? body : body !== undefined ? JSON.stringify(body) : undefined,
  })

  // some endpoints return nothing (204) or plain text
  const text = await res.text()
  let data: unknown = text
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    // not JSON, keep as text
  }

  if (!res.ok) {
    // token expired or the password changed: back to the login page (not for the login call itself)
    if (res.status === 401 && token) clearSession()
    // DRF sends {"detail": "..."} for most errors; our own views may send {"message": "..."}
    const body = data as { message?: string; detail?: string } | null
    const message =
      body?.detail ?? body?.message ?? (res.status >= 500 ? 'The server had a problem. Try again in a moment.' : `HTTP ${res.status}`)
    throw new ApiError(res.status, message, data)
  }

  return data as T
}

// DRF validation errors come as {"field": ["msg"]}; turn them into one readable line
export function errorText(err: unknown): string {
  if (err instanceof ApiError && err.data && typeof err.data === 'object') {
    const parts = Object.entries(err.data as Record<string, unknown>).map(([field, msgs]) => {
      const msg = Array.isArray(msgs) ? msgs.join(' ') : String(msgs)
      return field === 'detail' || field === 'non_field_errors' ? msg : `${field}: ${msg}`
    })
    if (parts.length) return parts.join(' · ')
  }
  if (err instanceof TypeError) return "Can't reach the server. Check your connection."
  return err instanceof Error ? err.message : String(err)
}

// a plain link to the API (<img src>, file and CSV downloads): those can't send headers, so the
// login token rides along as ?token= (the server accepts it on GET only)
export function apiUrl(path: string) {
  const token = getToken()
  const url = `${API_URL}${path}`
  return token ? `${url}${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}` : url
}

// shortcuts
api.get = <T>(path: string, options?: Options) => api<T>(path, { ...options, method: 'GET' })
api.post = <T>(path: string, body?: unknown, options?: Options) => api<T>(path, { ...options, method: 'POST', body })
api.put = <T>(path: string, body?: unknown, options?: Options) => api<T>(path, { ...options, method: 'PUT', body })
api.patch = <T>(path: string, body?: unknown, options?: Options) => api<T>(path, { ...options, method: 'PATCH', body })
api.delete = <T>(path: string, options?: Options) => api<T>(path, { ...options, method: 'DELETE' })

// per-input errors: {"new_password": ["..."]} -> {new_password: "..."}; `nested` reads e.g. {"data": {...}}
export function fieldErrors(err: unknown, nested?: string): Record<string, string> {
  if (!(err instanceof ApiError) || !err.data || typeof err.data !== 'object') return {}
  const source = (nested ? (err.data as Record<string, unknown>)[nested] : err.data) as Record<string, unknown> | undefined
  if (!source || typeof source !== 'object') return {}
  return Object.fromEntries(Object.entries(source).map(([key, msgs]) => [key, Array.isArray(msgs) ? msgs.join(' ') : String(msgs)]))
}
