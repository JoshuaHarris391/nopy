import type { ReactNode } from 'react'
import type { TaskState } from '../../hooks/useCancellableTask'
import { RunButton } from './RunButton'

interface CancellableActionButtonProps {
  state: TaskState
  result: string | null
  error: string | null
  idleLabel: string
  icon: ReactNode
  onRun: () => void
  onAbort: () => void
}

const note = (color: string): React.CSSProperties => ({
  fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color, fontWeight: 500,
})

/** A RunButton with its outcome beside it. */
export function CancellableActionButton({
  state, result, error, idleLabel, icon, onRun, onAbort,
}: CancellableActionButtonProps) {
  const running = state === 'running'
  return (
    <div className="flex items-center gap-3">
      <RunButton running={running} idleLabel={idleLabel} icon={icon} variant="secondary" onRun={onRun} onStop={onAbort} />
      {running && <span style={note('var(--sage-text)')}>Processing...</span>}
      {(state === 'done' && result) && <span style={note('var(--green-text)')}>{result}</span>}
      {(state === 'error' && error) && <span style={note('var(--coral-text)')}>{error}</span>}
    </div>
  )
}
