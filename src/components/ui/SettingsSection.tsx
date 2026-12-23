import { useState } from 'react'

interface SettingsSectionProps {
  /** Where `/settings#id` lands. Other pages link to these, so they outlive a change of title. */
  id: string
  title: string
  children: React.ReactNode
}

/**
 * One part of Settings. A link to it puts focus on the heading, for screen
 * readers and Tab. A line in the margin shows where the reader has landed: a
 * focus ring would make the heading look like a button.
 */
export function SettingsSection({ id, title, children }: SettingsSectionProps) {
  const [arrived, setArrived] = useState(false)
  return (
    <section id={`settings-${id}`} aria-labelledby={`${id}-heading`} style={{ marginBottom: 28, paddingBottom: 24, borderBottom: '1px solid var(--stone)' }}>
      <h3
        id={`${id}-heading`}
        tabIndex={-1}
        onFocus={() => setArrived(true)}
        onBlur={() => setArrived(false)}
        style={{
          fontFamily: 'var(--font-heading)', fontSize: 'var(--text-body)', fontWeight: 500, color: 'var(--ink)', marginBottom: 14,
          outline: 'none',
          marginLeft: -12, paddingLeft: 10, borderLeft: `2px solid ${arrived ? 'var(--amber)' : 'transparent'}`,
          transition: 'border-color var(--transition-gentle)',
        }}
      >
        {title}
      </h3>
      {children}
    </section>
  )
}
