import { useGet } from './useGet'

// GET /api/posts/?status=draft|published  (apps/blog)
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

export function useGetPosts(status?: PostStatus) {
  return useGet<Post[]>(status ? `/posts/?status=${status}` : '/posts/')
}
