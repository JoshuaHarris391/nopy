import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useChatStore } from '../../stores/chatStore'
import { useJournalStore } from '../../stores/journalStore'
import { selectPrevious, useNavigationStore } from '../../stores/navigationStore'
import { usePendingEntryStore } from '../../stores/pendingEntryStore'
import { conversationForEntry, talkAboutMessage } from '../../services/conversationLinks'
import { useEnsureEntriesLoaded } from '../../hooks/useEnsureEntriesLoaded'
import { entryTitle } from '../../utils/entryTitle'
import type { JournalEntry } from '../../types/journal'

/** What a page passes to open the companion on an entry. */
interface ChatRouteState {
  talkAbout?: string
}

/**
 * What is showing when the writer comes to the companion.
 *
 * An entry they asked to talk about starts its conversation, once, as soon as a
 * provider is ready, which may be on a later visit. Nothing else here sends
 * anything.
 */
export function useArrival({ ready, onSend }: {
  ready: boolean
  onSend: (sessionId: string, content: string) => Promise<void>
}): {
  /** The entry that waits for a provider, unless the writer is reading a conversation instead. */
  waitingEntry: JournalEntry | null
  readInstead: () => void
  backToEntry: () => void
} {
  const location = useLocation()
  const navigate = useNavigate()
  const loaded = useChatStore((s) => s.loaded)
  const loadSessionList = useChatStore((s) => s.loadSessionList)
  const openConversationForEntry = useChatStore((s) => s.openConversationForEntry)
  const entriesLoaded = useEnsureEntriesLoaded()
  const entries = useJournalStore((s) => s.entries)
  const pendingEntryId = usePendingEntryStore((s) => s.pendingEntryId)
  const openMostRecent = useChatStore((s) => s.openMostRecent)
  /** An entry's conversation is on its way, so no other should show first. */
  const opening = useRef(false)
  const handledArrival = useRef<ChatRouteState | null>(null)

  useEffect(() => {
    if (!loaded) loadSessionList()
  }, [loaded, loadSessionList])

  // Arriving from an entry: note which one, and drop the route state so that
  // Back or a reload does not ask again.
  useEffect(() => {
    const state = location.state as ChatRouteState | null
    if (!entriesLoaded || !state?.talkAbout || handledArrival.current === state) return
    handledArrival.current = state
    navigate('/chat', { replace: true, state: null })
    usePendingEntryStore.getState().setPendingEntry(state.talkAbout)
  }, [location.state, entriesLoaded, navigate])

  // A new conversation opens with a message. One that is there already only
  // opens, and waits for the writer, so it needs no provider.
  useEffect(() => {
    if (!pendingEntryId || !loaded || !entriesLoaded) return
    const entry = useJournalStore.getState().entries.find((e) => e.id === pendingEntryId)
    if (entry && !ready && !conversationForEntry(useChatStore.getState().sessions, entry.id)) return
    if (!usePendingEntryStore.getState().takePendingEntry() || !entry) return
    opening.current = true
    void (async () => {
      const { id, created } = await openConversationForEntry(entry).finally(() => { opening.current = false })
      if (!created) return
      const session = await useChatStore.getState().getSession(id)
      await onSend(id, talkAboutMessage(session?.entryContext?.title ?? entryTitle(entry)))
    })().catch((e) => console.error('[useArrival] Could not open the conversation about an entry:', e))
  }, [pendingEntryId, ready, loaded, entriesLoaded, openConversationForEntry, onSend])

  // Otherwise carry on where the writer left off. Once for each visit and each
  // journal: after deleting a conversation, choosing the next one is up to them.
  const opened = useRef(false)
  useEffect(() => {
    if (!loaded) opened.current = false
    if (!loaded || !entriesLoaded || opened.current) return
    if ((location.state as ChatRouteState | null)?.talkAbout) return
    if (usePendingEntryStore.getState().pendingEntryId || opening.current) return
    opened.current = true
    void openMostRecent()
  }, [loaded, entriesLoaded, location.state, pendingEntryId, openMostRecent])

  // For this visit only: coming back shows the waiting entry again.
  const [readingInstead, setReadingInstead] = useState(false)
  const waiting = pendingEntryId && !ready ? entries.find((e) => e.id === pendingEntryId) ?? null : null

  const backToEntry = useCallback(() => {
    if (!pendingEntryId) return
    const path = `/journal/${pendingEntryId}`
    if (selectPrevious(useNavigationStore.getState())?.pathname === path) navigate(-1)
    else navigate(path)
  }, [navigate, pendingEntryId])

  return {
    waitingEntry: readingInstead ? null : waiting,
    readInstead: () => setReadingInstead(true),
    backToEntry,
  }
}
