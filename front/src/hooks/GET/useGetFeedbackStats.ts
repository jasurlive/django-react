import { useGet } from './useGet'

// GET /api/feedback/stats/  (apps/feedback)
export type FeedbackStats = { count: number; average: number }

export function useGetFeedbackStats() {
  return useGet<FeedbackStats>('/feedback/stats/')
}
