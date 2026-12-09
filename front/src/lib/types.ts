// shapes of the page builder API (back/apps/pages/views.py). The server decides everything in them.

export type Option = { value: string; label: string }

export type FieldType =
  | 'text' | 'textarea' | 'email' | 'url' | 'phone' | 'integer' | 'decimal'
  | 'date' | 'datetime' | 'boolean' | 'select' | 'multiselect' | 'reference' | 'file'

// one attached file as a record stores it; the bytes are at /api/uploads/<id>/
export type FileValue = { id: number; name: string; size: number; type: string }

export type FieldDef = {
  id: number
  key: string
  label: string
  type: FieldType
  required: boolean
  help_text: string
  placeholder: string
  default: unknown
  options: Option[]
  validators: Record<string, unknown>
  reference_page: string | null
  reference_page_title: string | null
  width: 'full' | 'half'
  show_in_list: boolean
  position: number
  upload: { accept: string[] | null; max_mb: number; max_files: number } | null // file fields only; accept null = any format
}

// GET /pages/: every page in menu order (depth-first)
export type PageNode = {
  id: number
  slug: string
  title: string
  icon: string
  category: string // groups the top-level pages ("" = none)
  parent: string | null
  depth: number
  children_count: number
  record_count: number
}

export type PageDetail = {
  id: number
  slug: string
  title: string
  description: string
  icon: string
  category: string
  parent: string | null
  title_field: string
  title_key: string | null
  breadcrumbs: { slug: string; title: string }[]
  children: { slug: string; title: string; icon: string; children_count: number; record_count: number }[]
  fields: FieldDef[]
  record_count: number
  branch: { pages: number; records: number }
  parent_options: { slug: string; title: string; depth: number }[]
  index: number
  siblings: number
}

export type RecordRow = {
  id: number
  number: number
  title: string
  data: Record<string, unknown>
  display: Record<string, string> // ready to show: option labels, link titles, ✓
  created: string
  updated: string
}

export type RecordList = {
  count: number
  page: number
  pages: number
  columns: { key: string; label: string; type: FieldType }[]
  results: RecordRow[]
}

export type Schema = {
  types: { value: FieldType; label: string; validators: string[]; needs_options: boolean; needs_reference: boolean }[]
  validators: { name: string; label: string; kind: 'int' | 'number' | 'bool' | 'string' | 'regex' | 'date' | 'list' | 'kinds' | 'extensions' }[]
  file_kinds: { value: string; label: string; extensions: string[] }[]
  limits: { text_max: number; textarea_max: number; max_options: number; file_max_mb: number; file_default_mb: number; file_max_count: number }
  icons: string[]
}

export type Dashboard = {
  pages: number
  records: number
  users: number
  roots: { slug: string; title: string; icon: string; category: string; pages: number; records: number }[]
  recent: { id: number; title: string; page: { slug: string; title: string }; updated: string }[]
}
