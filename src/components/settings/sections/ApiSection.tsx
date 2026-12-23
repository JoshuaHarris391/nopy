import { SettingsSection } from '../../ui/SettingsSection'
import { SettingsRow } from '../../ui/SettingsRow'
import { IndexLimitInput } from '../../ui/IndexLimitInput'
import { useSettingsStore } from '../../../stores/settingsStore'
import { ProviderToggle } from './api/ProviderToggle'
import { AnthropicBlock } from './api/AnthropicBlock'
import { LocalBlock } from './api/LocalBlock'
import { OpenaiBlock } from './api/OpenaiBlock'
import { VeniceBlock } from './api/VeniceBlock'
import { textDestination } from '../../../services/textDestination'
import { selectStyle } from './styles'

/**
 * Top-level API/AI settings. The provider toggle determines which of the
 * provider blocks (Local LM Studio, OpenAI, Venice, Anthropic) is shown
 * beneath it. Max output tokens and context budget apply to whichever
 * provider is active and live below the per-provider block.
 */
export function ApiSection() {
  const provider = useSettingsStore((s) => s.provider)
  const localBaseUrl = useSettingsStore((s) => s.localBaseUrl)
  const maxOutputTokens = useSettingsStore((s) => s.maxOutputTokens)
  const setMaxOutputTokens = useSettingsStore((s) => s.setMaxOutputTokens)
  const contextBudget = useSettingsStore((s) => s.contextBudget)
  const setContextBudget = useSettingsStore((s) => s.setContextBudget)
  const journalIndexLimit = useSettingsStore((s) => s.journalIndexLimit)
  const setJournalIndexLimit = useSettingsStore((s) => s.setJournalIndexLimit)

  const destination = textDestination(provider, localBaseUrl)

  return (
    <SettingsSection id="provider" title="Provider">
      <div style={{ marginBottom: 12 }}>
        <ProviderToggle />
        <p data-testid="text-destination" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--manuscript)', marginTop: 8, overflowWrap: 'anywhere' }}>
          {destination ? `Sends text to ${destination}` : 'Runs on this computer'}
        </p>
      </div>

      {provider === 'anthropic' ? <AnthropicBlock />
        : provider === 'openai' ? <OpenaiBlock />
        : provider === 'venice' ? <VeniceBlock />
        : <LocalBlock />}

      <SettingsRow label="Max Output Tokens" description="Maximum length of each AI response (default: 4,096)">
        <select value={maxOutputTokens} onChange={(e) => setMaxOutputTokens(Number(e.target.value))} style={selectStyle}>
          <option value={1024}>1,024</option>
          <option value={2048}>2,048</option>
          <option value={4096}>4,096</option>
          <option value={8192}>8,192</option>
          <option value={16384}>16,384</option>
          <option value={32768}>32,768</option>
        </select>
      </SettingsRow>

      <SettingsRow label="Max Conversation History" description="The most to send with each message, in tokens, counting what the companion reads. Long conversations lose their oldest messages first (default: 500,000).">
        <select value={contextBudget} onChange={(e) => setContextBudget(Number(e.target.value))} style={selectStyle}>
          <option value={8000}>8,000</option>
          <option value={30000}>30,000</option>
          <option value={60000}>60,000</option>
          <option value={100000}>100,000</option>
          <option value={200000}>200,000</option>
          <option value={500000}>500,000</option>
          <option value={1000000}>1,000,000</option>
        </select>
      </SettingsRow>

      <SettingsRow label="Recent entries to read" description="How many of your latest entries the companion reads a summary of. All means every entry that has insights (default: 30).">
        <IndexLimitInput value={journalIndexLimit} onChange={setJournalIndexLimit} />
      </SettingsRow>
    </SettingsSection>
  )
}
