// display helpers for values that come back from Django

// ISO datetime -> "Nov 24, 2026, 4:26 PM" in the viewer's locale
// 1536 -> "1.5 KB"
export function formatSize(bytes: number) {
  const units = ['B', 'KB', 'MB', 'GB']
  let n = bytes
  let i = 0
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024
    i++
  }
  return `${i === 0 ? n : n.toFixed(n < 10 ? 1 : 0)} ${units[i]}`
}

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
