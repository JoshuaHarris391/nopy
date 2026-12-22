import { Button } from '../ui/Button'
import { ProgressBar } from '../ui/ProgressBar'
import { SteadyLabel } from '../ui/SteadyLabel'
import { pageColumn } from '../ui/pageWidth'
import { useProfileStore } from '../../stores/profileStore'

interface ProfileProgressProps {
  /** There is a profile to read meanwhile, and a game to go back to. */
  canSwitch: boolean
  readingCurrent: boolean
  onSwitch: () => void
}

/** How far the profile being written is. It stays under the header, above the game or the current profile. */
export function ProfileProgress({ canSwitch, readingCurrent, onSwitch }: ProfileProgressProps) {
  const phase = useProfileStore((s) => s.phase)
  const progress = useProfileStore((s) => s.progress)
  return (
    <div
      data-testid="profile-progress"
      style={{
        flexShrink: 0, borderBottom: '1px solid var(--stone)',
        padding: '12px calc(var(--page-gutter) + var(--scrollbar-room)) 12px var(--page-gutter)',
        fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--manuscript)',
      }}
    >
      <div className="flex items-center justify-between" style={{ ...pageColumn('reading'), gap: 16 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ marginBottom: 6 }}>{phase || 'Getting ready.'}</p>
          <ProgressBar current={progress.current} total={progress.total} />
          <p style={{ marginTop: 6, fontSize: 'var(--text-meta)', color: 'var(--sage-text)' }}>This takes a few minutes. You can leave the page meanwhile.</p>
        </div>
        {canSwitch && (
          <Button variant="secondary" onClick={onSwitch} style={{ flexShrink: 0 }}>
            <SteadyLabel sizes={['Read the current one', 'Back to the game']}>{readingCurrent ? 'Back to the game' : 'Read the current one'}</SteadyLabel>
          </Button>
        )}
      </div>
    </div>
  )
}
