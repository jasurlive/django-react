import { useGet } from './useGet'

// GET /api/users/  (apps/users)
export type User = {
  id: number
  username: string
  firstname: string
  surname: string
  age: number
  is_manager: boolean
}

export function useGetUsers() {
  return useGet<User[]>('/users/')
}
