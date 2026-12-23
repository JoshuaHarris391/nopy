import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

/** Model lists come over the network. They play no part here, so they are empty. */
vi.mock('../../hooks/useProviderModels', () => {
  const none = () => ({ models: [], loading: false, error: null })
  return { useAnthropicModels: none, useOpenaiModels: none, useVeniceModels: none }
})

import { SettingsView } from '../../components/settings/SettingsView'
import { NewJournalDialog } from '../../components/ui/NewJournalDialog'
import { sendMessage } from '../../services/llm'
import { useSettingsStore, selectLlmConfig } from '../../stores/settingsStore'
import type { LlmProvider } from '../../types/settings'

const DEFAULT_ADDRESS = 'http://localhost:1234/v1'

const show = () => render(<MemoryRouter><SettingsView /></MemoryRouter>)
const destination = () => screen.getByTestId('text-destination').textContent

beforeEach(() => {
  useSettingsStore.setState({ privateMode: false, provider: 'anthropic', apiKey: '', localBaseUrl: DEFAULT_ADDRESS, localModel: 'demo-model' })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Settings: where text goes', () => {
  it.each<[LlmProvider, string]>([
    ['anthropic', 'Sends text to Anthropic'],
    ['openai', 'Sends text to OpenAI'],
    ['venice', 'Sends text to Venice'],
    ['local', 'Runs on this computer'],
  ])('says it for %s', (provider, line) => {
    /**
     * Choosing a provider decides who can read the writer's journal, so the
     * page says it in one line, before a key is entered.
     *
     * Input: Settings with each provider chosen and nothing set up.
     * Expected: the line for that provider.
     */
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'))
    useSettingsStore.setState({ provider })
    show()
    expect(destination()).toBe(line)
  })

  it.each([
    ['http://127.0.0.1:8080', 'Runs on this computer', '127.0.0.1'],
    ['http://192.168.1.20:1234/v1', 'Sends text to 192.168.1.20', '192.168.1.20'],
    ['https://models.example.com/v1', 'Sends text to models.example.com', 'models.example.com'],
    ['http://localhost@models.example.com/v1', 'Sends text to models.example.com', 'models.example.com'],
  ])('names the machine a typed address leads to: %s', async (address, line, host) => {
    /**
     * "Local" means a server the writer runs, and its address can be typed. It
     * may be another machine in the house or on the internet. Saying "Runs on
     * this computer" would then be a false promise about private writing. The
     * last address only looks local: what comes before the @ is a user name.
     *
     * Input: the local provider with each address, then one real request made
     * by the code that sends journal text, with the network replaced.
     * Expected: the line names the machine that request goes to.
     */
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'))
    useSettingsStore.setState({ provider: 'local', localBaseUrl: address })
    show()
    expect(destination()).toBe(line)

    network.mockClear()
    await sendMessage(selectLlmConfig(useSettingsStore.getState()), 'main', '', [{ role: 'user', content: 'Hello' }], 10).catch(() => {})
    expect(new URL(String(network.mock.calls[0][0])).hostname).toBe(host)
  })
})

describe('Settings: the dialog for a new journal', () => {
  it('keeps Tab inside', () => {
    /**
     * While a dialog is open the page behind it is dimmed. If Tab could leave
     * the dialog, someone using the keyboard would end up pressing buttons
     * they cannot see, such as the one that switches journal.
     *
     * Input: type a name, then press Tab from field to button, past the last
     * button, and Shift+Tab back.
     * Expected: focus goes round the field, Cancel and Continue only.
     */
    render(<NewJournalDialog onCreate={() => {}} onCancel={() => {}} />)
    const field = screen.getByRole('textbox', { name: 'Journal name' })
    fireEvent.change(field, { target: { value: 'travel' } })
    const tab = (shiftKey = false) => fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey })

    expect(field).toHaveFocus()
    tab()
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    tab()
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveFocus()
    tab()
    expect(field).toHaveFocus()
    tab(true)
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveFocus()
  })
})
