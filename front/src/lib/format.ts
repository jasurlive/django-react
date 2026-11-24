// display helpers for values that come back from Django

// DecimalField arrives as a string ("1250.00"); show it with thousands separators
export const formatAmount = (value: string | number) =>
  Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// ISO datetime -> "Nov 24, 2026, 4:26 PM" in the viewer's locale
export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
