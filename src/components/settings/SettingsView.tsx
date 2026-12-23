import { useRef } from 'react'
import { MainHeader } from '../ui/MainHeader'
import { PageBody } from '../ui/PageBody'
import { useRememberedScroll } from '../../hooks/usePageMemory'
import { useSettingsAnchor } from './useSettingsAnchor'
import { AppearanceSection } from './sections/AppearanceSection'
import { PrivateModeSection } from './sections/PrivateModeSection'
import { TherapySection } from './sections/TherapySection'
import { ApiSection } from './sections/ApiSection'
import { DataPrivacySection } from './sections/DataPrivacySection'
import { MaintenanceSection } from './sections/MaintenanceSection'
import { InsightsPausedSection } from './sections/InsightsPausedSection'
import { useSettingsStore } from '../../stores/settingsStore'

export function SettingsView() {
  // Private mode hides every control for AI; the toggle itself always shows.
  const privateMode = useSettingsStore((s) => s.privateMode)
  const scrollRef = useRef<HTMLDivElement>(null)
  const { onScroll } = useRememberedScroll(scrollRef)
  useSettingsAnchor(scrollRef)

  return (
    <>
      <MainHeader width="reading" title="Settings" />
      <PageBody width="reading" scrollRef={scrollRef} onScroll={onScroll}>
        <AppearanceSection />
        <PrivateModeSection />
        {!privateMode && <TherapySection />}
        {!privateMode && <ApiSection />}
        <DataPrivacySection />
        {privateMode ? <InsightsPausedSection /> : <MaintenanceSection />}

        <div>
          <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--text-body)', fontWeight: 500, color: 'var(--ink)', marginBottom: 14 }}>
            About
          </h3>
          <p style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)', lineHeight: 1.6 }}>
            nopy — shelter for your inner world. An open-source, AI-assisted journaling app. Your journal stays on your device. If you connect a hosted AI provider, it is sent what you tell the companion, what the companion reads, the entries you update insights from, and the insights a profile is written from.
          </p>
        </div>
      </PageBody>
    </>
  )
}
