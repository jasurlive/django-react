import { useGet, type Paginated } from './useGet'

// GET /api/reports/?page=&page_size=&search=&ordering=  (apps/reports, paginated)
export type ReportCategory = 'sales' | 'costs' | 'other'

export type Report = {
  id: number
  title: string
  body: string
  category: ReportCategory
  amount: string // DecimalField comes back as a string, e.g. "1250.00"
  created: string
}

type Params = { page?: number; pageSize?: number; search?: string; ordering?: string }

export function useGetReports({ page = 1, pageSize = 10, search, ordering }: Params = {}) {
  const query = new URLSearchParams({ page: String(page), page_size: String(pageSize) })
  if (search) query.set('search', search)
  if (ordering) query.set('ordering', ordering)
  return useGet<Paginated<Report>>(`/reports/?${query}`)
}
