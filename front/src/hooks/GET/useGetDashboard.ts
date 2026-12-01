import { useGet } from './useGet'

// GET /api/dashboard/  (apps/dashboard: counts read from the other apps)
type Item = { id: number; title: string; status: string }

export type Dashboard = {
  users: number
  posts: Partial<Record<'draft' | 'published', number>> // a status with no rows is missing
  notes: Partial<Record<'todo' | 'doing' | 'done', number>>
  uploads: number
  resumes: number
  latest_posts: Item[]
  open_notes: Item[]
}

export function useGetDashboard() {
  return useGet<Dashboard>('/dashboard/')
}
