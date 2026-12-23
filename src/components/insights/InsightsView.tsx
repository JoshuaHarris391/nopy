import { useEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import { MainHeader } from '../ui/MainHeader'
import { PageBody } from '../ui/PageBody'
import { EmptyState } from '../ui/EmptyState'
import { ProfileSection } from '../ui/ProfileSection'
import { RangePicker } from './RangePicker'
import {
  MetricCards, MoodDistribution, MoodTimeline, StatesChart, EmotionsHeatmap, SleepChart, BodyChart, DomainsChart, SafetyTable,
} from './InsightsSections'
import { InsightsCoverage, UpdateInsightsButton } from './InsightsUpdate'
import { useInsightsUpdate } from './useInsightsUpdate'
import { useJournalStore } from '../../stores/journalStore'
import { useProfileStore } from '../../stores/profileStore'
import { useRememberedState, useRememberedScroll } from '../../hooks/usePageMemory'
import { bucketEntries, windowSummary, safetyRows } from '../../services/insightSeries'
import { needsInsight } from '../../services/entryRecords'
import { getWindow, granularityFor, windowLabel, type Range } from '../../utils/timeSeries'

/**
 * Time-based views computed locally from each entry's structured index
 * record. One range picker drives every card and chart so sleep, states
 * and mood can be read against each other for the same period.
 */
export function InsightsView() {
  const entries = useJournalStore((s) => s.entries)
  const loaded = useJournalStore((s) => s.loaded)
  const loadEntries = useJournalStore((s) => s.loadEntries)
  // Remembered per history entry, so coming Back from an entry finds the
  // same period; a fresh visit from the rail starts on this month.
  const [range, setRange] = useRememberedState<Range>('range', 'month')
  const [offset, setOffset] = useRememberedState('offset', 0)
  const insights = useInsightsUpdate()
  const profileLoaded = useProfileStore((s) => s.loaded)
  const loadProfile = useProfileStore((s) => s.loadProfile)
  const hasProfile = useProfileStore((s) => s.profile !== null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const { onScroll } = useRememberedScroll(scrollRef, loaded)

  useEffect(() => {
    if (!loaded) loadEntries()
    if (!profileLoaded) loadProfile()
  }, [loaded, loadEntries, profileLoaded, loadProfile])

  const earliest = useMemo(() => {
    if (entries.length === 0) return undefined
    return new Date(Math.min(...entries.map((e) => new Date(e.createdAt).getTime())))
  }, [entries])
  const window = useMemo(() => getWindow(range, offset, { earliest }), [range, offset, earliest])
  const buckets = useMemo(() => bucketEntries(entries, window, granularityFor(range)), [entries, window, range])
  const summary = useMemo(() => windowSummary(entries, window), [entries, window])
  const safety = useMemo(() => safetyRows(entries, window), [entries, window])
  const needingInPeriod = useMemo(() => buckets.reduce((n, b) => n + b.entries.filter(needsInsight).length, 0), [buckets])
  const chartProps = { buckets, window, range }

  return (
    <>
      <MainHeader width="reading" title="Insights">
        {(insights.running || (insights.ready && entries.length > 0)) && <UpdateInsightsButton insights={insights} />}
      </MainHeader>
      <PageBody width="reading" scrollRef={scrollRef} onScroll={onScroll}>
        {loaded && entries.length === 0 ? (
          <EmptyState
            title="No entries yet"
            description="Insights shows your mood, sleep, feelings and more over time, drawn from what you write."
          />
        ) : (
          <>
            <div style={{ marginBottom: 24 }}>
              <RangePicker
                range={range}
                offset={offset}
                label={windowLabel(range, window)}
                onRangeChange={setRange}
                onOffsetChange={setOffset}
              />
            </div>

            <InsightsCoverage insights={insights} inPeriod={needingInPeriod} />

            <ProfileSection
              title="Wellbeing"
              aside={
                <span style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)' }}>
                  {summary.entryCount} {summary.entryCount === 1 ? 'entry' : 'entries'} in this period
                </span>
              }
            >
              <MetricCards summary={summary} />
              <div style={{ marginTop: 20 }}>
                <MoodDistribution summary={summary} />
              </div>
            </ProfileSection>

            <ProfileSection title="Mood over time">
              <MoodTimeline {...chartProps} />
            </ProfileSection>

            <ProfileSection title="Inferred states">
              <StatesChart {...chartProps} />
            </ProfileSection>

            <ProfileSection title="Emotions">
              <EmotionsHeatmap {...chartProps} />
            </ProfileSection>

            <ProfileSection title="Sleep">
              <SleepChart {...chartProps} />
            </ProfileSection>

            <ProfileSection title="Body">
              <BodyChart {...chartProps} />
            </ProfileSection>

            <ProfileSection title="Domains">
              <DomainsChart {...chartProps} />
            </ProfileSection>

            {safety.length > 0 && (
              <ProfileSection title="Safety flags">
                <SafetyTable rows={safety} />
              </ProfileSection>
            )}

            <Link to="/profile" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', color: 'var(--bark-text)', textDecoration: 'underline' }}>
              {hasProfile ? 'Read the profile these entries suggest' : 'What a profile can say about these entries'}
            </Link>
          </>
        )}
      </PageBody>
    </>
  )
}
