import { useGet } from './useGet'

// GET /api/users/?q=text  (apps/users)
export type User = {
  id: number
  username: string
  firstname: string
  surname: string
  age: number
  is_manager: boolean
  full_name: string // computed by the backend (apps/users/serializers.py)
  initials: string
}

export function useGetUsers(q = '') {
  return useGet<User[]>(q ? `/users/?q=${encodeURIComponent(q)}` : '/users/')
}
