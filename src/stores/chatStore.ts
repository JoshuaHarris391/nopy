import { create } from 'zustand'
import { get, set, del } from 'idb-keyval'
import type { ChatSession, ChatSessionMeta, ChatMessage, ChatEntryContext, ChatUsage, LastSaid } from '../types/chat'
import type { JournalEntry } from '../types/journal'
import { scheduleChatSave, flushChatSave, loadChatFromDisk, hydrateEntryContext } from '../services/chatPersistence'
import { registerSaver, saveBeforeWindowCloses } from '../services/pendingSaves'
import { contextFromEntry, conversationForEntry, currentEntryContext, matchEntry } from '../services/conversationLinks'
import { useSettingsStore } from './settingsStore'
import { useJournalStore } from './journalStore'
import { usePendingEntryStore } from './pendingEntryStore'
import { slugify } from '../services/fs'
import { lastSaid } from '../services/lastSaid'
import { nameFromConversation } from '../services/conversationNames'
import { isOnlyTags } from '../utils/conversationTitle'

/**
 * A reply on its way into a conversation. Whoever sends the request gets this
 * from startReply() and hands it back with each piece, so the words go where
 * the question was asked, whatever is open by then.
 */
export interface Reply {
  sessionId: string
  messageId: string
  /** Aborted when the reply is stopped. Nothing may be sent after that. */
  signal: AbortSignal
}

/** What a conversation is called until the writer or the companion names it. */
export const UNNAMED = 'New conversation'

/** True when the last thing the writer said got no answer, or only part of one, and none is arriving. */
export function needsReply(session: ChatSession): boolean {
  const last = session.messages[session.messages.length - 1]
  if (!last || last.streaming) return false
  return last.role === 'user' || !!last.unfinished || !last.content.trim()
}

/** Stands for a conversation that does not exist yet in `drafts`: the words in the box that starts one. */
export const NEW_CONVERSATION = 'new'

/**
 * How often a reply is saved while it arrives, in case nopy ends before it
 * does. Longer than the wait before a disk save, which would otherwise be put
 * off again and again.
 */
const SAVE_ARRIVING_MS = 5000

interface ChatState {
  sessions: ChatSessionMeta[]
  activeSession: ChatSession | null
  activeSessionId: string | null
  loaded: boolean
  /** The conversation on the page, or null while the writer is somewhere else. */
  visibleSessionId: string | null
  setVisibleSession: (id: string | null) => void
  /**
   * Words written but not sent, by conversation or under NEW_CONVERSATION, so
   * they are never sent in another one. Kept until nopy closes, and not saved.
   */
  drafts: Record<string, string>
  setDraft: (sessionId: string, text: string) => void

  loadSessionList: () => Promise<void>
  createSession: (entryContext?: ChatEntryContext) => Promise<string>
  /** For words that start a conversation: open an empty one if there is one, otherwise create one. */
  startConversation: () => Promise<string>
  /**
   * Open the conversation about an entry, creating it if there is none. Safe to
   * call twice at once: only the call that made it gets `created: true`, and
   * that caller sends the first message.
   */
  openConversationForEntry: (entry: JournalEntry) => Promise<{ id: string; created: boolean }>
  loadSession: (id: string) => Promise<void>
  /** A conversation as it is now, open or not. */
  getSession: (id: string) => Promise<ChatSession | null>
  /**
   * Add the writer's message and an empty reply to fill. Null in private mode,
   * and when the conversation already has a reply arriving. The store owns the
   * reply from here: leaving the page or the conversation does not stop it.
   *
   * Without a question, try the last one again: the empty reply takes the place
   * of the one that failed or was stopped. Null when there is nothing to retry.
   */
  startReply: (sessionId: string, question?: ChatMessage) => Reply | null
  /** Everything that has arrived so far. Runs many times a second, so it changes memory only. */
  updateStreamingMessage: (reply: Reply, content: string) => void
  finalizeStreamingMessage: (reply: Reply, usage?: ChatUsage) => Promise<void>
  /** The request failed. What had arrived is kept, with the error beside it. */
  failReply: (reply: Reply, error: string) => Promise<void>
  /**
   * Any other request about a conversation, such as for its title. The signal
   * is aborted when the conversation's reply would be, and from the start in
   * private mode. Call `done` at the end.
   */
  startRequest: (sessionId: string) => { signal: AbortSignal; done: () => void }
  archiveSession: (id: string) => Promise<void>
  deleteSession: (id: string) => Promise<void>
  /** The writer names a conversation. */
  updateSessionTitle: (id: string, title: string) => Promise<void>
  /** A generated name. Ignored when the conversation has one, however late this arrives. */
  suggestSessionTitle: (id: string, title: string) => Promise<void>
  updateSessionSummary: (id: string, summary: string) => Promise<void>
  /** Bring a conversation's copy of its entry up to date with the journal. */
  refreshEntryContext: (id: string) => Promise<void>
  clear: () => Promise<void>
}

function toMeta(session: ChatSession): ChatSessionMeta {
  return {
    id: session.id,
    title: session.title,
    summary: session.summary,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    status: session.status,
    entryId: session.entryId,
    messageCount: session.messages.length,
    lastSaid: lastSaid(session),
  }
}

/** Accumulate one reply's billed usage. A provider that reports none leaves the total as it was. */
function addUsage(total: ChatUsage | undefined, usage: ChatUsage | undefined): ChatUsage | undefined {
  if (!usage) return total
  return {
    inputTokens: (total?.inputTokens ?? 0) + usage.inputTokens,
    outputTokens: (total?.outputTokens ?? 0) + usage.outputTokens,
    cacheReadTokens: (total?.cacheReadTokens ?? 0) + usage.cacheReadTokens,
    cacheWriteTokens: (total?.cacheWriteTokens ?? 0) + usage.cacheWriteTokens,
  }
}

/** A reply that ended early: what had arrived, marked, or nothing when no word had. */
function endedEarly(message: ChatMessage): ChatMessage[] {
  return message.content.trim() ? [{ ...message, streaming: false, unfinished: 'stopped' }] : []
}

function withoutLastReply(messages: ChatMessage[]): ChatMessage[] {
  return messages[messages.length - 1]?.role === 'assistant' ? messages.slice(0, -1) : messages
}

interface ArrivingReply extends Reply {
  controller: AbortController
  text: string
  /** False once it has ended, though its last words may still be on their way to storage. */
  arriving: boolean
  saveTimer: ReturnType<typeof setTimeout> | null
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
  // Reading a stored conversation, changing it and storing it again must not
  // overlap with another such change, or with opening it. These run in turn.
  let writing: Promise<unknown> = Promise.resolve()
  // Replies by conversation, one at a time in each, and every other request.
  const replies = new Map<string, ArrivingReply>()
  const requests = new Set<{ sessionId: string; controller: AbortController }>()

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

  const inWriteTurn = <T,>(work: () => Promise<T>): Promise<T> => {
    const result = writing.then(work)
    writing = result.catch(() => {})
    return result
  }

  // Change a conversation, in memory when it is open and in IDB. The open copy
  // is the newest one, so it changes at once and is what gets written:
  // changing the stored one could undo a message being added. Returns null
  // when the session doesn't exist (e.g. already deleted).
  const changeSession = (id: string, change: (session: ChatSession) => ChatSession): Promise<ChatSession | null> => {
    const started = generation
    const changeOpen = () => {
      const active = getState().activeSession
      if (active?.id !== id) return null
      const session = change(active)
      setState({ activeSession: session })
      return session
    }
    const changed = changeOpen()
    return inWriteTurn(async () => {
      if (started !== generation) return null
      // It may have been opened while this waited its turn.
      let session = changed ?? changeOpen()
      if (!session) {
        const stored = await get<ChatSession>(`chat:session:${id}`)
        if (!stored || started !== generation) return null
        session = change(stored)
      }
      await set(`chat:session:${id}`, session)
      return session
    })
  }

  const patchSession = (id: string, patch: Partial<ChatSession>) =>
    changeSession(id, (session) => ({ ...session, ...patch }))

  // Change a conversation and its line in the list. clear() waits for it.
  const saveSession = (id: string, change: (session: ChatSession) => ChatSession): Promise<void> => {
    const work = changeSession(id, change).then(async (session) => {
      if (session) await commitSessions(withUpdated(session))
    })
    saving = Promise.all([saving, work.catch(() => {})]).then(() => {})
    return work
  }

  const withArrived = (session: ChatSession, reply: ArrivingReply): ChatSession => ({
    ...session,
    messages: session.messages.map((m) => (m.id === reply.messageId ? { ...m, content: reply.text } : m)),
  })

  const saveArrived = (reply: ArrivingReply) =>
    saveSession(reply.sessionId, (session) => withArrived(session, reply))
      .catch((e) => console.warn('[chatStore] Could not save a reply in progress:', e))

  const endReply = (reply: ArrivingReply, ending: { stopped?: boolean; error?: string; usage?: ChatUsage }): Promise<void> => {
    reply.arriving = false
    if (reply.saveTimer) clearTimeout(reply.saveTimer)
    return saveSession(reply.sessionId, (session) => ({
      ...session,
      messages: withArrived(session, reply).messages.flatMap((m) => {
        if (m.id !== reply.messageId) return [m]
        if (ending.stopped) return endedEarly(m)
        if (ending.error) return [{ ...m, streaming: false, unfinished: 'failed', error: ending.error }]
        return m.content.trim() ? [{ ...m, streaming: false }] : []
      }),
      usage: addUsage(session.usage, ending.usage),
      updatedAt: new Date().toISOString(),
    })).finally(() => {
      // Only now: until it is stored, opening the conversation needs to know
      // that this reply was not abandoned.
      if (replies.get(reply.sessionId) === reply) replies.delete(reply.sessionId)
    })
  }

  // Cancel everything on its way for one conversation, or for all of them.
  // What had arrived is kept, unless the conversation is going away.
  const stopRequests = ({ sessionId, keep }: { sessionId?: string; keep: boolean }) => {
    for (const request of requests) {
      if (sessionId && request.sessionId !== sessionId) continue
      requests.delete(request)
      request.controller.abort()
    }
    for (const reply of [...replies.values()]) {
      if (!reply.arriving || (sessionId && reply.sessionId !== sessionId)) continue
      if (keep) {
        endReply(reply, { stopped: true }).catch((e) => console.warn('[chatStore] Could not save a stopped reply:', e))
      } else {
        reply.arriving = false
        if (reply.saveTimer) clearTimeout(reply.saveTimer)
        replies.delete(reply.sessionId)
      }
      reply.controller.abort()
    }
  }

  // Private mode promises that nothing more is sent. The page that asked may
  // be gone, and the switch can be flipped from anywhere, so watch the setting.
  // An entry waiting for a provider would be sent later, so it is let go too.
  useSettingsStore.subscribe((s) => {
    if (!s.privateMode) return
    stopRequests({ keep: true })
    if (usePendingEntryStore.getState().pendingEntryId) usePendingEntryStore.getState().setPendingEntry(null)
  })

  // Nobody is going to finish a reply that was arriving when nopy last closed.
  const withoutAbandoned = (session: ChatSession): ChatSession => {
    const arriving = replies.get(session.id)?.messageId
    const abandoned = (m: ChatMessage) => !!m.streaming && m.id !== arriving
    if (!session.messages.some(abandoned)) return session
    return { ...session, messages: session.messages.flatMap((m) => (abandoned(m) ? endedEarly(m) : [m])) }
  }

  // Wait for the saves under way. One can queue another, so until none is left.
  const finishSaving = async () => {
    if (linking) await linking
    for (let last: Promise<void> | null = null; last !== saving;) {
      last = saving
      await last
    }
    try {
      await flushChatSave()
    } catch (e) {
      console.warn('[chatStore] Could not save conversations:', e)
    }
  }

  // Closing nopy ends a reply without a chance to finish it.
  registerSaver(async () => {
    for (const reply of replies.values()) if (reply.arriving) void saveArrived(reply)
    await finishSaving()
  })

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

  // nopy used to save whatever a model answered as a name, even "<title>". Give
  // those conversations a real one. Returns the names by conversation, and
  // nothing in a journal where every name is fine.
  const replaceEmptyNames = async (metas: ChatSessionMeta[], stale: () => boolean) => {
    const names = new Map<string, string>()
    for (const { id, title } of metas) {
      if (!isOnlyTags(title)) continue
      const session = await get<ChatSession>(`chat:session:${id}`)
      if (stale()) break
      if (!session || session.namedByWriter) continue
      const name = isOnlyTags(session.title)
        ? nameFromConversation(session, useJournalStore.getState().entries) ?? UNNAMED
        : session.title // replaced before, but nopy closed before the list was saved
      if (name !== session.title) await patchSession(id, { title: name })
      names.set(id, name)
    }
    return names
  }

  // A list saved by v0.11.2 or before does not say what the writer last said.
  // Read it from those conversations, once. One that changes meanwhile gets a
  // newer line from its own change, so only lines that are still missing are filled.
  const fillLastSaid = async (stale: () => boolean) => {
    const found = new Map<string, LastSaid | null>()
    for (const { id, lastSaid: known } of getState().sessions) {
      if (known !== undefined) continue
      const session = await get<ChatSession>(`chat:session:${id}`)
      if (stale()) return
      found.set(id, session ? lastSaid(session) : null)
    }
    if (found.size === 0) return
    setState({ sessions: getState().sessions.map((s) => (s.lastSaid === undefined && found.has(s.id) ? { ...s, lastSaid: found.get(s.id) } : s)) })
    // Only the list: the conversations have not changed, so neither has their file.
    saveInTurn(async () => { if (!stale()) await set('chat:meta', getState().sessions) })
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
    const names = await replaceEmptyNames(metas, stale)
    if (stale()) return
    cachedPath = path
    setState({ sessions: metas.map((s) => (names.has(s.id) ? { ...s, title: names.get(s.id)! } : s)), loaded: true })
    // Through `saving`, so that a change of journal waits for it.
    if (names.size > 0) saveInTurn(async () => {
      await set('chat:meta', getState().sessions)
      await _persistToDisk(getState())
    })
    void fillLastSaid(stale).catch((e) => console.warn('[chatStore] Could not read what was last said:', e))
    await ensureLinked()
  }

  return {
  sessions: [],
  activeSession: null,
  activeSessionId: null,
  loaded: false,
  drafts: {},
  visibleSessionId: null,
  setVisibleSession: (id) => setState({ visibleSessionId: id }),

  setDraft: (sessionId, text) => {
    const drafts = { ...getState().drafts }
    if (text) drafts[sessionId] = text
    else delete drafts[sessionId]
    setState({ drafts })
  },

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
      title: UNNAMED,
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

  loadSession: (id) => {
    const started = generation
    return inWriteTurn(async () => {
      // Already open: the copy in memory is at least as new as the stored one,
      // and may be part-way through a reply.
      if (getState().activeSession?.id === id || started !== generation) return
      const stored = await get<ChatSession>(`chat:session:${id}`)
      console.log('[chatStore] loadSession: id', id, '| found', stored != null, '| messages', stored?.messages.length ?? 0)
      if (!stored || started !== generation) return
      const usable = withoutAbandoned(stored)
      const reply = replies.get(id)
      // The list may have been matched to the journal while this was being read.
      const entryId = stored.entryId ?? getState().sessions.find((s) => s.id === id)?.entryId
      const session = { ...(reply ? withArrived(usable, reply) : usable), entryId }
      setState({ activeSession: session, activeSessionId: id })
      if (usable !== stored) {
        await set(`chat:session:${id}`, session)
        await commitSessions(withUpdated(session))
      }
    })
  },

  getSession: async (id) => {
    const active = getState().activeSession
    if (active?.id === id) return active
    return await inWriteTurn(() => get<ChatSession>(`chat:session:${id}`)) ?? null
  },

  startReply: (sessionId, question) => {
    if (useSettingsStore.getState().privateMode || replies.get(sessionId)?.arriving) return null
    const open = getState().activeSession
    // Only the open conversation can be tried again: the button is in it.
    if (!question && !(open?.id === sessionId && needsReply(open))) return null
    const controller = new AbortController()
    const reply: ArrivingReply = {
      sessionId, messageId: crypto.randomUUID(), signal: controller.signal, controller,
      text: '', arriving: true, saveTimer: null,
    }
    replies.set(sessionId, reply)
    console.log('[chatStore] startReply: session', sessionId)
    // Closing nopy has to save what has arrived, even if no entry was opened.
    saveBeforeWindowCloses()
    const now = new Date().toISOString()
    saveSession(sessionId, (session) => ({
      ...session,
      // An empty conversation can have been made long before anything is said in it.
      createdAt: session.messages.length > 0 ? session.createdAt : now,
      messages: [
        ...(question ? [...session.messages, question] : withoutLastReply(session.messages)),
        { id: reply.messageId, role: 'assistant', content: '', timestamp: now, streaming: true },
      ],
      updatedAt: now,
    })).catch((e) => console.warn('[chatStore] Could not save a message:', e))
    return reply
  },

  updateStreamingMessage: ({ sessionId, messageId }, content) => {
    const reply = replies.get(sessionId)
    if (reply?.messageId !== messageId || !reply.arriving) return
    reply.text = content
    const session = getState().activeSession
    if (session?.id === sessionId) setState({ activeSession: withArrived(session, reply) })
    reply.saveTimer ??= setTimeout(() => {
      reply.saveTimer = null
      if (reply.arriving) void saveArrived(reply)
    }, SAVE_ARRIVING_MS)
  },

  finalizeStreamingMessage: async ({ sessionId, messageId }, usage) => {
    const reply = replies.get(sessionId)
    if (reply?.messageId !== messageId || !reply.arriving) return
    console.log('[chatStore] finalizeStreamingMessage: session', sessionId, '|', reply.text.length, 'chars')
    await endReply(reply, { usage })
  },

  failReply: async ({ sessionId, messageId }, error) => {
    const reply = replies.get(sessionId)
    if (reply?.messageId !== messageId || !reply.arriving) return
    await endReply(reply, { error })
  },

  startRequest: (sessionId) => {
    const request = { sessionId, controller: new AbortController() }
    if (useSettingsStore.getState().privateMode) request.controller.abort()
    requests.add(request)
    return { signal: request.controller.signal, done: () => { requests.delete(request) } }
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
    stopRequests({ sessionId: id, keep: false })
    // Closed before it is deleted, so that nothing still under way for the
    // open copy can write it back.
    if (getState().activeSessionId === id) {
      setState({ activeSession: null, activeSessionId: null })
    }
    await inWriteTurn(() => del(`chat:session:${id}`))
    getState().setDraft(id, '')
    await commitSessions(getState().sessions.filter((s) => s.id !== id))
  },

  updateSessionTitle: async (id, title) => {
    await patchSession(id, { title, namedByWriter: true })
    const sessions = getState().sessions.map((s) =>
      s.id === id ? { ...s, title } : s,
    )
    await commitSessions(sessions)
  },

  suggestSessionTitle: (id, title) =>
    saveSession(id, (session) => (session.title === UNNAMED ? { ...session, title } : session)),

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

    const { context, ref, readFile } = currentEntryContext(session, useJournalStore.getState().entries)
    if (!readFile) {
      if (context === (session.entryContext ?? null) && ref === (session.entryContextRef ?? null)) return
      await patchSession(id, { entryContext: context, entryContextRef: ref })
      return
    }
    const journalPath = useSettingsStore.getState().journalPath
    if (!ref || !journalPath) return
    const fromFile = await hydrateEntryContext(ref, journalPath)
    if (fromFile) await patchSession(id, { entryContext: fromFile })
  },

  clear: async () => {
    // Stop replies rather than wait for them: a provider can take minutes.
    stopRequests({ keep: true })
    // Finish the saves under way first: once the records below are gone they
    // would write a shorter file over the journal being left.
    await finishSaving()
    generation++
    // Anything asked while that was going on belongs to the journal being left.
    stopRequests({ keep: false })
    await writing
    cachedPath = ''
    usePendingEntryStore.getState().setPendingEntry(null)
    const meta = await get<ChatSessionMeta[]>('chat:meta')
    if (meta) {
      for (const s of meta) await del(`chat:session:${s.id}`)
    }
    await del('chat:meta')
    setState({ sessions: [], activeSession: null, activeSessionId: null, loaded: false, drafts: {} })
    console.log('[chatStore] Cleared all chat data from IDB')
  },
  }
})
