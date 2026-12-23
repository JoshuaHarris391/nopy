import type { MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { ROOT_STATE } from '../../stores/navigationStore'
import { NotificationCard } from '../ui/NotificationCard'
import { ProgressBar } from '../ui/ProgressBar'
import { sayWork, type RunningWork } from './useRunningWork'

/** The control pressed is about to go, so the keyboard stays with the sidebar instead of losing its place. */
const keepPlace = (e: MouseEvent<HTMLElement>) => e.currentTarget.closest('aside')?.focus({ preventScroll: true })

function StopButton({ work }: { work: RunningWork }) {
  return (
    <button
      type="button"
      aria-label={work.stopName}
      onClick={(e) => { keepPlace(e); work.stop() }}
      className="nopy-focus cursor-pointer"
      style={{
        flexShrink: 0, padding: '3px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--stone)', background: 'transparent',
        color: 'var(--ink)', fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)',
      }}
    >
      Stop
    </button>
  )
}

/** In the open sidebar, above the status line. Outside the live regions: the writer started it, so it is not announced. */
export function RunningWorkRows({ work }: { work: RunningWork[] }) {
  if (work.length === 0) return null
  return (
    <div className="border-t" style={{ flexShrink: 0, borderColor: 'var(--stone)', padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      {work.map((w) => (
        <div key={w.page} data-testid="running-work" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', lineHeight: 1.4, color: 'var(--manuscript)' }}>
          <div className="flex items-start justify-between" style={{ gap: 8, marginBottom: w.progress ? 8 : 0 }}>
            <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              {w.words}{w.count && <>, <span style={{ whiteSpace: 'nowrap' }}>{w.count}</span></>}
              {w.step && <div style={{ fontSize: 'var(--text-meta)', color: 'var(--sage-text)' }}>{w.step}</div>}
            </div>
            <StopButton work={w} />
          </div>
          {w.progress && <ProgressBar {...w.progress} />}
        </div>
      ))}
    </div>
  )
}

/** Under 768px, among the notices. */
export function RunningWorkCards({ work }: { work: RunningWork[] }) {
  return work.map((w) => (
    <NotificationCard key={w.page} inProgress title={sayWork(w)} description={w.step} progress={w.progress ?? undefined} action={<StopButton work={w} />} />
  ))
}

const RADIUS = 8
const LENGTH = 2 * Math.PI * RADIUS

/** In the folded sidebar: a ring that fills. It has room for no words, so it leads to the page that has them. */
export function RunningWorkRings({ work }: { work: RunningWork[] }) {
  if (work.length === 0) return null
  return (
    <div className="flex flex-col items-center" style={{ flexShrink: 0, gap: 4, paddingBottom: 12 }}>
      {work.map((w) => {
        const { current, total } = w.progress ?? { current: 0, total: 0 }
        const words = w.step ? `${sayWork(w)}. ${w.step}` : sayWork(w)
        return (
          <Link
            key={w.page}
            to={w.page}
            state={ROOT_STATE}
            title={words}
            aria-label={words}
            onClick={keepPlace}
            className="nopy-focus flex items-center justify-center"
            style={{ width: 32, height: 32, borderRadius: 'var(--radius-sm)' }}
          >
            <svg width={20} height={20} viewBox="0 0 20 20" fill="none" strokeWidth={2.5} aria-hidden className={total > 0 ? undefined : 'animate-spin'}>
              <circle cx={10} cy={10} r={RADIUS} stroke="var(--stone)" />
              <circle
                cx={10}
                cy={10}
                r={RADIUS}
                stroke="var(--forest)"
                strokeDasharray={`${LENGTH * (total > 0 ? Math.min(current / total, 1) : 0.25)} ${LENGTH}`}
                transform="rotate(-90 10 10)"
                style={{ transition: 'stroke-dasharray 300ms ease-out' }}
              />
            </svg>
          </Link>
        )
      })}
    </div>
  )
}
