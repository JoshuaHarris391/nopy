import { useNavigate } from 'react-router-dom'
import { BackButton } from './BackButton'
import { pageColumn, type PageWidth } from './pageWidth'
import { useNavigationStore, selectCanGoBack, selectPrevious } from '../../stores/navigationStore'
import { labelForPath } from '../../services/routeLabels'

interface MainHeaderProps {
  /**
   * Lines the title and buttons up with a PageBody of the same width. The back
   * arrow then hangs in the gutter, so it never moves the title. Omit on pages
   * that are not framed yet.
   */
  width?: PageWidth
  title?: string
  /** Replaces the title slot, e.g. a breadcrumb. */
  leading?: React.ReactNode
  /**
   * Always show the arrow and run this instead of history Back. The editor
   * uses it so leaving passes through its unsaved-entry guard.
   */
  back?: { label: string; onBack: () => void }
  /** Never show the arrow, e.g. when a breadcrumb already leads back. */
  hideBack?: boolean
  children?: React.ReactNode
}

/**
 * The page header. Shows a back arrow on pages the reader drilled into from
 * content (navigationStore knows), so no page has to wire one itself.
 */
export function MainHeader({ width, title, leading, back, hideBack = false, children }: MainHeaderProps) {
  const navigate = useNavigate()
  const canGoBack = useNavigationStore(selectCanGoBack)
  const previous = useNavigationStore(selectPrevious)
  const arrow = back ?? (canGoBack && !hideBack && previous
    ? { label: labelForPath(previous.pathname), onBack: () => navigate(-1) }
    : null)

  const name = leading ?? (
    <h2
      className={width && 'truncate'}
      title={width && title}
      style={{
        fontFamily: 'var(--font-display)',
        fontSize: 'var(--text-title)',
        fontWeight: 700,
        color: 'var(--ink)',
        letterSpacing: '-0.01em',
      }}
    >
      {title}
    </h2>
  )

  return (
    <>
      {width ? (
        <div className="page-header page-header--framed">
          <div className="page-header-column" style={pageColumn(width)}>
            {arrow && <BackButton hanging label={arrow.label} onClick={arrow.onBack} />}
            <div className="page-header-title">{name}</div>
            {children && <div className="page-header-actions">{children}</div>}
          </div>
        </div>
      ) : (
        <div className="page-header flex items-center justify-between">
          <div className="flex items-center min-w-0">
            {arrow && <BackButton label={arrow.label} onClick={arrow.onBack} />}
            {name}
          </div>
          {children && <div className="flex items-center gap-2.5">{children}</div>}
        </div>
      )}
      {/* Room for the notices that AppShell shows here, so they push the page down instead of covering it. */}
      <div aria-hidden className="notice-space" />
    </>
  )
}
