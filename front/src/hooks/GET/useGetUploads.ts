import { useGet } from './useGet'

// GET /api/uploads/  (apps/gallery). `file` is an absolute URL
export type Upload = {
  id: number
  file: string
  title: string
  content_type: string
  size: number
  is_image: boolean
  created: string
}

export function useGetUploads() {
  return useGet<Upload[]>('/uploads/')
}
