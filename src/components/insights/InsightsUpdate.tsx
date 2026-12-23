import { Link } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { RunButton } from '../ui/RunButton'
import { entryTitle } from '../../utils/entryTitle'
import type { InsightsUpdate } from './useInsightsUpdate'

const count = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`

/** Update insights, with the number of entries it will read. "Stop" while any update runs, wherever it was started. */
export function UpdateInsightsButton({ insights }: { insights: InsightsUpdate }) {
  const { needing, running, update, stop } = insights
  const label = `Update insights (${needing.length})`
  return (
    <RunButton
      running={running}
      idleLabel={needing.length > 0 ? label : 'Up to date'}
      sizes={[label]}
      disabled={needing.length === 0}
      icon={<RefreshCw size={13} strokeWidth={1.8} />}
      onRun={update}
      onStop={stop}
    />
  )
}

/** What the latest run left undone, and why. Null when it left nothing. */
function describeEnd({ needing, failures, end }: InsightsUpdate): string | null {
  const failed = needing.filter((e) => failures[e.id])
  const left = needing.length - failed.length
  const parts: string[] = []
  if (left > 0) {
    if (end?.how === 'stopped') parts.push('The update was stopped.')
    if (end?.how === 'early') parts.push('The last update ended early.')
    if (end?.how === 'error') parts.push('The update ended early.')
  }
  if (end?.how === 'error' && end.error && failed.length === 0) parts.push(end.error)
  if (parts.length > 0) parts.push(`${count(left)} still ${left === 1 ? 'needs' : 'need'} updating.`)
  if (failed.length > 0) {
    const named = failed.slice(0, 3).map((e) => `"${entryTitle(e)}"`).join(', ')
    const more = failed.length > 3 ? ` and ${failed.length - 3} more` : ''
    parts.push(`${named}${more} could not be read. ${failures[failed[0].id]}`)
  }
  return parts.length > 0 ? parts.join(' ') : null
}

/** Why the charts may miss entries: a run that is going, what the last one left, and the gaps in this period. */
export function InsightsCoverage({ insights, inPeriod }: { insights: InsightsUpdate; inPeriod: number }) {
  const { needing, ready, running, progress } = insights
  const elsewhere = needing.length - inPeriod
  const ended = running ? null : describeEnd(insights)

  // The button counts the whole journal, so the line says where the rest of its number is.
  const gaps = inPeriod === 0
    ? `${count(elsewhere)} in other periods ${elsewhere === 1 ? "isn't" : "aren't"} included yet.`
    : `${count(inPeriod)} in this period ${inPeriod === 1 ? "isn't" : "aren't"} included yet${elsewhere > 0 ? `, and ${elsewhere} in other periods` : ''}.`

  const words = running
    ? progress.total > 0
      ? `Reading "${progress.title}", ${progress.current} of ${progress.total}.${progress.failed > 0 ? ` ${count(progress.failed)} could not be read.` : ''}`
      : 'Starting the update.'
    : needing.length > 0 ? gaps : null

  return (
    <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)' }}>
      {words && (
        <p data-testid="insights-coverage" style={{ padding: '8px 12px', marginBottom: 20, background: 'var(--warm-cream)', border: '1px solid var(--stone)', borderRadius: 'var(--radius-surface)' }}>
          {words}
          {!ready && !running && (
            <>
              {' '}Reading them needs an AI provider.{' '}
              <Link to="/settings#provider" style={{ color: 'var(--bark-text)', textDecoration: 'underline' }}>Set up the companion</Link>
            </>
          )}
        </p>
      )}
      {/* Always on the page, so a screen reader announces what appears in it. */}
      <div role="status">
        {ended && <p style={{ marginBottom: 20, color: 'var(--manuscript)' }}>{ended}</p>}
      </div>
    </div>
  )
}
