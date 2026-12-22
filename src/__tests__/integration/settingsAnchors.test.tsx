import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route, Link, useNavigate } from 'react-router-dom'

/**
 * The provider section looks up models over the network. These tests are only
 * about arriving at sections, so the lookups are replaced by empty answers.
 */
vi.mock('../../hooks/useProviderModels', () => {
  const none = () => ({ models: [], loading: false, error: null })
  return { useAnthropicModels: none, useOpenaiModels: none, useVeniceModels: none }
})

import { SettingsView } from '../../components/settings/SettingsView'
import { useSettingsStore } from '../../stores/settingsStore'
import { usePageMemoryStore } from '../../stores/pageMemoryStore'

/** Links that stay on screen whatever the page, standing in for the sidebar. */
function Links() {
  const navigate = useNavigate()
  return (
    <>
      <Link to="/settings#provider">To the provider</Link>
      <Link to="/settings#private-mode">To private mode</Link>
      <Link to="/journal">To the journal</Link>
      <button onClick={() => navigate(-1)}>Back</button>
    </>
  )
}

function renderAt(address: string) {
  render(
    <MemoryRouter initialEntries={[address]}>
      <Links />
      <Routes>
        <Route path="/settings" element={<SettingsView />} />
        <Route path="/journal" element={<p>The journal</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const press = (name: string) => fireEvent.click(screen.getByText(name))
const heading = (name: string) => screen.getByRole('heading', { name })
/** The scrolling element: the sections' column is its only child. */
const pane = () => heading('Appearance').closest<HTMLElement>('.overflow-y-auto')!

beforeEach(() => {
  usePageMemoryStore.getState().clear()
  useSettingsStore.setState({ privateMode: false, provider: 'anthropic', apiKey: 'demo-key' })
})
afterEach(() => cleanup())

describe('Links that lead to one section of Settings', () => {
  it('put focus on the heading of the section they name', () => {
    /**
     * Other pages say things like "set up a provider" and link straight to
     * that part of Settings. Focus goes to the section's heading, so a screen
     * reader starts reading there and Tab continues into that section, rather
     * than from the top of a long page.
     * Input: open /settings#provider from outside. Then, still on Settings,
     * follow a link to another section, which changes only the address.
     * Expected: focus on "AI Provider", then on "Private mode".
     */
    renderAt('/settings#provider')
    expect(heading('AI Provider')).toHaveFocus()

    press('To private mode')
    expect(heading('Private mode')).toHaveFocus()
  })

  it('give way to where the reader left off when they come Back', () => {
    /**
     * Someone follows a link to the provider section, scrolls on, visits their
     * journal and presses Back. The address still names the provider section,
     * but jumping there again would lose their place.
     * Input: arrive at #provider, scroll to 420, go to the journal, press Back.
     * Expected: the page is at 420 and focus has not been taken to the heading.
     */
    renderAt('/settings#provider')
    pane().scrollTop = 420
    fireEvent.scroll(pane())

    press('To the journal')
    press('Back')

    expect(pane().scrollTop).toBe(420)
    expect(heading('AI Provider')).not.toHaveFocus()
  })

  it('open the page at the top when their section is hidden', () => {
    /**
     * Private mode removes the provider section. An old link to it should
     * still open Settings normally instead of failing or stopping partway.
     * Input: private mode on, the page scrolled down, then a link to #provider.
     * Expected: Settings at the top, with no provider section.
     */
    useSettingsStore.setState({ privateMode: true })
    renderAt('/settings')
    pane().scrollTop = 420
    press('To the provider')
    expect(pane().scrollTop).toBe(0)
    expect(screen.queryByRole('heading', { name: 'AI Provider' })).toBeNull()
  })
})
