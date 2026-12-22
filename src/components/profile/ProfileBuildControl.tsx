import { selectStyle } from '../settings/sections/styles'

type Mode = 'incremental' | 'full'

interface ProfileBuildControlProps {
  mode: Mode
  onChange: (mode: Mode) => void
  disabled?: boolean
}

/**
 * Whether the next profile builds on the one in use. Mirrors the
 * "Profile generation" setting in Settings → Maintenance; both write the
 * same persisted value.
 */
export function ProfileBuildControl({ mode, onChange, disabled }: ProfileBuildControlProps) {
  return (
    <div className="flex items-center" style={{ gap: 8 }}>
      <label style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)' }} htmlFor="profile-build-mode">How to write it</label>
      <select
        id="profile-build-mode"
        title={mode === 'incremental' ? 'Revise the profile in use with new and rewritten entries' : 'Write it again from every entry included'}
        value={mode}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as Mode)}
        style={{ ...selectStyle, padding: '5px 10px' }}
      >
        <option value="incremental">Revise</option>
        <option value="full">Start fresh</option>
      </select>
    </div>
  )
}
