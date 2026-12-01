import type { ReactNode } from 'react'
import { FiAlertTriangle, FiInbox } from 'react-icons/fi'
import { useLocale } from '../hooks/LOCAL/useLocale'

// building blocks every data page needs: loading, empty and error states

// grey placeholder bars while data loads; `rows` = how many lines to fake
export function Skeleton({ rows = 3, height = '1rem' }: { rows?: number; height?: string }) {
  const { t } = useLocale()
  return (
    <div className="ui-skeleton" aria-busy="true" aria-label={t('common.loading')}>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="ui-skeleton-bar" style={{ height }} />
      ))}
    </div>
  )
}

export function EmptyState({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="ui-state">
      <FiInbox className="ui-state-icon" aria-hidden />
      <p className="ui-state-title">{title}</p>
      {text && <p className="page-text">{text}</p>}
      {children}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useLocale()
  return (
    <div className="ui-state ui-state-error" role="alert">
      <FiAlertTriangle className="ui-state-icon" aria-hidden />
      <p className="ui-state-title">{t('common.loadError')}</p>
      <p className="page-text">{message}</p>
      {onRetry && (
        <button type="button" className="page-button" onClick={onRetry}>
          {t('common.retry')}
        </button>
      )}
    </div>
  )
}
