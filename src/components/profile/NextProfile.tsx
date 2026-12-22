import { Link } from 'react-router-dom'
import type { ProfileScope } from '../../types/profile'
import { ProfileScopeControl } from './ProfileScopeControl'
import { ProfileBuildControl } from './ProfileBuildControl'

interface NextProfileProps {
  scope: ProfileScope
  onScope: (scope: ProfileScope) => void
  mode: 'incremental' | 'full'
  onMode: (mode: 'incremental' | 'full') => void
  /** There is a profile to revise. */
  canRevise: boolean
  /** Entries to include that have insights, and those an update would read. */
  readyCount: number
  needingCount: number
  disabled: boolean
}

/** What the next profile will be written from, and how. */
export function NextProfile({ scope, onScope, mode, onMode, canRevise, readyCount, needingCount, disabled }: NextProfileProps) {
  return (
    <section
      aria-label="Next profile"
      style={{
        marginBottom: 12, padding: '10px 12px', background: 'var(--warm-cream)', border: '1px solid var(--stone)', borderRadius: 'var(--radius-surface)',
        fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)',
      }}
    >
      <div className="flex justify-between" style={{ gap: 12, marginBottom: 8 }}>
        <h3 style={{ fontSize: 'var(--text-label)', fontWeight: 600, color: 'var(--ink)' }}>Next profile</h3>
        <span data-testid="scope-count">
          {readyCount === 0 ? 'No entries ready' : `${readyCount} ${readyCount === 1 ? 'entry' : 'entries'} ready`}
        </span>
      </div>
      <div className="flex flex-wrap items-center" style={{ gap: '8px 20px' }}>
        <ProfileScopeControl scope={scope} onChange={onScope} disabled={disabled} />
        {canRevise && <ProfileBuildControl mode={mode} onChange={onMode} disabled={disabled} />}
      </div>
      <NeedsUpdating chosen count={needingCount} style={{ marginTop: 8 }} />
    </section>
  )
}

/** A profile is written from the insights there are, so say when some are missing or old. Updating is the writer's choice. */
export function NeedsUpdating({ count, chosen = false, style }: { count: number; chosen?: boolean; style?: React.CSSProperties }) {
  if (count === 0) return null
  return (
    <p data-testid="needs-updating" style={style}>
      {count} {chosen ? 'of the entries to include' : count === 1 ? 'entry' : 'entries'} {count === 1 ? 'needs' : 'need'} updating.{' '}
      <Link to="/insights" style={{ color: 'var(--bark-text)', textDecoration: 'underline' }}>Update insights first</Link>
    </p>
  )
}
