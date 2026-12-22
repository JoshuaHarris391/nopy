import { create } from 'zustand'
import { get, set, del } from 'idb-keyval'
import type { ChatSession, ChatSessionMeta, ChatMessage, ChatEntryContext, ChatUsage } from '../types/chat'
import type { JournalEntry } from '../types/journal'
import { scheduleChatSave, flushChatSave, loadChatFromDisk, hydrateEntryContext } from '../services/chatPersistence'
import { contextFromEntry, conversationForEntry, matchEntry } from '../services/conversationLinks'
import { useSettingsStore } from './settingsStore'
import { useJournalStore } from './journalStore'
import { usePendingEntryStore } from './pendingEntryStore'
import { slugify } from '../services/fs'

interface ChatState {
  sessions: ChatSessionMeta[]
  activeSession: ChatSession | null
  activeSessionId: string | null
  loaded: boolean

  loadSessionList: () => Promise<void>
  createSession: (entryContext?: ChatEntryContext) => Promise<string>
  /** The "+" button: reopen an empty conversation if there is one, otherwise create one. */
  startConversation: () => Promise<string>
  /**
   * Open the conversation about an entry, creating it if there is none. Safe to
   * call twice at once: only the call that made it gets `created: true`, and
   * that caller sends the first message.
   */
  openConversationForEntry: (entry: JournalEntry) => Promise<{ id: string; created: boolean }>
  loadSession: (id: string) => Promise<void>
  addMessage: (message: ChatMessage) => Promise<void>
  updateStreamingMessage: (content: string) => void
  finalizeStreamingMessage: (usage?: ChatUsage) => Promise<void>
  archiveSession: (id: string) => Promise<void>
  deleteSession: (id: string) => Promise<void>
  updateSessionTitle: (id: string, title: string) => Promise<void>
  updateSessionSummary: (id: string, summary: string) => Promise<void>
  /** Bring a conversation's copy of its entry up to date with the journal. */
  refreshEntryContext: (id: string) => Promise<void>
  clear: () => Promise<void>
}

function toMeta(session: ChatSession): ChatSessionMeta {
  const lastMsg = session.messages[session.messages.length - 1]
  return {
    id: session.id,
    title: session.title,
    summary: session.summary,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    status: session.status,
    entryId: session.entryId,
    messageCount: session.messages.length,
    lastMessagePreview: lastMsg ? lastMsg.content.slice(0, 100) : '',
  }
}

async function _persistToDisk(state: ChatState) {
  const journalPath = useSettingsStore.getState().journalPath
  if (!journalPath) return

  const fullSessions: ChatSession[] = []
  for (const meta of state.sessions) {
    const session = await get<ChatSession>(`chat:session:${meta.id}`)
    if (session) fullSessions.push(session)
  }
  scheduleChatSave(fullSessions, journalPath)
}

export const useChatStore = create<ChatState>()((setState, getState) => {
  // Bumped by clear(). Work that began before a journal switch checks it and
  // stops, so one journal's conversations never land in another.
  let generation = 0
  // The journal folder the cached list was loaded for.
  let cachedPath = ''
  let loading: { path: string; generation: number; promise: Promise<void> } | null = null
  let linking: Promise<void> | null = null
  // Everything still on its way to being saved, in order. clear() waits for it.
  let saving: Promise<void> = Promise.resolve()
  let opening: Promise<unknown> = Promise.resolve()

  const saveInTurn = (work: () => Promise<void>) => {
    saving = saving.then(work).catch((e) => console.warn('[chatStore] Could not save conversations:', e))
  }

  // Single commit path for changes to the session meta list: state → IDB
  // meta key → debounced disk snapshot.
  const commitSessions = async (sessions: ChatSessionMeta[]) => {
    setState({ sessions })
    await set('chat:meta', sessions)
    saveInTurn(() => _persistToDisk(getState()))
  }

  // The list as it is now, with one conversation's line brought up to date.
  const withUpdated = (session: ChatSession) => getState().sessions.map((s) => (
    s.id === session.id ? { ...toMeta(session), entryId: session.entryId ?? s.entryId } : s
  ))

  // Patch one or more fields on the full session record, in memory when it is
  // open and in IDB. The open copy is the newest one, so it is what gets
  // written: patching the stored one could undo a message being added.
  // No-op when the session doesn't exist (e.g. already deleted).
  const patchSession = async (id: string, patch: Partial<ChatSession>) => {
    const stored = getState().activeSession?.id === id ? undefined : await get<ChatSession>(`chat:session:${id}`)
    const active = getState().activeSession
    if (active?.id === id) {
      const session = { ...active, ...patch }
      setState({ activeSession: session })
      await set(`chat:session:${id}`, session)
    } else if (stored) {
      await set(`chat:session:${id}`, { ...stored, ...patch })
    }
  }

  const ensureEntriesLoaded = async () => {
    if (!useJournalStore.getState().loaded) await useJournalStore.getState().loadEntries()
  }

  // Give every conversation saved before `entryId` existed its entry, or null.
  // Does nothing until there are entries to look at: "not found" is recorded
  // for good, so it must not be decided against a journal that is still
  // loading. The journal subscription below tries again when they arrive.
  const linkConversations = async () => {
    const started = generation
    const { entries, loaded } = useJournalStore.getState()
    const waiting = getState().sessions.filter((s) => s.entryId === undefined)
    if (!loaded || entries.length === 0 || waiting.length === 0) return

    const links = new Map<string, string | null>()
    for (const { id } of waiting) {
      const session = await get<ChatSession>(`chat:session:${id}`)
      if (session) links.set(id, session.entryId !== undefined ? session.entryId : matchEntry(session, entries)?.id ?? null)
    }
    for (const [id, entryId] of links) {
      if (started !== generation) return
      await patchSession(id, { entryId })
    }
    if (started !== generation || links.size === 0) return
    await commitSessions(getState().sessions.map((s) => (links.has(s.id) ? { ...s, entryId: links.get(s.id) } : s)))
    console.log('[chatStore] Matched', links.size, 'older conversations to the journal')
  }

  const ensureLinked = async () => {
    // A pass already running may have started from an older list.
    if (linking) await linking
    linking ??= linkConversations()
      .catch((e) => console.warn('[chatStore] Could not match conversations to entries:', e))
      .finally(() => { linking = null })
    await linking
  }

  // Deleting an entry deletes its words, so a conversation about it must not
  // keep a copy. The link stays: an entry whose file is put back finds its
  // conversation again, and the conversation its text.
  const forgetMissingEntries = async () => {
    // The companion may not have been opened yet since nopy started.
    if (!getState().loaded) await getState().loadSessionList()
    const started = generation
    const { entries, loaded } = useJournalStore.getState()
    if (!loaded) return
    const present = new Set(entries.map((e) => e.id))
    let forgot = false
    for (const { id, entryId } of getState().sessions) {
      if (!entryId || present.has(entryId)) continue
      const active = getState().activeSession
      const session = active?.id === id ? active : await get<ChatSession>(`chat:session:${id}`)
      if (started !== generation) return
      if (!session?.entryContext && !session?.entryContextRef) continue
      await patchSession(id, { entryContext: null, entryContextRef: null })
      forgot = true
    }
    if (forgot) await commitSessions(getState().sessions)
  }

  useJournalStore.subscribe((now, before) => {
    if (!now.loaded || (now.entries === before.entries && before.loaded)) return
    if (getState().sessions.some((s) => s.entryId === undefined)) void ensureLinked()
    if (!before.loaded) return
    const remaining = new Set(now.entries.map((e) => e.id))
    if (before.entries.some((e) => !remaining.has(e.id))) saveInTurn(forgetMissingEntries)
  })

  // Opening is "look, then create if missing", so two calls must not overlap.
  const inTurn = <T,>(work: () => Promise<T>): Promise<T> => {
    const result = opening.then(work)
    opening = result.catch(() => {})
    return result
  }

  const readSessionList = async (path: string, stale: () => boolean) => {
    // Only possible when a page loaded the list part-way through a journal
    // switch. The cached conversations belong to the journal being left.
    if (cachedPath && cachedPath !== path) await del('chat:meta')

    let metas = await get<ChatSessionMeta[]>('chat:meta') ?? []
    if (metas.length === 0 && path) {
      // IDB empty — try loading from disk
      const diskSessions = await loadChatFromDisk(path)
      for (const session of diskSessions) {
        if (stale()) return
        await set(`chat:session:${session.id}`, session)
      }
      metas = diskSessions.map(toMeta)
      if (stale()) return
      if (metas.length > 0) await set('chat:meta', metas)
    }
    if (stale()) return
    console.log('[chatStore] loadSessionList: loaded', metas.length, 'sessions')
    cachedPath = path
    setState({ sessions: metas, loaded: true })
    await ensureLinked()
  }

  return {
  sessions: [],
  activeSession: null,
  activeSessionId: null,
  loaded: false,

  loadSessionList: () => {
    const path = useSettingsStore.getState().journalPath
    // Pages ask for this from effects, which React can run twice. A second
    // load finishing late would put back a list without newer conversations.
    if (loading && loading.path === path && loading.generation === generation) return loading.promise
    const started = generation
    const stale = () => started !== generation || useSettingsStore.getState().journalPath !== path
    const promise = readSessionList(path, stale).finally(() => {
      if (loading?.promise === promise) loading = null
    })
    loading = { path, generation, promise }
    return promise
  },

  createSession: async (entryContext?: ChatEntryContext) => {
    console.log('[chatStore] createSession: entryContext present', entryContext != null)
    // Adding to a list that has not loaded would save it with only this one in it.
    if (!getState().loaded) await getState().loadSessionList()
    const now = new Date().toISOString()

    const session: ChatSession = {
      id: crypto.randomUUID(),
      title: 'New conversation',
      messages: [],
      summary: null,
      createdAt: now,
      updatedAt: now,
      status: 'active',
      entryId: null,
      entryContext: entryContext ?? null,
      entryContextRef: null,
    }
    if (entryContext) {
      const entries = useJournalStore.getState().entries
      const entry = entryContext.id ? entries.find((e) => e.id === entryContext.id) : matchEntry(session, entries)
      session.entryId = entry?.id ?? entryContext.id ?? null
      session.entryContextRef = entry ? entry.sourceFilename ?? null : `${slugify(entryContext.title, '')}.md`
    }
    await set(`chat:session:${session.id}`, session)
    console.log('[chatStore] createSession: created session', session.id)
    const meta = toMeta(session)
    const sessions = [meta, ...getState().sessions]
    setState({ activeSession: session, activeSessionId: session.id })
    await commitSessions(sessions)
    return session.id
  },

  startConversation: () => inTurn(async () => {
    if (!getState().loaded) await getState().loadSessionList()
    for (const meta of getState().sessions) {
      if (meta.status !== 'active' || meta.messageCount > 0 || meta.entryId) continue
      const session = await get<ChatSession>(`chat:session:${meta.id}`)
      // An older conversation can be about an entry that was never matched.
      if (!session || session.messages.length > 0 || session.entryContext || session.entryContextRef) continue
      await getState().loadSession(meta.id)
      return meta.id
    }
    return getState().createSession()
  }),

  openConversationForEntry: (entry) => inTurn(async () => {
    if (!getState().loaded) await getState().loadSessionList()
    await ensureEntriesLoaded()
    await ensureLinked()
    const existing = conversationForEntry(getState().sessions, entry.id)
    if (existing) {
      await getState().loadSession(existing.id)
      if (getState().activeSessionId === existing.id) {
        await getState().refreshEntryContext(existing.id)
        return { id: existing.id, created: false }
      }
    }
    const current = useJournalStore.getState().entries.find((e) => e.id === entry.id) ?? entry
    return { id: await getState().createSession(contextFromEntry(current)), created: true }
  }),

  loadSession: async (id) => {
    // Already open: the copy in memory is at least as new as the stored one,
    // and may be part-way through a reply.
    if (getState().activeSession?.id === id) return
    const session = await get<ChatSession>(`chat:session:${id}`)
    console.log('[chatStore] loadSession: id', id, '| found', session != null, '| messages', session?.messages.length ?? 0)
    if (session) {
      // The list may have been matched to the journal while this was being read.
      const entryId = session.entryId ?? getState().sessions.find((s) => s.id === id)?.entryId
      setState({ activeSession: { ...session, entryId }, activeSessionId: id })
    }
  },

  addMessage: async (message) => {
    const state = getState()
    if (!state.activeSession) return
    console.log('[chatStore] addMessage: role', message.role, '| content', message.content.length, 'chars | session', state.activeSession.id)
    const updatedSession: ChatSession = {
      ...state.activeSession,
      messages: [...state.activeSession.messages, message],
      updatedAt: new Date().toISOString(),
    }
    setState({ activeSession: updatedSession })
    await set(`chat:session:${updatedSession.id}`, updatedSession)

    // Update meta list
    await commitSessions(withUpdated(updatedSession))
  },

  updateStreamingMessage: (content) => {
    const session = getState().activeSession
    if (!session) return
    const messages = [...session.messages]
    const last = messages[messages.length - 1]
    if (last && last.streaming) {
      messages[messages.length - 1] = { ...last, content }
      setState({ activeSession: { ...session, messages } })
    }
  },

  finalizeStreamingMessage: async (usage?: ChatUsage) => {
    const session = getState().activeSession
    if (!session) return
    console.log('[chatStore] finalizeStreamingMessage: session', session.id, '| total messages', session.messages.length)
    const messages = session.messages.map((m) =>
      m.streaming ? { ...m, streaming: false } : m,
    )
    // Accumulate this turn's billed usage onto the running session total so the
    // header reflects the cost of the whole conversation. When `usage` is
    // absent (error path, or a provider that doesn't report it) the prior
    // total is carried unchanged.
    const prev = session.usage ?? { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }
    const nextUsage: ChatUsage | undefined = usage
      ? {
          inputTokens: prev.inputTokens + usage.inputTokens,
          outputTokens: prev.outputTokens + usage.outputTokens,
          cacheReadTokens: prev.cacheReadTokens + usage.cacheReadTokens,
          cacheWriteTokens: prev.cacheWriteTokens + usage.cacheWriteTokens,
        }
      : session.usage
    const updatedSession: ChatSession = {
      ...session,
      messages,
      usage: nextUsage,
      updatedAt: new Date().toISOString(),
    }
    setState({ activeSession: updatedSession })
    await set(`chat:session:${updatedSession.id}`, updatedSession)

    await commitSessions(withUpdated(updatedSession))
  },

  archiveSession: async (id) => {
    console.log('[chatStore] archiveSession: id', id)
    await patchSession(id, { status: 'archived' })
    const sessions = getState().sessions.map((s) =>
      s.id === id ? { ...s, status: 'archived' as const } : s,
    )
    if (getState().activeSessionId === id) {
      setState({ activeSession: null, activeSessionId: null })
    }
    await commitSessions(sessions)
  },

  deleteSession: async (id) => {
    console.log('[chatStore] deleteSession: id', id)
    await del(`chat:session:${id}`)
    const sessions = getState().sessions.filter((s) => s.id !== id)
    if (getState().activeSessionId === id) {
      setState({ activeSession: null, activeSessionId: null })
    }
    await commitSessions(sessions)
  },

  updateSessionTitle: async (id, title) => {
    await patchSession(id, { title })
    const sessions = getState().sessions.map((s) =>
      s.id === id ? { ...s, title } : s,
    )
    await commitSessions(sessions)
  },

  updateSessionSummary: async (id, summary) => {
    await patchSession(id, { summary })
    const sessions = getState().sessions.map((s) =>
      s.id === id ? { ...s, summary } : s,
    )
    await commitSessions(sessions)
  },

  refreshEntryContext: async (id) => {
    await ensureEntriesLoaded()
    await ensureLinked()
    const active = getState().activeSession
    const session = active?.id === id ? active : await get<ChatSession>(`chat:session:${id}`)
    if (!session) return

    const { entryId, entryContext, entryContextRef } = session
    const entry = entryId ? useJournalStore.getState().entries.find((e) => e.id === entryId) : undefined
    if (entry) {
      const next = contextFromEntry(entry)
      const ref = entry.sourceFilename ?? entryContextRef ?? null
      const same = !!entryContext && entryContext.id === next.id && entryContext.title === next.title
        && entryContext.content === next.content && entryContext.date === next.date
      if (same && ref === entryContextRef) return
      await patchSession(id, { entryContext: next, entryContextRef: ref })
      return
    }

    // It was about an entry the journal no longer has.
    if (entryId) {
      if (entryContext || entryContextRef) await patchSession(id, { entryContext: null, entryContextRef: null })
      return
    }

    // It was never matched to an entry. Keep the copy; without one, read the file.
    const journalPath = useSettingsStore.getState().journalPath
    if (entryContext || !entryContextRef || !journalPath) return
    const fromFile = await hydrateEntryContext(entryContextRef, journalPath)
    if (fromFile) await patchSession(id, { entryContext: fromFile })
  },

  clear: async () => {
    // Finish the saves under way first: once the records below are gone they
    // would write a shorter file over the journal being left. One can queue
    // another, so wait until none is left.
    if (linking) await linking
    for (let last: Promise<void> | null = null; last !== saving;) {
      last = saving
      await last
    }
    try {
      await flushChatSave()
    } catch (e) {
      console.warn('[chatStore] Could not save conversations before clearing:', e)
    }
    generation++
    cachedPath = ''
    usePendingEntryStore.getState().setPendingEntry(null)
    const meta = await get<ChatSessionMeta[]>('chat:meta')
    if (meta) {
      for (const s of meta) await del(`chat:session:${s.id}`)
    }
    await del('chat:meta')
    setState({ sessions: [], activeSession: null, activeSessionId: null, loaded: false })
    console.log('[chatStore] Cleared all chat data from IDB')
  },
  }
})
