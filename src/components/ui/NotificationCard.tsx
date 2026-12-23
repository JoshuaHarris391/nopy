import type { ReactNode } from 'react'
import { X, Loader2 } from 'lucide-react'
import { ProgressBar } from './ProgressBar'

export type NotificationAccent = 'neutral' | 'error' | 'success'

interface NotificationCardProps {
  title: string
  /** Optional secondary line. Used for profile "phase" text and error bodies. */
  description?: string
  /** Renders an inline `<ProgressBar />` when provided. */
  progress?: { current: number; total: number; label?: string }
  /**
   * Left-border accent. `neutral` (default) has no extra border. `error` adds a soft-coral
   * left bar; `success` adds a gentle-green one. Mirrors the
   * `LocalOnboardingCard` blockquote pattern.
   */
  accent?: NotificationAccent
  /** When provided, renders a small × close button in the top-right. */
  onDismiss?: () => void
  /** A button beside the title, such as Stop for running work. */
  action?: ReactNode
  /**
   * Renders a small spinning Loader2 icon next to the title. Used for running
   * work so it's visually obvious that it is live (not a stale error or
   * success message stuck on screen).
   */
  inProgress?: boolean
}

const ACCENT_COLOR: Record<NotificationAccent, string | null> = {
  neutral: null,
  error: 'var(--soft-coral)',
  success: 'var(--gentle-green)',
}

/**
 * One notice in the stack that `NoticeStack` shows. The stack's live regions
 * announce it. Running work stands outside them, and is `aria-live="off"`
 * besides: its counts change every few seconds and would never stop.
 */
export function NotificationCard({ title, description, progress, accent = 'neutral', onDismiss, action, inProgress }: NotificationCardProps) {
  const accentColor = ACCENT_COLOR[accent]
  return (
    <div
      data-testid="notice"
      style={{
        background: 'var(--parchment)',
        border: '1px solid var(--stone)',
        borderLeft: accentColor ? `3px solid ${accentColor}` : '1px solid var(--stone)',
        borderRadius: 'var(--radius-surface)',
        padding: '12px 16px',
        overflowWrap: 'anywhere',
        boxShadow: '0 2px 6px var(--shadow-warm-hover)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: description || progress ? 8 : 0 }}>
        {inProgress && (
          <Loader2
            size={13}
            strokeWidth={1.8}
            className="animate-spin"
            style={{ color: 'var(--sage)', flex: '0 0 auto' }}
            aria-label="In progress"
          />
        )}
        <div style={{ flex: 1, minWidth: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', fontWeight: 600, color: 'var(--ink)' }}>
          {title}
        </div>
        {action}
        {onDismiss && (
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={onDismiss}
            className="nopy-focus"
            style={{
              background: 'none', border: 'none', padding: 5, margin: '-5px -8px -5px 0', cursor: 'pointer',
              color: 'var(--sage)', display: 'inline-flex', alignItems: 'center',
              flex: '0 0 auto',
            }}
          >
            <X size={14} strokeWidth={1.8} />
          </button>
        )}
      </div>
      <div aria-live={inProgress ? 'off' : undefined}>
        {description && (
          <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)', marginBottom: progress ? 8 : 0, lineHeight: 1.5 }}>
            {description}
          </div>
        )}
        {progress && (
          <ProgressBar current={progress.current} total={progress.total} label={progress.label} />
        )}
      </div>
    </div>
  )
}
