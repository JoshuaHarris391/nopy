import { useId, type ReactNode } from 'react'
import { Zap, RefreshCw } from 'lucide-react'
import { SettingsSection } from '../../ui/SettingsSection'
import { SettingsRow } from '../../ui/SettingsRow'
import { Button } from '../../ui/Button'
import { CancellableActionButton } from '../../ui/CancellableActionButton'
import { useShallow } from 'zustand/react/shallow'
import { useSettingsStore, selectLlmConfig } from '../../../stores/settingsStore'
import { useJournalStore } from '../../../stores/journalStore'
import { useIndexingStore } from '../../../stores/indexingStore'
import { isLlmConfigured } from '../../../services/llm'
import { isStaleIndex } from '../../../services/entryRecords'
import { entryTitle } from '../../../utils/entryTitle'
import { selectStyle } from './styles'

interface JobButtonProps {
  /** The name this button's run is recorded under in the indexing store. */
  job: string
  label: string
  icon: ReactNode
  onRun: () => void
}

/**
 * Every indexing run in the app shares one store. This button shows progress,
 * Stop and the outcome only for a run it started itself; while any other run
 * is going it waits, and says so.
 */
function JobButton({ job, label, icon, onRun }: JobButtonProps) {
  const indexing = useIndexingStore()
  const reasonId = useId()
  const mine = indexing.job === job

  if (indexing.state === 'running' && !mine) {
    return (
      <div className="flex items-center gap-3">
        <Button variant="secondary" disabled aria-describedby={reasonId} style={{ opacity: 0.5, cursor: 'not-allowed' }}>
          {icon}{label}
        </Button>
        <span id={reasonId} style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)' }}>
          Available when the current update finishes.
        </span>
      </div>
    )
  }

  return (
    <CancellableActionButton
      state={mine ? indexing.state : 'idle'}
      result={indexing.result}
      error={indexing.error}
      idleLabel={label}
      icon={icon}
      onRun={onRun}
      onAbort={indexing.abort}
    />
  )
}

export function MaintenanceSection() {
  const llmConfig = useSettingsStore(useShallow(selectLlmConfig))
  const profileGenerationMode = useSettingsStore((s) => s.profileGenerationMode)
  const setProfileGenerationMode = useSettingsStore((s) => s.setProfileGenerationMode)
  const needing = useJournalStore(useShallow((s) => s.entries.filter((e) => !e.indexed || isStaleIndex(e)).map(entryTitle)))
  const staleCount = needing.length
  const run = useIndexingStore((s) => s.run)

  // Hide the section until the active provider is configured — friendlier
  // to hide the button than show one that's guaranteed to fail.
  if (!isLlmConfigured(llmConfig)) return null

  const handleForceUpdate = () => {
    run((onProgress, signal) => useJournalStore.getState().processEntries(llmConfig, 'all', onProgress, signal), 'all')
  }

  const handleReindexStale = () => {
    run((onProgress, signal) => useJournalStore.getState().processEntries(llmConfig, 'needed', onProgress, signal), 'needed')
  }
  const named = needing.slice(0, 3).map((t) => `"${t}"`).join(', ') + (needing.length > 3 ? ` and ${needing.length - 3} more` : '')

  return (
    <SettingsSection id="insights" title="Maintenance">
      <SettingsRow
        label="Profile generation"
        description="Incremental revises the selected profile with new entries only (cheaper, faster). Full rewrites it from every entry in scope (slower, costs more). Also set from the Profile page." 
      >
        <select
          value={profileGenerationMode}
          onChange={(e) => setProfileGenerationMode(e.target.value as 'incremental' | 'full')}
          style={{ ...selectStyle, minWidth: 160 }}
          aria-label="Profile generation mode"
        >
          <option value="incremental">Incremental</option>
          <option value="full">Full</option>
        </select>
      </SettingsRow>

      {staleCount > 0 && (
        <div style={{ padding: '10px 0' }}>
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', color: 'var(--manuscript)' }}>Re-index un-indexed entries ({staleCount})</div>
            <div data-testid="unindexed-description" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)', marginTop: 2 }}>
              {staleCount === 1 ? '1 entry has' : `${staleCount} entries have`} no usable index record (never indexed, indexed with an older format, or a record that could not be read): {named}. Indexing gives the profile far richer evidence.
            </div>
          </div>
          <JobButton
            job="needed"
            label="Re-index Un-indexed"
            icon={<RefreshCw size={13} strokeWidth={1.8} />}
            onRun={handleReindexStale}
          />
        </div>
      )}

      <div style={{ padding: '10px 0' }}>
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-ui)', color: 'var(--manuscript)' }}>Force Update Index</div>
          <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)', marginTop: 2 }}>
            Reprocess all entries with AI, overwriting existing metadata
          </div>
        </div>
        <JobButton
          job="all"
          label="Force Update Index"
          icon={<Zap size={13} strokeWidth={1.8} />}
          onRun={handleForceUpdate}
        />
      </div>
    </SettingsSection>
  )
}
