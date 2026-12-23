import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../ui/Button'

const PROVIDER_SETTINGS = '/settings#provider'

const text: CSSProperties = { fontFamily: 'var(--font-body)', fontSize: 'var(--text-body)', lineHeight: 1.7, color: 'var(--manuscript)' }

/** The page when no provider is set up and there is no conversation to read. */
export function CompanionSetup({ onBackToEntry }: {
  /** Given when the writer came here from an entry, which now waits. */
  onBackToEntry?: () => void
}) {
  return (
    <div style={{ maxWidth: 480, margin: '0 auto', padding: '48px 0', textAlign: 'center' }}>
      <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--text-h2)', fontWeight: 500, lineHeight: 1.3, color: 'var(--ink)', marginBottom: 12 }}>
        The companion isn’t set up yet.
      </h3>
      <p style={{ ...text, marginBottom: onBackToEntry ? 12 : 24 }}>
        Choose where it runs: on this computer with a local model, or with a provider you have a key for.
      </p>
      {onBackToEntry && <p style={{ ...text, marginBottom: 24 }}>Your entry is saved, and it will be waiting here.</p>}
      <div className="flex flex-wrap justify-center" style={{ gap: 10 }}>
        <Link
          to={PROVIDER_SETTINGS}
          className="nopy-focus"
          style={{
            display: 'inline-block', padding: '7px 16px', borderRadius: 'var(--radius-sm)', background: 'var(--forest)', color: 'var(--on-accent)',
            fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', fontWeight: 500, textDecoration: 'none',
          }}
        >
          Set up the companion
        </Link>
        {onBackToEntry && <Button variant="secondary" className="nopy-focus" onClick={onBackToEntry}>Back to the entry</Button>}
      </div>
      <p style={{ marginTop: 20 }}><ReadsLink /></p>
    </div>
  )
}

/** The way to What nopy reads where there is no strip above a conversation to lead there. */
export function ReadsLink() {
  return (
    <Link to="/context" className="nopy-focus" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)', textDecoration: 'underline' }}>
      What nopy reads
    </Link>
  )
}

/** Takes the place of the message box when a conversation can be read but not continued. */
export function SetupLine() {
  return (
    <p style={{ padding: '18px 0', borderTop: '1px solid var(--stone)', fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', color: 'var(--sage-text)' }}>
      The companion isn’t set up, so it can’t reply here.{' '}
      <Link to={PROVIDER_SETTINGS} className="nopy-focus" style={{ color: 'var(--forest-text)', textDecoration: 'underline' }}>Set up the companion</Link>
    </p>
  )
}
