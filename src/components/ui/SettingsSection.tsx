interface SettingsSectionProps {
  /** Where `/settings#id` lands. Other pages link to these, so they outlive a change of title. */
  id: string
  title: string
  children: React.ReactNode
}

export function SettingsSection({ id, title, children }: SettingsSectionProps) {
  return (
    <section id={`settings-${id}`} aria-labelledby={`${id}-heading`} style={{ marginBottom: 28, paddingBottom: 24, borderBottom: '1px solid var(--stone)' }}>
      <h3
        id={`${id}-heading`}
        tabIndex={-1}
        className="nopy-focus"
        style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--text-body)', fontWeight: 500, color: 'var(--ink)', marginBottom: 14, width: 'fit-content', borderRadius: 'var(--radius-sm)' }}
      >
        {title}
      </h3>
      {children}
    </section>
  )
}
