import type { ReactNode, Ref } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../ui/Button'
import { NeedsUpdating } from './NextProfile'

/** Looks like Button. It goes somewhere, so it is a link. */
function LinkButton({ to, children }: { to: string; children: string }) {
  return (
    <Link
      to={to}
      style={{
        display: 'inline-block', padding: '7px 16px', borderRadius: 'var(--radius-sm)', background: 'var(--forest)', color: 'var(--on-accent)',
        fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', fontWeight: 500, textDecoration: 'none',
      }}
    >
      {children}
    </Link>
  )
}

/** What a profile is, and who decides about it. */
export function AboutProfile({ children }: { children?: ReactNode }) {
  return (
    <div style={{ maxWidth: 480, margin: '0 auto', padding: '48px 0', textAlign: 'center' }}>
      <div style={{ fontFamily: 'var(--font-body)', fontSize: 'var(--text-body)', lineHeight: 1.7, color: 'var(--manuscript)' }}>
        <p style={{ marginBottom: 12 }}>A profile is the companion's reading of your journal: the themes, strengths and patterns it sees.</p>
        <p style={{ marginBottom: 24 }}>It is written only when you ask, and you can remove it at any time.</p>
      </div>
      {children}
    </div>
  )
}

interface EmptyProfileProps {
  hasProvider: boolean
  /** The journal has entries with words in them. */
  hasEntries: boolean
  /** Any entry in the journal has insights. */
  hasInsights: boolean
  /** Entries to include that have insights, and those an update would read. */
  readyCount: number
  needingCount: number
  /** The choices for the next profile, when they differ from the usual ones. */
  choices?: ReactNode
  onWrite: () => void
  writeRef: Ref<HTMLButtonElement>
}

/** The page before there is a profile: what one is, and the one thing to do next. */
export function EmptyProfile({ hasProvider, hasEntries, hasInsights, readyCount, needingCount, choices, onWrite, writeRef }: EmptyProfileProps) {
  let reason: string | null = null
  let action: ReactNode
  if (!hasProvider) {
    action = <LinkButton to="/settings#provider">Set up the companion</LinkButton>
  } else if (!hasEntries) {
    reason = 'There are no entries to write it from yet.'
    action = <LinkButton to="/journal/new">New Entry</LinkButton>
  } else if (!hasInsights) {
    reason = 'It is written from your insights, and none of your entries have any yet.'
    action = <LinkButton to="/insights">Update insights</LinkButton>
  } else {
    action = (
      <Button ref={writeRef} onClick={onWrite} disabled={readyCount === 0} style={readyCount === 0 ? { cursor: 'default', opacity: 0.7 } : undefined}>
        Write my profile
      </Button>
    )
  }
  const canWrite = hasProvider && hasInsights

  return (
    <AboutProfile>
      <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)' }}>
        {reason && <p style={{ marginBottom: 16 }}>{reason}</p>}
        {canWrite && choices && <div style={{ textAlign: 'left', marginBottom: 20 }}>{choices}</div>}
        {action}
        {canWrite && !choices && <NeedsUpdating count={needingCount} style={{ marginTop: 16 }} />}
      </div>
    </AboutProfile>
  )
}
