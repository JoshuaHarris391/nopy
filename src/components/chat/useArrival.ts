import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useChatStore } from '../../stores/chatStore'
import { useJournalStore } from '../../stores/journalStore'
import { selectPrevious, useNavigationStore } from '../../stores/navigationStore'
import { usePendingEntryStore } from '../../stores/pendingEntryStore'
import { conversationForEntry, conversationPath, talkAboutMessage } from '../../services/conversationLinks'
import { useEnsureEntriesLoaded } from '../../hooks/useEnsureEntriesLoaded'
import { entryTitle } from '../../utils/entryTitle'

/** What a page passes to open the companion on an entry. */
interface ChatRouteState {
  talkAbout?: string
}

/**
 * Loads the conversations, and takes the writer from the companion's page to
 * the conversation about an entry they asked to talk about. It starts once, as
 * soon as a provider is ready, which may be on a later visit. Nothing else
 * here sends anything.
 */
export function useArrival({ conversationId, onCompanionPageRef, ready, onSend }: {
  /** The conversation in the address. None on the companion's page. */
  conversationId: string | undefined
  /** Whether the writer is still on the companion's page, for after a wait. */
  onCompanionPageRef: RefObject<boolean>
  ready: boolean
  onSend: (sessionId: string, content: string) => Promise<void>
}): {
  /** An entry's conversation is on its way, so nothing else should show first. */
  arriving: boolean
  /** An entry waits for a provider. */
  entryWaits: boolean
  backToEntry: () => void
} {
  const location = useLocation()
  const navigate = useNavigate()
  const loaded = useChatStore((s) => s.loaded)
  const sessions = useChatStore((s) => s.sessions)
  const loadSessionList = useChatStore((s) => s.loadSessionList)
  const openConversationForEntry = useChatStore((s) => s.openConversationForEntry)
  const entriesLoaded = useEnsureEntriesLoaded()
  const entries = useJournalStore((s) => s.entries)
  const pendingEntryId = usePendingEntryStore((s) => s.pendingEntryId)
  const talkAbout = (location.state as ChatRouteState | null)?.talkAbout
  const [opening, setOpening] = useState(false)
  // Finished once the address has caught up. Sooner, and the companion's page would flash past.
  if (opening && conversationId) setOpening(false)

  const handledArrival = useRef<unknown>(null)

  useEffect(() => {
    if (!loaded) loadSessionList()
  }, [loaded, loadSessionList])

  // Arriving from an entry: note which one, and drop the route state so that
  // Back or a reload does not ask again.
  useEffect(() => {
    if (!entriesLoaded || !talkAbout || handledArrival.current === location.state) return
    handledArrival.current = location.state
    navigate('/chat', { replace: true, state: null })
    usePendingEntryStore.getState().setPendingEntry(talkAbout)
  }, [location.state, talkAbout, entriesLoaded, navigate])

  // A new conversation opens with a message. One that is there already only
  // opens, and waits for the writer, so it needs no provider. Only from the
  // companion's page: a conversation the writer opened is not replaced.
  useEffect(() => {
    if (!pendingEntryId || conversationId || !loaded || !entriesLoaded) return
    const entry = useJournalStore.getState().entries.find((e) => e.id === pendingEntryId)
    if (entry && !ready && !conversationForEntry(useChatStore.getState().sessions, entry.id)) return
    if (!usePendingEntryStore.getState().takePendingEntry() || !entry) return
    void (async () => {
      setOpening(true)
      const { id, created } = await openConversationForEntry(entry).catch((e) => { setOpening(false); throw e })
      // In place of the companion's page, so Back returns to the entry.
      if (onCompanionPageRef.current) navigate(conversationPath(id), { replace: true })
      else setOpening(false)
      if (!created) return
      const session = await useChatStore.getState().getSession(id)
      await onSend(id, talkAboutMessage(session?.entryContext?.title ?? entryTitle(entry)))
    })().catch((e) => console.error('[useArrival] Could not open the conversation about an entry:', e))
  }, [pendingEntryId, conversationId, ready, loaded, entriesLoaded, openConversationForEntry, onSend, navigate, onCompanionPageRef])

  const entryWaits = !!pendingEntryId && !ready && loaded && entriesLoaded
    && entries.some((e) => e.id === pendingEntryId) && !conversationForEntry(sessions, pendingEntryId)

  const backToEntry = useCallback(() => {
    if (!pendingEntryId) return
    const path = `/journal/${pendingEntryId}`
    if (selectPrevious(useNavigationStore.getState())?.pathname === path) navigate(-1)
    else navigate(path)
  }, [navigate, pendingEntryId])

  return {
    arriving: !conversationId && (!!talkAbout || opening || (!!pendingEntryId && !entryWaits)),
    entryWaits,
    backToEntry,
  }
}
