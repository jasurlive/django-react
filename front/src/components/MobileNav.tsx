import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router'
import { FiEdit, FiGrid, FiSettings, FiUsers } from 'react-icons/fi'
import { usePages } from '../hooks/GET/usePages'
import { useLocale } from '../hooks/LOCAL/useLocale'
import { useFlipMenu } from '../hooks/LOCAL/useFlipMenu'
import { ancestorSlugs, currentSlug } from '../lib/pageTree'
import PageIcon from '../shared/PageIcon'
import { useAuth } from '../lib/auth'

type Item = { href: string; label: string; icon: ReactNode }

// phones: a floating glass bar at the bottom with Home + Settings, and one rotating slot with the
// top-level pages, Page builder and Users (swipe it up or down for the next one)
export default function MobileNav() {
  const { t } = useLocale()
  const { pathname } = useLocation()
  const { data: pages } = usePages()
  const { isAdmin } = useAuth()

  const roots: Item[] = (pages ?? [])
    .filter((p) => p.depth === 0)
    .map((p) => ({ href: `/p/${p.slug}`, label: p.title, icon: <PageIcon name={p.icon} /> }))
  const admin: Item[] = [
    ...(isAdmin ? [{ href: '/builder', label: t('menu.builder'), icon: <FiEdit /> }] : []),
    { href: '/users', label: t('menu.users'), icon: <FiUsers /> },
  ]
  const flipItems = [...roots, ...admin]

  // which flip item the current screen belongs to: a sub-page keeps its top-level page lit
  const slug = currentSlug(pathname)
  const top = slug && pages ? ([slug, ...ancestorSlugs(pages, slug)].find((s) => roots.some((r) => r.href === `/p/${s}`)) ?? null) : null
  const active = top ? `/p/${top}` : (admin.find((a) => pathname.startsWith(a.href))?.href ?? null)
  const flip = useFlipMenu(
    flipItems.map((i) => i.href),
    active,
  )

  const link = (item: Item, className = '', extra?: object) => (
    <NavLink
      key={item.href}
      to={item.href}
      end={item.href === '/'}
      className={({ isActive }) => `mnav-item ${className} ${isActive || item.href === active ? 'active' : ''}`}
      title={item.label}
      aria-label={item.label}
      {...extra}
    >
      <span className="mnav-icon">{item.icon}</span>
    </NavLink>
  )

  return (
    <nav className="mnav" aria-label="Main">
      {link({ href: '/', label: t('menu.home'), icon: <FiGrid /> })}
      {flipItems.filter((i) => flip.isShowing(i.href)).map((i) => link(i, flip.className, flip.bind(i.href)))}
      {link({ href: '/settings', label: t('menu.settings'), icon: <FiSettings /> })}
    </nav>
  )
}
