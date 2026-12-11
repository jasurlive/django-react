import type { Role } from '../../lib/auth'
import { useGet } from './useGet'

// GET /api/users/?q=text  (apps/users): Django's own users, the accounts people log in with
export type User = {
  id: number
  username: string
  first_name: string
  last_name: string
  email: string
  role: Role // admin: everything; manager: records only; member: read-only
  is_active: boolean
  last_login: string | null
  date_joined: string
  full_name: string // computed by the backend (apps/users/serializers.py)
  initials: string
}

export function useGetUsers(q = '') {
  return useGet<User[]>(q ? `/users/?q=${encodeURIComponent(q)}` : '/users/')
}
