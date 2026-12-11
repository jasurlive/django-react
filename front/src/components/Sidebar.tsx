import { useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { FiChevronDown, FiChevronsLeft, FiChevronsRight, FiEdit, FiGrid, FiPlus, FiSettings, FiUsers } from 'react-icons/fi'
import { APP_NAME } from '../lib/config'
import { usePages } from '../hooks/GET/usePages'
import { useTheme } from '../hooks/LOCAL/useTheme'
import { useShortcuts } from '../hooks/LOCAL/useShortcuts'
import { useLocale } from '../hooks/LOCAL/useLocale'
import PageIcon from '../shared/PageIcon'
import Modal from '../shared/Modal'
import PageForm from '../pages/page/PageForm'
import { ancestorSlugs, currentSlug, groupByCategory } from '../lib/pageTree'
import { useAuth } from '../lib/auth'

// desktop: fixed left sidebar (collapsible with ` or Space); phones get MobileNav instead
export default function Sidebar() {
  const { t } = useLocale()
  const { toggleTheme } = useTheme()
  const { data: pages } = usePages()
  const { isAdmin } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar-collapsed') === 'true')

  const toggle = () =>
    setCollapsed((v) => {
      localStorage.setItem('sidebar-collapsed', String(!v))
      return !v
    })
  useShortcuts({ '`': toggle, ' ': toggle, 'ctrl+j': toggleTheme })

  // categories folded by hand, remembered per browser
  const [folded, setFolded] = useState(() => {
    try {
      return new Set<string>(JSON.parse(localStorage.getItem('sidebar-folded') ?? '[]'))
    } catch {
      return new Set<string>()
    }
  })
  const fold = (key: string) =>
    setFolded((old) => {
      const next = new Set(old)
      if (!next.delete(key)) next.add(key)
      localStorage.setItem('sidebar-folded', JSON.stringify([...next]))
      return next
    })

  // a category: its heading folds and unfolds it. Folded, it shows how many items hide inside and a dot
  // when the open screen is one of them. The icon-only sidebar ignores folding (no headings there).
  const group = (key: string, title: string, count: number, hasActive: boolean, items: ReactNode) => {
    const isFolded = folded.has(key)
    return (
      <div key={key} className={`side-group ${isFolded ? 'is-folded' : ''}`}>
        <button type="button" className="side-heading" aria-expanded={!isFolded} onClick={() => fold(key)}
          title={isFolded ? `Show ${title}` : `Hide ${title}`}>
          <span className="side-heading-text">{title}</span>
          {isFolded && <span className={`side-heading-count ${hasActive ? 'has-active' : ''}`}>{count}</span>}
          <FiChevronDown className="side-heading-caret" aria-hidden />
        </button>
        <div className="side-group-body">
          <div>{items}</div>
        </div>
      </div>
    )
  }

  // only top-level pages. Sub-pages (at any depth) open from their page's screen, which lists them and
  // shows breadcrumbs; the top page stays lit while inside it.
  const roots = (pages ?? []).filter((p) => p.depth === 0)
  const grouped = groupByCategory(roots)
  const categories = grouped.length ? grouped : [{ category: '', pages: [] }] // no pages yet: still offer "+ New page"
  const newPage = (
    <button key="new" type="button" className="side-link side-new" onClick={() => setCreating(true)} title={t('menu.newPage')}>
      <span className="side-icon"><FiPlus /></span>
      <span className="side-label">{t('menu.newPage')}</span>
    </button>
  )
  const current = currentSlug(location.pathname)
  const above = new Set(current && pages ? ancestorSlugs(pages, current) : [])

  const link = (to: string, label: string, icon: ReactNode, extra?: ReactNode, inside = false) => (
    <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `side-link ${isActive || inside ? 'active' : ''}`} title={label}>
      <span className="side-icon">{icon}</span>
      <span className="side-label">{label}</span>
      {extra}
    </NavLink>
  )

  return (
    <nav className={`side ${collapsed ? 'is-collapsed' : ''}`} aria-label="Main">
      {/* the whole header is the collapse/expand button; collapsed, the logo turns into the chevron on hover */}
      <button type="button" className="side-brand" onClick={toggle} aria-label={t('menu.toggle')} title={`${t('menu.toggle')} (\` / Space)`}>
        <span className="side-logo" aria-hidden>
          <span className="side-logo-letter">{APP_NAME.slice(0, 1).toUpperCase()}</span>
          <FiChevronsRight className="side-logo-expand" />
        </span>
        <span className="side-label side-brand-name">{APP_NAME}</span>
        <span className="side-collapse side-label" aria-hidden>
          <FiChevronsLeft />
        </span>
      </button>

      <div className="side-scroll">
        {link('/', t('menu.home'), <FiGrid />)}

        {/* one group per category (set on the page, edited in the Page builder); "+ New page" closes the last one */}
        {categories.map(({ category, pages: list }, i) =>
          group(
            `c:${category}`,
            category || t('menu.pages'),
            list.length,
            list.some((p) => p.slug === current || above.has(p.slug)),
            <>
              {list.map((page) =>
                link(
                  `/p/${page.slug}`,
                  page.title,
                  <PageIcon name={page.icon} />,
                  page.children_count > 0 && (
                    <span className="side-count side-label" title={`${page.children_count} page${page.children_count === 1 ? '' : 's'} inside`}>
                      {page.children_count}
                    </span>
                  ),
                  above.has(page.slug),
                ),
              )}
              {isAdmin && i === categories.length - 1 && newPage}
            </>,
          ),
        )}

        {group(
          'admin',
          t('menu.admin'),
          2,
          /^\/(builder|users)/.test(location.pathname),
          <>
            {isAdmin && link('/builder', t('menu.builder'), <FiEdit />)}
            {link('/users', t('menu.users'), <FiUsers />)}
          </>,
        )}
      </div>

      <div className="side-foot">
        {link('/settings', t('menu.settings'), <FiSettings />)}
      </div>

      <Modal open={creating} onClose={() => setCreating(false)} title={t('page.new')}>
        {creating && (
          <PageForm
            onCancel={() => setCreating(false)}
            onSaved={(slug) => {
              setCreating(false)
              navigate(`/p/${slug}`)
            }}
          />
        )}
      </Modal>
    </nav>
  )
}
