import { useGet } from './useGet'

// GET /api/notes/board/  (apps/notes). the backend decides the columns, their order and the counts;
// moving a card is POST /api/notes/<id>/move/ {"status"} or {"direction": "left" | "right"}
export type NoteStatus = string // "todo" | "doing" | "done" today; new columns come from Note.Status in Django

export type Note = {
  id: number
  title: string
  body: string
  status: NoteStatus
  created: string
  updated: string
}

export type BoardColumn = { status: NoteStatus; label: string; count: number; notes: Note[] }
export type Board = { columns: BoardColumn[]; total: number }

export function useGetBoard() {
  return useGet<Board>('/notes/board/')
}
