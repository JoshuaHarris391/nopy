import { SettingsSection } from '../../ui/SettingsSection'

/** Stands in for "Insights and profile" in private mode, so links to it still land and nothing in it can be started. */
export function InsightsPausedSection() {
  return (
    <SettingsSection id="insights" title="Insights and profile">
      <p style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)' }}>
        Paused while private mode is on. No entry is read and no profile is written.
      </p>
    </SettingsSection>
  )
}
