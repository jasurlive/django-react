import { useState, type CSSProperties, type DragEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  FiArrowDown, FiArrowLeft, FiArrowRight, FiArrowUp, FiCheck, FiEdit2, FiExternalLink, FiMove, FiPlus, FiSettings, FiTrash2, FiX,
} from 'react-icons/fi'
import '../css/pages.css'
import '../css/builder.css'
import { pagesChanged, usePage, usePages } from '../hooks/GET/usePages'
import { useAction } from '../hooks/POST/useAction'
import { useLocale } from '../hooks/LOCAL/useLocale'
import { api } from '../lib/api'
import type { PageNode } from '../lib/types'
import { groupByCategory } from '../lib/pageTree'
import Modal from '../shared/Modal'
import PageIcon from '../shared/PageIcon'
import { EmptyState, ErrorState, Skeleton } from '../shared/States'
import PageForm from './page/PageForm'
import { confirmDialog } from '../lib/confirm'

type Drop = { slug: string; where: 'before' | 'inside' } | { slug: null; where: 'category'; category: string }

// the whole page tree on one screen, top-level pages grouped by category. Drag a page onto another (top half =
// before it, bottom half = inside it) or onto a category heading (last in that category), or use the arrows
// (up / down among its siblings, left = out of its parent, right = into the page above). A page always moves
// with everything inside it. The server (POST /pages/<slug>/move/) refuses loops.
// Categories: rename (all their pages follow), move up / down, add a page straight into one.
export default function Builder() {
  const { t } = useLocale()
  const navigate = useNavigate()
  const { data: pages, loading, error, retry } = usePages()
  const action = useAction()
  const [creating, setCreating] = useState<false | { parent?: string; category?: string }>(false)
  const [renaming, setRenaming] = useState<{ old: string; name: string } | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)

  const list = pages ?? []
  const bySlug = new Map(list.map((p) => [p.slug, p]))
  // pages next to `p`: same parent; at the top level, the same category too
  const siblingsOf = (p: PageNode) => list.filter((s) => s.parent === p.parent && (p.parent !== null || s.category === p.category))

  // the dragged page and everything inside it: it can't be dropped there
  const branch = new Set<string>()
  if (dragging) {
    branch.add(dragging)
    for (const p of list) if (p.parent && branch.has(p.parent)) branch.add(p.slug) // list is depth-first
  }

  const roots = list.filter((p) => p.depth === 0)
  const categories = groupByCategory(roots)
  // a top-level page and every page under it (the list is depth-first: they follow it)
  const branchRows = (root: PageNode) => {
    const at = list.indexOf(root)
    const end = list.findIndex((p, i) => i > at && p.depth === 0)
    return list.slice(at, end === -1 ? undefined : end)
  }
  const rootOf = (p: PageNode): PageNode => (p.parent && bySlug.has(p.parent) ? rootOf(bySlug.get(p.parent)!) : p)

  // move a page; `category` too when it lands at the top level of another category
  async function move(slug: string, parent: string | null, index?: number, category?: string) {
    const ok = await action.run(async () => {
      if (category !== undefined && bySlug.get(slug)?.category !== category) await api.patch(`/pages/${slug}/`, { category })
      await api.post(`/pages/${slug}/move/`, { parent, ...(index !== undefined && { index }) })
      return true
    })
    if (ok) pagesChanged()
  }

  async function categoryAction(path: string, body: object) {
    if (await action.run(() => api.post(`/pages/categories/${path}/`, body).then(() => true))) pagesChanged()
  }
  const stepCategory = (i: number, by: number) => {
    const order = categories.map((c) => c.category)
    ;[order[i], order[i + by]] = [order[i + by], order[i]]
    categoryAction('reorder', { order })
  }
  async function rename() {
    if (!renaming) return
    const name = renaming.name.trim()
    setRenaming(null)
    if (name !== renaming.old) await categoryAction('rename', { old: renaming.old, new: name })
  }

  const step = (p: PageNode, by: number) => {
    const sibs = siblingsOf(p)
    const next = sibs[sibs.findIndex((s) => s.slug === p.slug) + by]
    if (!next) return
    // the server counts the index among all pages with that parent (every category, at the top level)
    move(p.slug, p.parent, list.filter((s) => s.parent === p.parent).indexOf(next))
  }
  const indent = (p: PageNode) => {
    const sibs = siblingsOf(p)
    const above = sibs[sibs.findIndex((s) => s.slug === p.slug) - 1]
    if (above) move(p.slug, above.slug) // last inside the page above
  }
  const outdent = (p: PageNode) => {
    const parent = p.parent ? bySlug.get(p.parent) : undefined
    if (!parent) return
    const i = list.filter((s) => s.parent === parent.parent).indexOf(parent)
    // right after its old parent; at the top level it joins its old top page's category
    move(p.slug, parent.parent, i + 1, parent.parent ? undefined : rootOf(parent).category)
  }

  function onOver(e: DragEvent, target: PageNode) {
    if (!dragging || branch.has(target.slug)) return
    e.preventDefault()
    const box = e.currentTarget.getBoundingClientRect()
    const where = e.clientY - box.top < box.height / 2 ? 'before' : 'inside'
    if (drop?.slug !== target.slug || drop.where !== where) setDrop({ slug: target.slug, where })
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    const slug = dragging
    const target = drop
    setDragging(null)
    setDrop(null)
    if (!slug || !target) return
    const others = roots.filter((r) => r.slug !== slug)
    if (target.where === 'category') {
      // last in that category: right after its last top-level page
      const last = others.map((r) => r.category).lastIndexOf(target.category)
      return move(slug, null, last === -1 ? others.length : last + 1, target.category)
    }
    const page = bySlug.get(target.slug)!
    if (target.where === 'inside') return move(slug, page.slug)
    // before the target, among the target's siblings (counted without the dragged page)
    const sibs = list.filter((s) => s.parent === page.parent && s.slug !== slug)
    move(slug, page.parent, sibs.findIndex((s) => s.slug === page.slug), page.parent ? undefined : page.category)
  }

  return (
    <div className="page-container builder">
      <header className="page-head">
        <div className="ui-grow">
          <h1 className="page-title">{t('builder.title')}</h1>
          <p className="ui-muted">{t('builder.hint')}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCreating({})}>
          <FiPlus /> {t('page.new')}
        </button>
      </header>

      {action.error && <p className="ui-form-error" role="alert">{action.error}</p>}
      {error && <ErrorState message={error} onRetry={retry} />}
      {loading && !pages && <Skeleton rows={5} height="3rem" />}

      {pages && pages.length === 0 && (
        <EmptyState title={t('common.empty')} text={t('home.start')}>
          <button type="button" className="btn btn-primary" onClick={() => setCreating({})}>
            <FiPlus /> {t('page.new')}
          </button>
        </EmptyState>
      )}

      {list.length > 0 && (
        <div className={`builder-tree ${action.busy ? 'is-busy' : ''}`}>
          {categories.map(({ category, pages: tops }, ci) => {
            const isDrop = drop?.where === 'category' && drop.category === category
            return (
              <section key={category} className="builder-category">
                <header
                  className={`builder-category-head ${isDrop ? 'is-drop-inside' : ''}`}
                  onDragOver={(e) => {
                    if (!dragging) return
                    e.preventDefault()
                    if (!isDrop) setDrop({ slug: null, where: 'category', category })
                  }}
                  onDrop={onDrop}
                >
                  {renaming && renaming.old === category ? (
                    <form className="builder-rename" onSubmit={(e) => { e.preventDefault(); rename() }}>
                      <input className="ui-control" value={renaming.name} maxLength={40} autoFocus placeholder={t('page.categoryNone')}
                        aria-label={t('builder.categoryName')} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })}
                        onKeyDown={(e) => e.key === 'Escape' && (e.preventDefault(), setRenaming(null))} />
                      <button type="submit" className="ui-icon-btn" title={t('common.save')} aria-label={t('common.save')}><FiCheck /></button>
                      <button type="button" className="ui-icon-btn" title={t('common.cancel')} aria-label={t('common.cancel')} onClick={() => setRenaming(null)}><FiX /></button>
                    </form>
                  ) : (
                    <h2 className="builder-category-name ui-grow">
                      {category || <span className="ui-muted">{t('page.categoryNone')}</span>}
                      <small className="ui-muted"> · {tops.length}</small>
                    </h2>
                  )}
                  <span className="field-actions">
                    <button type="button" className="ui-icon-btn" title={t('builder.renameCategory')} aria-label={t('builder.renameCategory')}
                      disabled={action.busy} onClick={() => setRenaming({ old: category, name: category })}>
                      <FiEdit2 />
                    </button>
                    <button type="button" className="ui-icon-btn" title={t('builder.categoryUp')} aria-label={t('builder.categoryUp')}
                      disabled={ci === 0 || action.busy} onClick={() => stepCategory(ci, -1)}>
                      <FiArrowUp />
                    </button>
                    <button type="button" className="ui-icon-btn" title={t('builder.categoryDown')} aria-label={t('builder.categoryDown')}
                      disabled={ci === categories.length - 1 || action.busy} onClick={() => stepCategory(ci, 1)}>
                      <FiArrowDown />
                    </button>
                    <button type="button" className="ui-icon-btn" title={t('builder.newInCategory')} aria-label={t('builder.newInCategory')}
                      onClick={() => setCreating({ category })}>
                      <FiPlus />
                    </button>
                  </span>
                </header>
                <ul className="field-list" onDragLeave={(e) => e.currentTarget === e.target && setDrop(null)}>
                  {tops.flatMap(branchRows).map((p) => {
                const sibs = siblingsOf(p)
                const i = sibs.findIndex((s) => s.slug === p.slug)
                const hint = drop?.slug === p.slug ? `is-drop-${drop.where}` : ''
                return (
                  <li
                    key={p.slug}
                    className={`field-row builder-row ${dragging === p.slug ? 'is-dragging' : ''} ${branch.has(p.slug) && dragging !== p.slug ? 'is-carried' : ''} ${hint}`}
                    style={{ '--depth': Math.min(p.depth, 8) } as CSSProperties}
                    draggable={!action.busy}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData('text/plain', p.slug) // Firefox needs data to start a drag
                      setDragging(p.slug)
                    }}
                    onDragEnd={() => {
                      setDragging(null)
                      setDrop(null)
                    }}
                    onDragOver={(e) => onOver(e, p)}
                    onDrop={onDrop}
                  >
                    <FiMove className="drag-handle" aria-hidden />
                    <span className="builder-icon"><PageIcon name={p.icon} /></span>
                    <span className="ui-grow">
                      <button type="button" className="builder-name" onClick={() => setEditing(p.slug)} title={t('page.edit')}>
                        {p.title}
                      </button>
                      <small className="ui-muted">
                        {' '}/{p.slug} · {t('builder.records', { n: p.record_count })}
                        {p.children_count > 0 && ` · ${t('home.inside', { n: p.children_count })}`}
                      </small>
                    </span>
                    <span className="field-actions">
                      <button type="button" className="ui-icon-btn" title={t('page.moveUp')} aria-label={t('page.moveUp')} disabled={i === 0 || action.busy} onClick={() => step(p, -1)}>
                        <FiArrowUp />
                      </button>
                      <button type="button" className="ui-icon-btn" title={t('page.moveDown')} aria-label={t('page.moveDown')} disabled={i === sibs.length - 1 || action.busy} onClick={() => step(p, 1)}>
                        <FiArrowDown />
                      </button>
                      <button type="button" className="ui-icon-btn" title={t('builder.outdent')} aria-label={t('builder.outdent')} disabled={!p.parent || action.busy} onClick={() => outdent(p)}>
                        <FiArrowLeft />
                      </button>
                      <button type="button" className="ui-icon-btn" title={t('builder.indent')} aria-label={t('builder.indent')} disabled={i === 0 || action.busy} onClick={() => indent(p)}>
                        <FiArrowRight />
                      </button>
                      <button type="button" className="ui-icon-btn" title={t('page.newSub')} aria-label={t('page.newSub')} onClick={() => setCreating({ parent: p.slug })}>
                        <FiPlus />
                      </button>
                      <button type="button" className="ui-icon-btn" title={t('page.edit')} aria-label={t('page.edit')} onClick={() => setEditing(p.slug)}>
                        <FiSettings />
                      </button>
                      <Link className="ui-icon-btn" to={`/p/${p.slug}`} title={t('builder.open')} aria-label={t('builder.open')}>
                        <FiExternalLink />
                      </Link>
                    </span>
                  </li>
                )
              })}
                </ul>
              </section>
            )
          })}
        </div>
      )}

      <Modal open={!!creating} onClose={() => setCreating(false)} title={creating && creating.parent ? t('page.newSubTitle', { title: bySlug.get(creating.parent)?.title ?? '' }) : t('page.new')}>
        {creating && (
          <PageForm
            parent={creating.parent}
            category={creating.category}
            onCancel={() => setCreating(false)}
            onSaved={() => setCreating(false)}
          />
        )}
      </Modal>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={t('page.edit')}>
        {editing && <EditPage slug={editing} onDone={() => setEditing(null)} onOpen={() => navigate(`/p/${editing}`)} />}
      </Modal>
    </div>
  )
}

// page settings loaded by slug (the form needs fields and the places the page may move to) + delete
function EditPage({ slug, onDone, onOpen }: { slug: string; onDone: () => void; onOpen: () => void }) {
  const { t } = useLocale()
  const { data: page, error, retry } = usePage(slug)
  const action = useAction()

  async function remove() {
    if (!page) return
    const text = t('page.deleteConfirm', { title: page.title, pages: page.branch.pages, records: page.branch.records })
    if (!(await confirmDialog({ title: t('page.delete'), text, confirmLabel: t('page.delete') }))) return
    if (await action.run(() => api.delete(`/pages/${page.slug}/`).then(() => true))) {
      pagesChanged()
      onDone()
    }
  }

  if (error) return <ErrorState message={error} onRetry={retry} />
  if (!page) return <Skeleton rows={4} height="2.5rem" />
  return (
    <>
      <PageForm key={page.slug} page={page} onCancel={onDone} onSaved={onDone} />
      <div className="builder-edit-foot">
        {action.error && <p className="ui-form-error">{action.error}</p>}
        <button type="button" className="btn btn-sm" onClick={onOpen}>
          <FiExternalLink /> {t('builder.open')}
        </button>
        <button type="button" className="btn btn-sm btn-danger" onClick={remove} disabled={action.busy}>
          <FiTrash2 /> {t('page.delete')}
        </button>
      </div>
    </>
  )
}
