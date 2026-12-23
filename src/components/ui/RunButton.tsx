import type { ReactNode, Ref } from 'react'
import { Square } from 'lucide-react'
import { Button } from './Button'
import { SteadyLabel } from './SteadyLabel'

interface RunButtonProps {
  running: boolean
  idleLabel: string
  icon: ReactNode
  /** Other labels the button can have, so that it is wide enough for them. */
  sizes?: string[]
  variant?: 'primary' | 'secondary'
  /** Only the start can be unavailable. Stop always works. */
  disabled?: boolean
  onRun: () => void
  onStop: () => void
  ref?: Ref<HTMLButtonElement>
}

/** Starts work that takes a while, and is "Stop" for as long as the work runs. */
export function RunButton({ running, idleLabel, icon, sizes = [], variant = 'primary', disabled = false, onRun, onStop, ref }: RunButtonProps) {
  const off = disabled && !running
  const shown = running || off ? 'secondary' : variant
  return (
    <Button
      ref={ref}
      variant={shown}
      disabled={off}
      onClick={running ? onStop : onRun}
      // The secondary button has a border; less padding keeps the two the same size.
      style={{ ...(shown === 'secondary' && { padding: '6px 15px' }), ...(off && { cursor: 'default', opacity: 0.7 }) }}
    >
      <SteadyLabel sizes={[idleLabel, 'Stop', ...sizes]} icon={running ? <Square size={13} strokeWidth={1.8} /> : icon}>
        {running ? 'Stop' : idleLabel}
      </SteadyLabel>
    </Button>
  )
}
