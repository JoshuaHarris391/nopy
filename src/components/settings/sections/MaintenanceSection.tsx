import { useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { SettingsSection } from '../../ui/SettingsSection'
import { SettingsRow } from '../../ui/SettingsRow'
import { RunButton } from '../../ui/RunButton'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { useSettingsStore, selectLlmConfig } from '../../../stores/settingsStore'
import { useJournalStore } from '../../../stores/journalStore'
import { useIndexingStore } from '../../../stores/indexingStore'
import { isLlmConfigured, type LlmConfig } from '../../../services/llm'
import { textDestination } from '../../../services/textDestination'
import { selectStyle } from './styles'

/** The name a rebuild is recorded under in the indexing store. */
const REBUILD = 'all'

const linkStyle: React.CSSProperties = { color: 'var(--bark-text)', textDecoration: 'underline' }

/** What the writer agrees to: how many entries, who receives them, and that it can cost money. */
function describeRebuild(count: number, { provider, localBaseUrl }: LlmConfig): string {
  const which = count === 1 ? 'your only entry' : `all ${count} entries`
  const destination = textDestination(provider, localBaseUrl)
  if (!destination) return `This reads ${which} again with the model on this computer, and replaces the insights there are.`
  const cost = provider === 'local' ? 'If that is a paid service, it will charge for this.' : `${destination} will charge your account for this.`
  return `This sends ${which} to ${destination} again, and replaces the insights there are. ${cost}`
}

/**
 * "Insights and profile". Every update in nopy goes through one store, one at
 * a time, so while any runs, wherever it began, this section offers its Stop.
 */
export function MaintenanceSection() {
  const llmConfig = useSettingsStore(useShallow(selectLlmConfig))
  const profileGenerationMode = useSettingsStore((s) => s.profileGenerationMode)
  const setProfileGenerationMode = useSettingsStore((s) => s.setProfileGenerationMode)
  const count = useJournalStore((s) => s.entries.length)
  const { state, job, progress, result, error, run, abort } = useIndexingStore()
  const [asking, setAsking] = useState(false)

  const ready = isLlmConfigured(llmConfig)
  const running = state === 'running'
  const mine = job === REBUILD

  const rebuild = () => {
    setAsking(false)
    void run((onProgress, signal) => useJournalStore.getState().processEntries(llmConfig, 'all', onProgress, signal), REBUILD)
  }

  let status: string | null = null
  if (running) {
    const at = progress.total > 0 ? `Reading "${progress.title}", ${progress.current} of ${progress.total}.` : 'Starting.'
    status = mine ? at : `An update that was started elsewhere is running. ${at}`
  } else if (mine) {
    status = error ?? result
  }

  return (
    <SettingsSection id="insights" title="Insights and profile">
      {!ready && (
        <p style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--manuscript)', marginBottom: 6 }}>
          Insights and profiles are written by an AI provider, and none is set up.{' '}
          <Link to="/settings#provider" style={linkStyle}>Set up the companion</Link>
        </p>
      )}

      <SettingsRow
        label="How a profile is rewritten"
        description="Revise changes the profile in use, reading only new and rewritten entries. Start fresh writes it again from every entry included, which takes longer and costs more. The same choice is on the Profile page."
      >
        <select
          value={profileGenerationMode}
          onChange={(e) => setProfileGenerationMode(e.target.value as 'incremental' | 'full')}
          style={{ ...selectStyle, minWidth: 130 }}
          aria-label="How a profile is rewritten"
        >
          <option value="incremental">Revise</option>
          <option value="full">Start fresh</option>
        </select>
      </SettingsRow>

      <SettingsRow
        label="Rebuild all insights"
        description={<>
          Reads every entry again. Your words, and the moods you chose, stay as they are. To read only the entries that need it, use{' '}
          <Link to="/insights" style={linkStyle}>Update insights</Link>.
        </>}
      >
        <RunButton
          running={running}
          idleLabel="Rebuild all insights"
          variant="secondary"
          disabled={!ready || count === 0}
          icon={<RefreshCw size={13} strokeWidth={1.8} />}
          onRun={() => setAsking(true)}
          onStop={abort}
        />
      </SettingsRow>

      {/* Always on the page, so a screen reader announces what appears in it. */}
      <div role="status" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: !running && error ? 'var(--coral-text)' : 'var(--sage-text)' }}>
        {status}
      </div>

      <ConfirmDialog
        open={asking}
        title="Rebuild all insights?"
        body={describeRebuild(count, llmConfig)}
        confirmLabel="Rebuild"
        danger={false}
        onConfirm={rebuild}
        onCancel={() => setAsking(false)}
      />
    </SettingsSection>
  )
}
