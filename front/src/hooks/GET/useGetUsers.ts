import { useGet } from './useGet'

// GET /api/users/?q=text  (apps/users)
export type User = {
  id: number
  username: string
  firstname: string
  surname: string
  age: number
  is_manager: boolean
}

export function useGetUsers(q = '') {
  return useGet<User[]>(q ? `/users/?q=${encodeURIComponent(q)}` : '/users/')
}
