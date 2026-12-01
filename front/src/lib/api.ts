// tiny fetch wrapper: base URL from .env, JSON in/out, errors thrown as ApiError
// token: saved by your login flow -> localStorage.setItem('token', '...')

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

export async function api<T = unknown>(path: string, { body, headers, ...options }: Options = {}): Promise<T> {
  const baseUrl = import.meta.env.VITE_API_URL
  // without this, requests hit the Vite dev server and get index.html back
  if (!baseUrl) throw new ApiError(0, 'VITE_API_URL is not set (copy .env.example to .env and restart npm run dev)')

  const token = localStorage.getItem('token')
  // FormData (file uploads) goes as-is: the browser sets the multipart Content-Type + boundary
  const isForm = body instanceof FormData

  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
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
    // DRF sends {"detail": "..."} for most errors; our own views may send {"message": "..."}
    const body = data as { message?: string; detail?: string } | null
    const message = body?.detail ?? body?.message ?? `HTTP ${res.status}`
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
  return err instanceof Error ? err.message : String(err)
}

export const apiUrl = (path: string) => `${import.meta.env.VITE_API_URL}${path}`

// shortcuts
api.get = <T>(path: string, options?: Options) => api<T>(path, { ...options, method: 'GET' })
api.post = <T>(path: string, body?: unknown, options?: Options) => api<T>(path, { ...options, method: 'POST', body })
api.put = <T>(path: string, body?: unknown, options?: Options) => api<T>(path, { ...options, method: 'PUT', body })
api.patch = <T>(path: string, body?: unknown, options?: Options) => api<T>(path, { ...options, method: 'PATCH', body })
api.delete = <T>(path: string, options?: Options) => api<T>(path, { ...options, method: 'DELETE' })
