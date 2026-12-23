import { useEffect, useState, useRef, useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { format, isThisYear } from 'date-fns'
import { MainHeader } from '../ui/MainHeader'
import { PageBody } from '../ui/PageBody'
import { LeafCatcherGame } from './LeafCatcherGame'
import { Button } from '../ui/Button'
import { RunButton } from '../ui/RunButton'
import { SteadyLabel } from '../ui/SteadyLabel'
import { AboutProfile, EmptyProfile } from './EmptyProfile'
import { NextProfile } from './NextProfile'
import { ProfileOverview } from './ProfileOverview'
import { ProfileProgress } from './ProfileProgress'
import { ProfileHistoryPanel } from './ProfileHistoryPanel'
import { useProfileStore } from '../../stores/profileStore'
import { useJournalStore } from '../../stores/journalStore'
import { useShallow } from 'zustand/react/shallow'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import { isLlmConfigured } from '../../services/llm'
import { applyProfileScope, needsInsight } from '../../services/entryRecords'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useRememberedScroll } from '../../hooks/usePageMemory'
import { renderMarkdown } from '../../utils/renderMarkdown'
import type { PsychologicalProfile } from '../../types/profile'

const quiet: React.CSSProperties = { fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)' }

function writtenLine(profile: PsychologicalProfile): string {
  const date = new Date(profile.createdAt ?? profile.updatedAt)
  const n = profile.entriesAnalyzed
  return `Written ${format(date, isThisYear(date) ? 'd MMMM' : 'd MMMM yyyy')} from ${n} ${n === 1 ? 'entry' : 'entries'}`
}

/**
 * The AI-generated profile and its controls only. Locally computed charts
 * and wellbeing metrics live on the Insights page.
 */
export function ProfileView() {
  const profile = useProfileStore((s) => s.profile)
  const loaded = useProfileStore((s) => s.loaded)
  const loadProfile = useProfileStore((s) => s.loadProfile)
  const running = useProfileStore((s) => s.generating && !s.ending)
  const lastError = useProfileStore((s) => s.lastError)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const journalLoaded = useJournalStore((s) => s.loaded)
  const loadEntries = useJournalStore((s) => s.loadEntries)
  const entries = useJournalStore((s) => s.entries)
  const llmConfig = useSettingsStore(useShallow(selectLlmConfig))
  const scope = useSettingsStore((s) => s.profileScope)
  const setProfileScope = useSettingsStore((s) => s.setProfileScope)
  const buildMode = useSettingsStore((s) => s.profileGenerationMode)
  const setBuildMode = useSettingsStore((s) => s.setProfileGenerationMode)
  const hasProvider = isLlmConfigured(llmConfig)
  const [showFullProfile, setShowFullProfile] = useState(false)
  const [readingCurrent, setReadingCurrent] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const { onScroll } = useRememberedScroll(scrollRef, loaded && journalLoaded)

  const { readyCount, needingCount } = useMemo(() => {
    const included = applyProfileScope(entries, scope)
    return { readyCount: included.filter((e) => e.indexed).length, needingCount: included.filter(needsInsight).length }
  }, [entries, scope])

  useEffect(() => {
    if (!loaded) loadProfile()
    if (!journalLoaded) loadEntries()
  }, [loaded, loadProfile, journalLoaded, loadEntries])

  // Without a profile, the button that was pressed goes away with its half of
  // the page. The keyboard then moves to the one that takes its place.
  const mainButtonRef = useRef<HTMLButtonElement>(null)
  const moveFocusRef = useRef(false)
  const hasProfile = profile !== null
  // While a profile is written the page opens on the game. The one there is can be read instead.
  const showGame = running && !reducedMotion && !(profile && readingCurrent)
  useEffect(() => {
    if (!moveFocusRef.current) return
    moveFocusRef.current = false
    mainButtonRef.current?.focus()
  }, [running, hasProfile])

  const start = () => {
    moveFocusRef.current = !profile
    setShowFullProfile(false)
    setReadingCurrent(false)
    void useProfileStore.getState().generateProfile(useJournalStore.getState().entries, llmConfig)
  }
  const stop = () => {
    moveFocusRef.current = !profile
    useProfileStore.getState().stopGenerating()
  }

  const nextProfile = (
    <NextProfile
      scope={scope}
      onScope={setProfileScope}
      mode={buildMode}
      onMode={setBuildMode}
      canRevise={!!profile}
      readyCount={readyCount}
      needingCount={needingCount}
      disabled={running}
    />
  )

  let page: ReactNode = null
  if (loaded && journalLoaded && !profile) {
    page = running ? <AboutProfile /> : (
      <EmptyProfile
        hasProvider={hasProvider}
        hasEntries={entries.some((e) => e.content.trim() !== '')}
        hasInsights={entries.some((e) => e.indexed)}
        readyCount={readyCount}
        needingCount={needingCount}
        choices={scope.kind === 'all' ? undefined : nextProfile}
        onWrite={start}
        writeRef={mainButtonRef}
      />
    )
  } else if (loaded && journalLoaded && profile) {
    page = (
      <>
        {hasProvider ? nextProfile : (
          <p style={{ marginBottom: 12, ...quiet }}>
            Writing another profile needs an AI provider.{' '}
            <Link to="/settings#provider" style={{ color: 'var(--bark-text)', textDecoration: 'underline' }}>Set up the companion</Link>
          </p>
        )}
        <ProfileHistoryPanel onRemoveLast={() => { moveFocusRef.current = true }} />
        <article>
          <p data-testid="profile-written" style={{ marginBottom: 20, ...quiet }}>{writtenLine(profile)}</p>
          {showFullProfile && profile!.fullProfile ? (
            <div
              className="profile-markdown"
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--text-body)',
                lineHeight: 1.8,
                color: 'var(--manuscript)',
              }}
              dangerouslySetInnerHTML={{ __html: renderMarkdown(profile!.fullProfile) }}
            />
          ) : (
            <ProfileOverview profile={profile} />
          )}
        </article>
      </>
    )
  }

  return (
    <>
      <style>{`
        .profile-markdown h1 { font-family: var(--font-display); font-size: var(--text-h2); font-weight: 600; color: var(--ink); margin: 32px 0 16px; line-height: 1.3; }
        .profile-markdown h2 { font-family: var(--font-heading); font-size: var(--text-title); font-weight: 500; color: var(--ink); margin: 28px 0 12px; line-height: 1.4; }
        .profile-markdown h3 { font-family: var(--font-heading); font-size: var(--text-body); font-weight: 500; color: var(--bark-text); margin: 20px 0 8px; line-height: 1.4; }
        .profile-markdown p { margin: 0 0 14px; }
        .profile-markdown ul, .profile-markdown ol { margin: 0 0 14px; padding-left: 24px; }
        .profile-markdown li { margin-bottom: 4px; }
        .profile-markdown blockquote { border-left: 3px solid var(--amber); padding: 8px 16px; margin: 16px 0; color: var(--bark-text); font-style: italic; background: var(--warm-cream); border-radius: 0 var(--radius-surface) var(--radius-surface) 0; }
        .profile-markdown strong { font-weight: 600; color: var(--ink); }
        .profile-markdown hr { border: none; border-top: 1px solid var(--stone); margin: 24px 0; }
      `}</style>
      <MainHeader width="reading" title="Profile">
        {profile?.fullProfile && !showGame && (
          <Button
            variant="secondary"
            style={{ padding: '6px 15px' }}
            onClick={() => { setShowFullProfile(!showFullProfile); scrollRef.current?.scrollTo?.(0, 0) }}
          >
            <SteadyLabel sizes={['Read in full', 'Overview']}>{showFullProfile ? 'Overview' : 'Read in full'}</SteadyLabel>
          </Button>
        )}
        {(running || (hasProvider && profile)) && (
          <RunButton
            ref={mainButtonRef}
            running={running}
            idleLabel="Generate"
            icon={<RefreshCw size={13} strokeWidth={1.8} />}
            disabled={readyCount === 0}
            onRun={start}
            onStop={stop}
          />
        )}
      </MainHeader>
      {running && (
        <ProfileProgress
          canSwitch={!!profile && !reducedMotion}
          readingCurrent={readingCurrent}
          onSwitch={() => setReadingCurrent(!readingCurrent)}
        />
      )}
      {showGame ? (
        <div style={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}><LeafCatcherGame /></div>
      ) : (
        <PageBody width="reading" scrollRef={scrollRef} onScroll={onScroll}>
          {lastError && !running && (
            <p data-testid="profile-error" style={{ marginBottom: 16, fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--coral-text)' }}>{lastError}</p>
          )}
          {page}
        </PageBody>
      )}
    </>
  )
}
