import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('idb-keyval', () => ({ get: vi.fn(async () => undefined), set: vi.fn(async () => {}), del: vi.fn(async () => {}) }))
/** A raw-canvas animation loop; jsdom has no canvas. */
vi.mock('../../components/profile/LeafCatcherGame', () => ({ LeafCatcherGame: () => <div>game</div> }))

import { ChatMessage } from '../../components/chat/ChatMessage'
import { ContextItemViewer } from '../../components/context/ContextItemViewer'
import { ProfileView } from '../../components/profile/ProfileView'
import { useProfileStore } from '../../stores/profileStore'
import { useJournalStore } from '../../stores/journalStore'
import { useSettingsStore } from '../../stores/settingsStore'
import type { PsychologicalProfile } from '../../types/profile'

/** Would write a flag on the page's body if the browser treated it as HTML. */
const TAG = '<img src="data:," onerror="document.body.dataset.ran = \'yes\'">'
const AI_TEXT = `You wrote **honestly** today. ${TAG} Keep going.`

/**
 * jsdom does not load images, so the error a browser would raise is raised by
 * hand on every element. If the tag became a real element, its code runs here.
 */
function expectShownAsText(container: HTMLElement) {
  container.querySelectorAll('*').forEach((el) => fireEvent.error(el))
  expect(document.body.dataset.ran).toBeUndefined()
  expect(container.textContent).toContain(TAG)
  expect(screen.getByText('honestly').tagName).toBe('STRONG')
}

/**
 * SECURITY TEST: later work must not weaken it.
 *
 * Replies, profiles and context cards are markdown written by an AI model, so
 * nopy does not control what is in them. HTML inside that text is shown as the
 * characters it is made of, and never becomes part of the page. Each test draws one of the three places with the
 * same text: a bold word, which must still be bold, and a tag that sets a
 * flag if it becomes real. If one fails, the change that broke it is wrong,
 * not the test.
 */
describe('HTML in AI text is shown as text', () => {
  beforeEach(() => {
    delete document.body.dataset.ran
    useSettingsStore.setState({ apiKey: 'sk-test', provider: 'anthropic', privateMode: false })
    useJournalStore.setState({ entries: [], loaded: true, lastError: null })
  })
  afterEach(cleanup)

  it('in a companion reply', () => {
    /**
     * Input: an assistant message holding the text above.
     * Expected: the flag is not set and the tag can be read on screen.
     */
    const { container } = render(
      <ChatMessage message={{ id: 'm1', role: 'assistant', content: AI_TEXT, timestamp: '2026-01-05T10:00:00.000Z' }} />,
    )
    expectShownAsText(container)
  })

  it('in a full profile', () => {
    /**
     * Input: a stored profile holding the text above, opened with
     * "View Full Profile".
     * Expected: the flag is not set and the tag can be read on screen.
     */
    const profile: PsychologicalProfile = {
      summary: 'Short summary.', themes: [], cognitivePatterns: [], strengths: [], growthAreas: [],
      frameworkInsights: [], emotionalTrends: [], averageMood: 6, avgEntryLength: 120, reflectionDepth: 'Medium',
      journalingStreak: 2, entriesAnalyzed: 3, updatedAt: '2026-01-05T10:00:00.000Z', fullProfile: AI_TEXT, scope: { kind: 'all' },
    }
    useProfileStore.setState({ profile, versions: [], loaded: true, generating: false })
    const { container } = render(<MemoryRouter><ProfileView /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'View Full Profile' }))
    expectShownAsText(container)
  })

  it('in a context card', () => {
    /**
     * The card viewer shows what the profile and index cards add to a chat.
     * Input: a card holding the text above.
     * Expected: the flag is not set and the tag can be read on screen.
     */
    const { container } = render(
      <ContextItemViewer title="Profile" markdown={AI_TEXT} fullPageLabel="Open" onOpenFull={() => {}} onClose={() => {}} />,
    )
    expectShownAsText(container)
  })
})
