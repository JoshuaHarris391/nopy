import { Lock } from 'lucide-react'
import { SettingsSection } from '../../ui/SettingsSection'
import { useSettingsStore } from '../../../stores/settingsStore'
import { useIndexingStore } from '../../../stores/indexingStore'
import { useProfileStore } from '../../../stores/profileStore'

/**
 * The one setting that is always visible: a large card-sized switch that
 * turns nopy into a journal-only app. While on, every AI surface (chat,
 * context, profile, insights, index, provider settings) is hidden and indexing and
 * profile generation are short-circuited at the store level — see
 * `journalStore.processEntries` / `profileStore.generateProfile`.
 */
export function PrivateModeSection() {
  const on = useSettingsStore((s) => s.privateMode)
  const setPrivateMode = useSettingsStore((s) => s.setPrivateMode)

  const toggle = () => {
    // Stop any index run or profile that is mid-flight so nothing else leaves
    // the machine. chatStore watches the setting and stops replies itself.
    if (!on) {
      useIndexingStore.getState().abort()
      useProfileStore.getState().stopGenerating()
    }
    setPrivateMode(!on)
  }

  return (
    <SettingsSection id="private-mode" title="Private mode">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 18,
          padding: '20px 22px',
          border: `1px solid ${on ? 'var(--forest)' : 'var(--stone)'}`,
          background: on ? 'var(--warm-cream)' : 'transparent',
          borderRadius: 'var(--radius-surface)',
          transition: 'all var(--transition-gentle)',
        }}
      >
        <Lock
          size={28}
          strokeWidth={1.5}
          style={{ color: on ? 'var(--forest)' : 'var(--sage)', flexShrink: 0 }}
        />
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--text-body)', fontWeight: 500, color: 'var(--ink)' }}>
            {on ? 'Private mode is on' : 'Private mode is off'}
          </div>
          <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)', marginTop: 4, lineHeight: 1.5 }}>
            Hides the companion, what it reads, insights and your profile, and pauses insights. While it
            is on, nothing new is sent to an AI provider. Your journal is untouched.
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Private mode"
          onClick={toggle}
          className="cursor-pointer"
          style={{
            width: 56,
            height: 30,
            borderRadius: 999,
            border: 'none',
            padding: 3,
            background: on ? 'var(--forest)' : 'var(--stone)',
            transition: 'background var(--transition-gentle)',
            flexShrink: 0,
          }}
        >
          <span
            style={{
              display: 'block',
              width: 24,
              height: 24,
              borderRadius: '50%',
              background: '#fff',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.25)',
              transform: `translateX(${on ? 26 : 0}px)`,
              transition: 'transform var(--transition-gentle)',
            }}
          />
        </button>
      </div>
    </SettingsSection>
  )
}
