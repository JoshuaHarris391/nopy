import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, act, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { Sidebar } from '../../components/sidebar/Sidebar'
import { useSettingsStore } from '../../stores/settingsStore'

function Address() {
  const { pathname, hash } = useLocation()
  return <div data-testid="address">{pathname + hash}</div>
}

function renderSidebar() {
  render(
    <MemoryRouter initialEntries={['/journal']}>
      <Sidebar />
      <Address />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  useSettingsStore.setState({
    provider: 'anthropic', apiKey: '', openaiApiKey: '', openaiModel: '', localModel: '',
    privateMode: false, sidebarCollapsed: false,
  })
})
afterEach(() => cleanup())

describe('The status line at the foot of the sidebar', () => {
  it('names whichever provider is set up, not just Anthropic', () => {
    /**
     * nopy can talk to Anthropic, OpenAI, Venice or a model running on the
     * writer's own computer. The status line used to look only for an
     * Anthropic key, so everyone else was told "No API key" while their
     * companion worked. It also said "Connected" without checking any
     * connection, so now it only names what is set up.
     * Input: OpenAI set up with no Anthropic key; then a switch to a local
     * model, which has no key at all.
     * Expected: "OpenAI", then "Local model". Neither of the old phrases.
     */
    useSettingsStore.setState({ provider: 'openai', openaiApiKey: 'demo-key', openaiModel: 'gpt-demo' })
    renderSidebar()
    expect(screen.getByText('OpenAI')).toBeInTheDocument()

    act(() => useSettingsStore.setState({ provider: 'local', localModel: 'demo-model' }))
    expect(screen.getByText('Local model')).toBeInTheDocument()
    expect(screen.queryByText('No API key')).not.toBeInTheDocument()
    expect(screen.queryByText('Connected')).not.toBeInTheDocument()
  })

  it('says when nothing is set up, and leads to the place to fix it', () => {
    /**
     * Someone new sees this line before anything else about the companion, so
     * it has to say what is missing and take them there in one press.
     * Input: no provider set up; press the status line.
     * Expected: "Companion not set up", then the provider part of Settings.
     */
    renderSidebar()
    fireEvent.click(screen.getByRole('link', { name: /Companion not set up/ }))
    expect(screen.getByTestId('address')).toHaveTextContent('/settings#provider')
  })

  it('leads to the private mode switch while private mode is on', () => {
    /**
     * Private mode hides the provider settings, so a link to them would lead
     * nowhere. The line points at the switch that explains the state instead.
     * Input: private mode on; press "Private".
     * Expected: the private mode part of Settings.
     */
    useSettingsStore.setState({ privateMode: true })
    renderSidebar()
    fireEvent.click(screen.getByRole('link', { name: /^Private/ }))
    expect(screen.getByTestId('address')).toHaveTextContent('/settings#private-mode')
  })

  it('keeps the same words on the settings icon when the sidebar is folded', () => {
    /**
     * The folded sidebar has no room for the status line. Its settings icon
     * carries the words as a tooltip, so the status is not lost.
     * Input: a folded sidebar with no provider, then with OpenAI set up.
     * Expected: the icon's tooltip says the companion is not set up, then OpenAI.
     */
    useSettingsStore.setState({ sidebarCollapsed: true })
    renderSidebar()
    const settings = screen.getByRole('link', { name: 'Settings' })
    expect(settings).toHaveAttribute('title', 'Settings: Companion not set up')
    act(() => useSettingsStore.setState({ provider: 'openai', openaiApiKey: 'demo-key', openaiModel: 'gpt-demo' }))
    expect(settings).toHaveAttribute('title', 'Settings: OpenAI')
  })
})
