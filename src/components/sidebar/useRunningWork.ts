import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useIndexingStore } from '../../stores/indexingStore'
import { useJournalStore } from '../../stores/journalStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { useProfileStore } from '../../stores/profileStore'
import { entryTitle } from '../../utils/entryTitle'

export interface RunningWork {
  /** What is running. */
  words: string
  /** How far it is, when that can be said in numbers. */
  count?: string
  /** The step it is at, if it has steps. */
  step?: string
  /** Null for work with nothing to measure. */
  progress: { current: number; total: number } | null
  /** The page that shows this work itself. */
  page: string
  stop: () => void
  /** Names the Stop button, since there can be more than one. */
  stopName: string
}

/** The words and the count, on one line. */
export const sayWork = ({ words, count }: RunningWork) => (count ? `${words}, ${count}` : words)

const nameOf = (entryId: string) => {
  const entry = useJournalStore.getState().entries.find((e) => e.id === entryId)
  return entry ? `"${entryTitle(entry)}"` : 'an entry'
}

/**
 * The work nopy is doing that the page being shown says nothing about. Insights,
 * Profile and an entry's page each report their own, so it is told once.
 */
export function useRunningWork(): RunningWork[] {
  const { pathname } = useLocation()
  const updating = useIndexingStore((s) => s.state === 'running')
  const progress = useIndexingStore((s) => s.progress)
  const entryRun = useIndexingStore((s) => s.entryRun)
  // For two seconds after a profile ends there is nothing left to stop.
  const writing = useProfileStore((s) => s.generating && !s.ending)
  const phase = useProfileStore((s) => s.phase)
  const profileProgress = useProfileStore((s) => s.progress)

  // An entry's page says why its update failed. Once that page has been left, a notice does.
  useEffect(() => useIndexingStore.subscribe(({ entryRun: now }, { entryRun: before }) => {
    if (!now?.error || now === before || window.location.pathname === `/journal/${now.id}`) return
    useNotificationStore.getState().push({
      kind: 'error', title: `Insights for ${nameOf(now.id)} could not be updated`, message: now.error,
    })
  }), [])

  const work: RunningWork[] = []
  if (updating) {
    work.push({
      words: 'Updating insights',
      count: progress.total > 0 ? `${progress.current} of ${progress.total}` : undefined,
      progress,
      page: '/insights',
      stop: useIndexingStore.getState().abort,
      stopName: 'Stop updating insights',
    })
  }
  if (entryRun && !entryRun.error) {
    const name = nameOf(entryRun.id)
    work.push({
      words: `Updating insights for ${name}`,
      progress: null,
      page: `/journal/${entryRun.id}`,
      stop: useIndexingStore.getState().stopEntry,
      stopName: `Stop updating insights for ${name}`,
    })
  }
  if (writing) {
    work.push({
      words: 'Writing your profile',
      step: phase || undefined,
      progress: profileProgress,
      page: '/profile',
      stop: useProfileStore.getState().stopGenerating,
      stopName: 'Stop writing your profile',
    })
  }
  return work.filter((w) => w.page !== pathname)
}
