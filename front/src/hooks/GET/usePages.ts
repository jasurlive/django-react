import { useEffect } from 'react'
import type { Dashboard, PageDetail, PageNode, RecordList, Schema } from '../../lib/types'
import { useGet } from './useGet'

// the page tree is shown in the sidebar and on several screens: after a change anywhere,
// pagesChanged() makes every usePages() fetch it again
const EVENT = 'pages-changed'
export const pagesChanged = () => window.dispatchEvent(new Event(EVENT))

function useRefetchOnChange(retry: () => void) {
  useEffect(() => {
    window.addEventListener(EVENT, retry)
    return () => window.removeEventListener(EVENT, retry)
  }, [retry])
}

// GET /api/pages/: every page in menu order with its depth
export function usePages() {
  const result = useGet<PageNode[]>('/pages/')
  useRefetchOnChange(result.retry)
  return result
}

// GET /api/pages/<slug>/: fields, breadcrumbs, sub-pages, move targets
export function usePage(slug: string) {
  const result = useGet<PageDetail>(`/pages/${slug}/`)
  useRefetchOnChange(result.retry)
  return result
}

export function useRecords(slug: string, params: { q: string; sort: string; page: number }) {
  const query = new URLSearchParams({ q: params.q, sort: params.sort, page: String(params.page) })
  return useGet<RecordList>(`/pages/${slug}/records/?${query}`)
}

export const useSchema = () => useGet<Schema>('/schema/')

export function useDashboard() {
  const result = useGet<Dashboard>('/dashboard/')
  useRefetchOnChange(result.retry)
  return result
}
