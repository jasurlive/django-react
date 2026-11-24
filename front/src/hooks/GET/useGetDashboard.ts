import { useGet } from './useGet'

// GET /api/dashboard/  (apps/dashboard: counts read from the other apps)
export type Dashboard = {
  users: number
  posts: Partial<Record<'draft' | 'published', number>> // a status with no posts is missing
  reports_total: string | number // Sum of a DecimalField: string, or 0 when there are no reports
  unread_feedback: number
  latest_posts: { id: number; title: string }[]
}

export function useGetDashboard() {
  return useGet<Dashboard>('/dashboard/')
}
