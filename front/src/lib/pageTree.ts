// pages form a tree (page.parent = slug of the page it sits inside); GET /api/pages/ sends them in menu order

type Treeable = { slug: string; parent: string | null }

// the slug of the page on screen (/p/<slug>), or null
export function currentSlug(pathname: string): string | null {
  const slug = pathname.match(/^\/p\/([^/]+)/)?.[1]
  return slug ? decodeURIComponent(slug) : null
}

// the slugs of the pages above `slug`, parent first
export function ancestorSlugs<T extends Treeable>(pages: T[], slug: string): string[] {
  const bySlug = new Map(pages.map((p) => [p.slug, p]))
  const out: string[] = []
  let current = bySlug.get(slug)?.parent
  while (current && !out.includes(current) && bySlug.has(current)) {
    out.push(current)
    current = bySlug.get(current)!.parent
  }
  return out
}

// top-level pages grouped by category, categories in the order of their first page (as the server sorts them)
export function groupByCategory<T extends { category: string }>(roots: T[]): { category: string; pages: T[] }[] {
  const groups: { category: string; pages: T[] }[] = []
  for (const page of roots) {
    const group = groups.find((g) => g.category === page.category)
    if (group) group.pages.push(page)
    else groups.push({ category: page.category, pages: [page] })
  }
  return groups
}
