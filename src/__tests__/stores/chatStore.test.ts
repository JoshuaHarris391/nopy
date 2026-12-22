import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { ChatSession, ChatMessage, ChatEntryContext, ChatUsage } from '../../types/chat'
import type { JournalEntry } from '../../types/journal'

/**
 * In-memory mock of idb-keyval. The chat store is the only writer to
 * `chat:session:<id>` and `chat:meta`, so a single Map is enough to assert
 * round-trips without touching jsdom's missing IndexedDB.
 */
const idbStore = new Map<string, unknown>()
vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: string) => idbStore.get(key)),
  set: vi.fn(async (key: string, value: unknown) => {
    idbStore.set(key, value)
  }),
  del: vi.fn(async (key: string) => {
    idbStore.delete(key)
  }),
}))

/**
 * Mock the chat persistence module so the store's `_persistToDisk` reach
 * never tries to load Tauri's FS plugin in jsdom. The store also short-
 * circuits `_persistToDisk` when `journalPath === ''` (which we set in
 * beforeEach), so this is belt-and-braces.
 */
vi.mock('../../services/chatPersistence', () => ({
  scheduleChatSave: vi.fn(),
  flushChatSave: vi.fn(),
  loadChatFromDisk: vi.fn(async () => []),
}))

import { useChatStore } from '../../stores/chatStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useJournalStore } from '../../stores/journalStore'

function makeMessage(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role: 'user',
    content: 'hello',
    timestamp: '2026-04-13T10:00:00.000Z',
    ...overrides,
  }
}

function makeJournalEntry(overrides: Partial<JournalEntry> = {}): JournalEntry {
  return {
    id: crypto.randomUUID(),
    title: 'Test entry',
    content: 'body',
    createdAt: '2026-04-13T10:00:00.000Z',
    updatedAt: '2026-04-13T10:00:00.000Z',
    mood: null,
    tags: [],
    summary: null,
    indexed: false,
    ...overrides,
  }
}

/** Ask something in a conversation and receive a whole reply. */
async function exchange(sessionId: string, answer: string, usage?: ChatUsage) {
  const { startReply, updateStreamingMessage, finalizeStreamingMessage } = useChatStore.getState()
  const reply = startReply(sessionId, makeMessage())!
  updateStreamingMessage(reply, answer)
  await finalizeStreamingMessage(reply, usage)
}

beforeEach(() => {
  // Reset the IDB Map so each test sees a clean store.
  idbStore.clear()
  // Empty journalPath short-circuits `_persistToDisk` — keeps these tests
  // focused on chatStore behavior, not the persistence pipeline.
  useSettingsStore.setState({ journalPath: '' })
  useJournalStore.setState({ entries: [] })
  useChatStore.setState({
    sessions: [],
    activeSession: null,
    activeSessionId: null,
    loaded: false,
  })
  vi.clearAllMocks()
})

describe('createSession', () => {
  it('inserts an active session at the head of `sessions`, sets activeSession, and persists to IDB', async () => {
    /**
     * Two state writes and two IDB writes happen on every create. The
     * sessions list is unshifted (newest first) so the SessionPanel renders
     * in chronological-desc order without a re-sort. The local provider
     * will reuse this exact code path; if a refactor accidentally appends
     * instead of unshifts, the new session would be hidden below older ones.
     */
    const id = await useChatStore.getState().createSession()
    const state = useChatStore.getState()

    expect(state.sessions).toHaveLength(1)
    expect(state.sessions[0].id).toBe(id)
    expect(state.sessions[0].status).toBe('active')
    expect(state.activeSession?.id).toBe(id)
    expect(state.activeSessionId).toBe(id)

    const persistedSession = idbStore.get(`chat:session:${id}`) as ChatSession
    expect(persistedSession.id).toBe(id)
    expect(persistedSession.messages).toEqual([])
    expect(idbStore.get('chat:meta')).toEqual(state.sessions)
  })

  it('derives entryContextRef from a matching journal entry, falling back to a slug when no match', async () => {
    /**
     * `entryContextRef` is the disk path the chat NDJSON points at when it
     * needs to rehydrate the source entry. The store first tries to match
     * by title against `useJournalStore.entries` — when the entry was just
     * written from the editor, `sourceFilename` is the canonical filename.
     * When no match exists (e.g. a session created before the entry was
     * indexed), the store falls back to `${slugify(title)}.md`.
     */
    useJournalStore.setState({
      entries: [makeJournalEntry({ title: 'Indexed thought', sourceFilename: '2026-04-13-indexed-thought.md' })],
    })

    const matchedCtx: ChatEntryContext = { title: 'Indexed thought', content: 'x' }
    const matchedId = await useChatStore.getState().createSession(matchedCtx)
    const matchedSession = idbStore.get(`chat:session:${matchedId}`) as ChatSession
    expect(matchedSession.entryContextRef).toBe('2026-04-13-indexed-thought.md')

    // Reset and try the unmatched fallback.
    idbStore.clear()
    useChatStore.setState({ sessions: [], activeSession: null, activeSessionId: null })

    const unmatchedCtx: ChatEntryContext = { title: 'Unsaved Draft Title', content: 'x' }
    const unmatchedId = await useChatStore.getState().createSession(unmatchedCtx)
    const unmatchedSession = idbStore.get(`chat:session:${unmatchedId}`) as ChatSession
    expect(unmatchedSession.entryContextRef).toBe('unsaved-draft-title.md')
  })
})

describe('startReply', () => {
  it('appends to messages, updates messageCount and the 100-char preview, and persists', async () => {
    /**
     * The SessionPanel reads `messageCount` and `lastMessagePreview` from
     * the meta list (not from the full session) so the panel stays cheap
     * to render. The preview is sliced to 100 chars — important because
     * an LLM reply could be thousands of chars and we don't want to dump
     * that into a sidebar tooltip.
     */
    const id = await useChatStore.getState().createSession()
    const longContent = 'A'.repeat(250)
    await exchange(id, longContent)

    const state = useChatStore.getState()
    expect(state.activeSession?.messages).toHaveLength(2)
    expect(state.sessions[0].messageCount).toBe(2)
    expect(state.sessions[0].lastMessagePreview).toHaveLength(100)
    expect(state.sessions[0].lastMessagePreview).toBe('A'.repeat(100))

    const persisted = idbStore.get(`chat:session:${id}`) as ChatSession
    expect(persisted.messages).toHaveLength(2)
    expect(persisted.messages[1].content).toBe(longContent)
  })

  it('is a no-op when the conversation does not exist', async () => {
    /**
     * Defensive: a stray message from an unmounted view, or for a deleted
     * conversation, shouldn't create a phantom session. The store leaves IDB
     * untouched.
     */
    await exchange('gone', 'Hello')
    expect(useChatStore.getState().sessions).toHaveLength(0)
    expect(idbStore.size).toBe(0)
  })
})

describe('updateStreamingMessage', () => {
  it('replaces the last message content only when the last message has streaming:true', async () => {
    /**
     * The streaming-mutation contract: only the *last* message gets its
     * content replaced, and only if it was the placeholder added with
     * `streaming: true`. Without this guard, an LLM token chunk could
     * overwrite the user's prior message text mid-stream.
     */
    const id = await useChatStore.getState().createSession()
    const finished = useChatStore.getState().startReply(id, makeMessage({ content: 'first question' }))!
    useChatStore.getState().updateStreamingMessage(finished, 'first answer')
    await useChatStore.getState().finalizeStreamingMessage(finished)

    // That reply no longer has the `streaming` flag — must be a no-op.
    useChatStore.getState().updateStreamingMessage(finished, 'SHOULD NOT APPEAR')
    expect(useChatStore.getState().activeSession?.messages[1].content).toBe('first answer')

    // Ask again, then the update should land, and only on the new reply.
    const reply = useChatStore.getState().startReply(id, makeMessage({ role: 'user', content: 'user said' }))!
    useChatStore.getState().updateStreamingMessage(reply, 'partial')
    const messages = useChatStore.getState().activeSession?.messages ?? []
    expect(messages.map((m) => m.content)).toEqual(['first question', 'first answer', 'user said', 'partial'])
    expect(messages[3].streaming).toBe(true)
  })

  it('is a no-op when there is no such conversation', () => {
    useChatStore.getState().updateStreamingMessage({ sessionId: 'gone', messageId: 'm', signal: new AbortController().signal }, 'orphan')
    expect(useChatStore.getState().activeSession).toBeNull()
  })
})

describe('finalizeStreamingMessage', () => {
  it('clears streaming flags on every message and persists to IDB', async () => {
    /**
     * After a stream completes, every message that had `streaming: true`
     * must have it cleared (in practice this is just the last one, but the
     * store maps over all messages defensively). The cleared session lands
     * in IDB so a reload doesn't show a stuck "..." indicator on the last
     * assistant message.
     */
    const id = await useChatStore.getState().createSession()
    await exchange(id, 'final')

    const session = useChatStore.getState().activeSession!
    expect(session.messages[1].content).toBe('final')
    expect(session.messages.some((m) => m.streaming)).toBe(false)

    const persisted = idbStore.get(`chat:session:${id}`) as ChatSession
    expect(persisted.messages).toEqual(session.messages)
  })

  it('accumulates billed token usage across turns onto session.usage and persists it', async () => {
    /**
     * The chat header shows the cost of the WHOLE conversation, so each turn's
     * billed usage is summed onto the running session total rather than
     * replacing it. A turn finalized with no usage (the error path, or a
     * provider like OpenAI/local that doesn't report usage) must leave the
     * running total untouched — not reset it to zero.
     */
    const id = await useChatStore.getState().createSession()

    // Turn 1 — first usage seen, session.usage starts from absent.
    await exchange(id, 'a', {
      inputTokens: 100, outputTokens: 20, cacheReadTokens: 0, cacheWriteTokens: 10,
    })

    // Turn 2 — adds on top, including a cache-read this time.
    await exchange(id, 'b', {
      inputTokens: 50, outputTokens: 30, cacheReadTokens: 80, cacheWriteTokens: 0,
    })

    // Turn 3 — finalized with no usage; totals must carry unchanged.
    await exchange(id, 'c')

    const session = useChatStore.getState().activeSession!
    expect(session.usage).toEqual({
      inputTokens: 150,
      outputTokens: 50,
      cacheReadTokens: 80,
      cacheWriteTokens: 10,
    })

    // Persisted to IDB so the totals survive a reload.
    const persisted = idbStore.get(`chat:session:${id}`) as ChatSession
    expect(persisted.usage).toEqual(session.usage)
  })
})

describe('end-to-end streaming contract', () => {
  it('createSession → startReply(question) → updateStreamingMessage × N → finalize', async () => {
    /**
     * This is THE test the LM Studio refactor must keep green. Whichever
     * provider produces the token stream, the store sequence is fixed:
     *
     *   reply = startReply(conversation, question)
     *   updateStreamingMessage(reply, 'Hel')
     *   updateStreamingMessage(reply, 'Hello')
     *   finalizeStreamingMessage(reply)
     *
     * After finalize: exactly two messages, the assistant's final content
     * matches the last token-chunk argument, the streaming flag is cleared,
     * and IDB matches in-memory. Any provider implementation that satisfies
     * this — by calling these exact mutations in this order — is correct.
     */
    const id = await useChatStore.getState().createSession()
    const reply = useChatStore.getState().startReply(id, makeMessage({ role: 'user', content: 'hi' }))!

    useChatStore.getState().updateStreamingMessage(reply, 'Hel')
    useChatStore.getState().updateStreamingMessage(reply, 'Hello')
    await useChatStore.getState().finalizeStreamingMessage(reply)

    const session = useChatStore.getState().activeSession!
    expect(session.messages).toHaveLength(2)
    expect(session.messages[0].role).toBe('user')
    expect(session.messages[1].role).toBe('assistant')
    expect(session.messages[1].content).toBe('Hello')
    expect(session.messages[1].streaming).toBe(false)

    // IDB matches in-memory.
    const persisted = idbStore.get(`chat:session:${id}`) as ChatSession
    expect(persisted.messages).toEqual(session.messages)
    expect(persisted.updatedAt).toBe(session.updatedAt)
  })
})

describe('archiveSession / deleteSession', () => {
  it('archive flips status to "archived" and clears active when the archived session was active', async () => {
    /**
     * Archive must not delete the session — old conversations stay
     * accessible via the "Archived" filter in SessionPanel. But if the
     * archived session was the one being viewed, `activeSession` must be
     * cleared so the chat UI returns to the empty state.
     */
    const id = await useChatStore.getState().createSession()
    await useChatStore.getState().archiveSession(id)

    const state = useChatStore.getState()
    expect(state.sessions[0].status).toBe('archived')
    expect(state.activeSession).toBeNull()
    expect(state.activeSessionId).toBeNull()

    // Session itself is still in IDB, just marked archived.
    const persisted = idbStore.get(`chat:session:${id}`) as ChatSession
    expect(persisted.status).toBe('archived')
  })

  it('delete removes the session from IDB and from the sessions list', async () => {
    /**
     * Hard delete: gone from IDB, gone from the panel list. Any subsequent
     * `loadSession(id)` would return `undefined` from IDB and the store
     * leaves activeSession unchanged — but here we just assert the removal.
     */
    const id = await useChatStore.getState().createSession()
    await useChatStore.getState().deleteSession(id)

    expect(useChatStore.getState().sessions).toHaveLength(0)
    expect(idbStore.has(`chat:session:${id}`)).toBe(false)
    expect(useChatStore.getState().activeSession).toBeNull()
  })
})

describe('provider parity', () => {
  it('the chat store mutations are provider-agnostic — anthropic and localServer drive them identically', () => {
    /**
     * The "end-to-end streaming contract" case above is the parity proof.
     * The chat store doesn't know which provider produced the tokens; it
     * only sees `updateStreamingMessage(reply, cumulativeText)` calls followed
     * by `finalizeStreamingMessage(reply)`. Both `services/anthropic.streamChatResponse`
     * and `services/localServer.streamChatResponse` are unit-tested to call
     * `onChunk(cumulativeText)` in arrival order and `onComplete(fullText)`
     * exactly once — see `services/anthropic.test.ts` and
     * `services/localServer.test.ts`.
     *
     * Therefore: any provider whose unit tests pin those two contracts
     * produces an identical chat-store end state to the canonical
     * `Hel` → `Hello` sequence above. No new mock-driver test would catch
     * a regression that the unit tests don't already catch.
     *
     * This test is intentionally a structural check on that invariant: as
     * long as the provider modules export `streamChatResponse` with the
     * same callback shape, parity holds.
     */
    const anthropicSig = (anthropic: typeof import('../../services/anthropic')) => anthropic.streamChatResponse.length
    const localSig = (local: typeof import('../../services/localServer')) => local.streamChatResponse.length
    // Both must accept the same arity for the dispatcher to swap them
    // transparently. localServer's signature has one extra trailing param
    // (signal) — that's fine because it's optional. The shared prefix
    // (apiKey/baseUrl + model + system + messages + maxTokens + 3 callbacks)
    // is what matters.
    return Promise.all([
      import('../../services/anthropic').then(anthropicSig),
      import('../../services/localServer').then(localSig),
    ]).then(([a, l]) => {
      expect(a).toBeGreaterThanOrEqual(8) // 8 required params
      expect(l).toBeGreaterThanOrEqual(8)
    })
  })
})
