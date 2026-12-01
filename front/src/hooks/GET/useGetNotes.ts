import { useGet } from './useGet'

// GET /api/notes/  (apps/notes)
export const NOTE_STATUSES = ['todo', 'doing', 'done'] as const
export type NoteStatus = (typeof NOTE_STATUSES)[number]

export type Note = {
  id: number
  title: string
  body: string
  status: NoteStatus
  created: string
  updated: string
}

export function useGetNotes() {
  return useGet<Note[]>('/notes/')
}
