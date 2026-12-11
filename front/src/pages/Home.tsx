import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { FiFileText, FiLayers, FiPlus, FiUsers } from 'react-icons/fi'
import '../css/home.css'
import { useDashboard } from '../hooks/GET/usePages'
import { useLocale } from '../hooks/LOCAL/useLocale'
import { useAuth } from '../lib/auth'
import { formatDate } from '../lib/format'
import { groupByCategory } from '../lib/pageTree'
import type { MessageKey } from '../locales'
import PageIcon from '../shared/PageIcon'
import Modal from '../shared/Modal'
import { EmptyState, ErrorState, Skeleton } from '../shared/States'
import PageForm from './page/PageForm'

function greeting(): MessageKey {
  const h = new Date().getHours()
  return h < 12 ? 'home.morning' : h < 18 ? 'home.afternoon' : 'home.evening'
}

// launchpad from /api/dashboard/: totals, one tile per top-level page (with its whole branch counted
// by the server), recently changed records
export default function Home() {
  const { t } = useLocale()
  const { user, isAdmin } = useAuth()
  const navigate = useNavigate()
  const { data, loading, error, retry } = useDashboard()
  const [creating, setCreating] = useState(false)

  const newPage = (
    <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
      <FiPlus /> {t('page.new')}
    </button>
  )

  return (
    <div className="page-container launchpad">
      <header className="page-head">
        <div className="ui-grow">
          <h1 className="page-title">
            {t(greeting())}, {user?.username}
          </h1>
          {data && <p className="ui-muted">{t('home.summary', { records: data.records, pages: data.pages })}</p>}
        </div>
        {isAdmin && newPage}
      </header>

      {error && <ErrorState message={error} onRetry={retry} />}
      {loading && !data && <Skeleton rows={6} height="3rem" />}

      {data && (
        <>
          <section className="ui-stats">
            <div className="ui-card">
              <span className="ui-muted"><FiLayers /> {t('home.pages')}</span>
              <span className="ui-stat-value">{data.pages}</span>
            </div>
            <div className="ui-card">
              <span className="ui-muted"><FiFileText /> {t('home.records')}</span>
              <span className="ui-stat-value">{data.records}</span>
            </div>
            <Link to="/users" className="ui-card">
              <span className="ui-muted"><FiUsers /> {t('home.users')}</span>
              <span className="ui-stat-value">{data.users}</span>
            </Link>
          </section>

          {data.roots.length === 0 ? (
            <div className="launchpad-empty">
              <EmptyState title={t('common.empty')} text={t('home.start')}>
                {newPage}
              </EmptyState>
            </div>
          ) : (
            groupByCategory(data.roots).map(({ category, pages: roots }) => (
            <section key={category}>
              <h2 className="page-subtitle">{category || t('menu.pages')}</h2>
              <div className="tile-grid">
                {roots.map((root) => (
                  <Link key={root.slug} to={`/p/${root.slug}`} className="tile">
                    <span className="tile-head">
                      <span className="tile-icon"><PageIcon name={root.icon} /></span>
                    </span>
                    <span className="tile-title">{root.title}</span>
                    <span className="tile-text" />
                    <span className="tile-foot">
                      <span className="tile-count">{root.records}</span>
                      {root.pages > 0 && (
                        <span className="ui-badge is-muted" title={t('home.insideHint')}>
                          {t('home.inside', { n: root.pages })}
                        </span>
                      )}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
            ))
          )}

          {data.recent.length > 0 && (
            <section>
              <h2 className="page-subtitle">{t('home.recent')}</h2>
              <div className="ui-card">
                <ol className="ui-feed">
                  {data.recent.map((r) => (
                    <li key={r.id} className="ui-feed-item">
                      <p className="ui-feed-title">
                        <Link className="ui-link" to={`/p/${r.page.slug}`}>{r.title}</Link>
                        <span className="ui-muted"> · {r.page.title}</span>
                      </p>
                      <time className="ui-muted" dateTime={r.updated}>{formatDate(r.updated)}</time>
                    </li>
                  ))}
                </ol>
              </div>
            </section>
          )}
        </>
      )}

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
    </div>
  )
}
