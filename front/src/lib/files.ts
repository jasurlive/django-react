import { apiUrl } from './api'
import type { FileValue } from './types'

// where an attached file is served (back/apps/pages/views.py upload_file)
export const fileUrl = (f: FileValue) => apiUrl(`/uploads/${f.id}/`)

// images the browser can show as a thumbnail (svg is served as a download, never inline)
export const isImage = (f: FileValue) => f.type.startsWith('image/') && f.type !== 'image/svg+xml'
