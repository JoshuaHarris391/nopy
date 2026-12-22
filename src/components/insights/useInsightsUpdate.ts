import { useEffect, useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useIndexingStore } from '../../stores/indexingStore'
import { useJournalStore } from '../../stores/journalStore'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import { isLlmConfigured } from '../../services/llm'
import { needsInsight } from '../../services/entryRecords'

/** How the latest run ended. `early` is one that ended before this page was opened, so the reason is gone. */
export interface RunEnd { how: 'done' | 'stopped' | 'early' | 'error'; error: string | null }

function latestEnd(): RunEnd | null {
  const { state, error, progress } = useIndexingStore.getState()
  if (state === 'running') return null
  if (state === 'error') return { how: 'error', error }
  return progress.current < progress.total ? { how: 'early', error: null } : null
}

/**
 * Updating insights, as the shared indexing store reports it. A run may have
 * been started in Settings, or ended by private mode, so nothing here depends
 * on what this page did itself.
 */
export function useInsightsUpdate() {
  const entries = useJournalStore((s) => s.entries)
  const llmConfig = useSettingsStore(useShallow(selectLlmConfig))
  const running = useIndexingStore((s) => s.state === 'running')
  const progress = useIndexingStore((s) => s.progress)
  const failures = useIndexingStore((s) => s.failures)
  // The store shows how a run ended for three seconds. The page keeps it for as long as it is open.
  const [end, setEnd] = useState<RunEnd | null>(latestEnd)
  useEffect(() => useIndexingStore.subscribe((now, before) => {
    if (now.state === before.state) return
    if (now.state === 'running') setEnd(null)
    else if (before.state === 'running') setEnd({ how: now.state === 'idle' ? 'stopped' : now.state, error: now.error })
  }), [])

  return {
    /** Every entry in the journal that an update would read. */
    needing: useMemo(() => entries.filter(needsInsight), [entries]),
    ready: isLlmConfigured(llmConfig),
    running,
    progress,
    failures,
    end,
    update: () => {
      void useIndexingStore.getState().run(
        (onProgress, signal) => useJournalStore.getState().processEntries(llmConfig, 'needed', onProgress, signal),
        'needed',
      )
    },
    stop: () => useIndexingStore.getState().abort(),
  }
}

export type InsightsUpdate = ReturnType<typeof useInsightsUpdate>
