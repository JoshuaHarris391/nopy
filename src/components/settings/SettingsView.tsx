import { useRef } from 'react'
import { MainHeader } from '../ui/MainHeader'
import { useRememberedScroll } from '../../hooks/usePageMemory'
import { useSettingsAnchor } from './useSettingsAnchor'
import { AppearanceSection } from './sections/AppearanceSection'
import { PrivateModeSection } from './sections/PrivateModeSection'
import { TherapySection } from './sections/TherapySection'
import { ApiSection } from './sections/ApiSection'
import { DataPrivacySection } from './sections/DataPrivacySection'
import { MaintenanceSection } from './sections/MaintenanceSection'
import { useSettingsStore } from '../../stores/settingsStore'

export function SettingsView() {
  // Private mode hides every AI-related section; the toggle itself always shows.
  const privateMode = useSettingsStore((s) => s.privateMode)
  const scrollRef = useRef<HTMLDivElement>(null)
  const { onScroll } = useRememberedScroll(scrollRef)
  useSettingsAnchor(scrollRef)

  return (
    <>
      <MainHeader title="Settings" />
      <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-y-auto" style={{ padding: '36px 44px' }}>
        <div style={{ maxWidth: 560, margin: '0 auto' }}>
          <AppearanceSection />
          <PrivateModeSection />
          {!privateMode && <TherapySection />}
          {!privateMode && <ApiSection />}
          <DataPrivacySection />
          {!privateMode && <MaintenanceSection />}

          <div>
            <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--text-body)', fontWeight: 500, color: 'var(--ink)', marginBottom: 14 }}>
              About
            </h3>
            <p style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)', lineHeight: 1.6 }}>
              nopy — shelter for your inner world. An open-source, AI-assisted journaling app. Your journal stays on your device. If you connect a hosted AI provider, the text you talk about or index is sent to it.
            </p>
          </div>
        </div>
      </div>
    </>
  )
}
