import { useGet } from './useGet'

// GET /api/dashboard/  (apps/dashboard: counts read from the other apps, every status present, 0 when empty)
type Item = { id: number; title: string; status: string }

export type Dashboard = {
  users: number
  posts: Record<'draft' | 'published', number>
  notes: Record<string, number> // keyed by Note.Status in Django
  open_notes_count: number
  uploads: number
  resumes: number
  latest_posts: Item[]
  open_notes: Item[]
}

export function useGetDashboard() {
  return useGet<Dashboard>('/dashboard/')
}
