import { useGet } from './useGet'

// GET /api/posts/?status=draft|published&q=text  and  GET /api/posts/<id>/  (apps/blog)
export type PostStatus = 'draft' | 'published'

export type Post = {
  id: number
  title: string
  body: string
  status: PostStatus
  author_name: string | null
  tags: string[]
  comment_count: number
  created: string
  updated: string
}

export type Comment = { id: number; name: string; body: string; created: string }
export type PostDetail = Post & { comments: Comment[] }

export function useGetPosts({ status, q }: { status?: PostStatus; q?: string } = {}) {
  const params = new URLSearchParams()
  if (status) params.set('status', status)
  if (q) params.set('q', q)
  const query = params.toString()
  return useGet<Post[]>(`/posts/${query ? `?${query}` : ''}`)
}

export function useGetPost(id: string | number) {
  return useGet<PostDetail>(`/posts/${id}/`)
}
