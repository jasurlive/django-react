import { useGet } from './useGet'

// GET /api/resumes/  (apps/resumes). PDF: GET /api/resumes/<id>/pdf/?lang=en
export type Experience = { role: string; company: string; start: string; end: string; text: string }
export type Education = { school: string; degree: string; start: string; end: string }

export type ResumeData = {
  name: string
  headline: string
  email: string
  phone: string
  location: string
  website: string
  summary: string
  skills: string[]
  experience: Experience[]
  education: Education[]
}

export type Resume = ResumeData & { id: number; created: string; updated: string }

export function useGetResumes() {
  return useGet<Resume[]>('/resumes/')
}
