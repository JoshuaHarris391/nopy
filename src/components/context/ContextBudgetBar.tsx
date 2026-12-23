import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { PromptFit } from './promptFit'

interface ContextBudgetBarProps {
  fit: PromptFit
  /** Titles of what is left out, in reading order. */
  leftOut: string[]
  /** The model did not say how much it can take, so the limit is a guess. */
  estimated: boolean
}

/** From this share of the room on, the meter says it is getting full. */
const NEARLY_FULL = 0.8

/**
 * How much of the model's room the chosen items take. Words first; the numbers
 * appear on hover and focus, and a screen reader always has them.
 */
export function ContextBudgetBar({ fit, leftOut, estimated }: ContextBudgetBarProps) {
  const [near, setNear] = useState(false)
  const { base, wanted, limit } = fit
  // The companion's own instructions take it all, so nothing here can be read.
  const noRoom = base >= limit
  const over = noRoom || leftOut.length > 0
  const nearly = !over && wanted >= limit * NEARLY_FULL

  const words = noRoom && leftOut.length === 0 ? 'Too full: anything you add will be left out'
    : over ? 'Too full: some items will be left out'
      : nearly ? 'Getting full'
        : 'Plenty of room'
  const numbers = `About ${wanted.toLocaleString()} of ${limit.toLocaleString()} tokens, of which ${base.toLocaleString()} are the companion’s own instructions.${estimated ? ' The limit is an estimate.' : ''}`

  const fill = over ? 'var(--soft-coral)' : nearly ? 'var(--amber)' : 'var(--forest)'
  const text = over ? 'var(--coral-text)' : nearly ? 'var(--bark-text)' : 'var(--forest-text)'
  const share = (n: number) => (limit > 0 ? Math.min(100, (n / limit) * 100) : 100)

  return (
    <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)' }}>
      {/* Announced when it changes, e.g. after a card is moved. */}
      <p role="status" style={{ color: text, fontWeight: 500, marginBottom: 6 }}>{words}</p>
      <div
        role="meter"
        tabIndex={0}
        aria-label="Room for what the companion reads"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share(wanted))}
        aria-valuetext={`${words}. ${numbers}`}
        className="nopy-focus"
        onMouseEnter={() => setNear(true)}
        onMouseLeave={() => setNear(false)}
        onFocus={() => setNear(true)}
        onBlur={() => setNear(false)}
      >
        <div className="flex overflow-hidden" style={{ height: 8, background: 'var(--warm-cream)', border: '1px solid var(--stone)', borderRadius: 'var(--radius-sm)' }}>
          <div style={{ width: `${share(base)}%`, flexShrink: 0, background: over ? fill : 'var(--sage)', opacity: 0.5 }} />
          <div style={{ width: `${share(wanted) - share(base)}%`, flexShrink: 0, background: fill, transition: 'width var(--transition-gentle)' }} />
        </div>
        <p style={{ fontSize: 'var(--text-meta)', color: 'var(--sage-text)', marginTop: 4, opacity: near ? 1 : 0, transition: 'opacity var(--transition-fast)' }}>
          {numbers}
        </p>
      </div>
      {over && (
        <p style={{ color: 'var(--manuscript)', marginTop: 4, overflowWrap: 'anywhere' }}>
          {leftOut.length > 0 && `Left out: ${leftOut.join(', ')}. `}
          {noRoom && (
            <>
              The companion’s own instructions fill what this model can take.{' '}
              <Link to="/settings#provider" style={{ color: 'var(--bark-text)', textDecoration: 'underline' }}>Choose a larger model</Link>
            </>
          )}
        </p>
      )}
    </div>
  )
}
