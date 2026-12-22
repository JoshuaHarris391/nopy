import { hasFileSystem, parseMarkdown, extractDateFromFilename } from './fs'
import type { ChatSession, ChatMessage, ChatEntryContext } from '../types/chat'

/**
 * Lines of a chat.ndjson that could not be read, by journal. Every save
 * rewrites the whole file, so they are written back as they were: a line
 * damaged by a crash or a sync tool may still be recoverable by hand.
 */
const unreadableLines = new Map<string, string[]>()

// --- Save ---

function stripForDisk(session: ChatSession): Record<string, unknown> {
  const { entryContext, ...rest } = session
  return {
    ...rest,
    entryContextRef: session.entryContextRef ?? (entryContext ? undefined : null),
    // A reply still arriving is saved as one that ended early. If nopy closes
    // now that is what it is, and if not, the finished reply replaces it.
    messages: session.messages.flatMap(({ streaming, ...msg }): ChatMessage[] => {
      if (!streaming) return [msg]
      return msg.content.trim() ? [{ ...msg, unfinished: 'stopped' }] : []
    }),
  }
}

export async function saveChatToDisk(sessions: ChatSession[], journalPath: string): Promise<void> {
  if (!hasFileSystem() || !journalPath) return

  const { writeTextFile, mkdir, exists } = await import('@tauri-apps/plugin-fs')

  if (!(await exists(journalPath))) {
    await mkdir(journalPath, { recursive: true })
  }

  const lines = [...sessions.map((s) => JSON.stringify(stripForDisk(s))), ...(unreadableLines.get(journalPath) ?? [])]
  const text = lines.length > 0 ? lines.join('\n') + '\n' : ''

  await writeTextFile(`${journalPath}/chat.ndjson`, text)
  console.log('[chatPersistence] Saved', sessions.length, 'sessions to disk (ndjson)')
}

// --- Load ---

function parseSessionLine(line: string): ChatSession {
  const session = JSON.parse(line) as ChatSession | null
  if (typeof session?.id !== 'string' || !Array.isArray(session.messages)) throw new Error('Not a conversation')
  return session
}

async function migrateLegacyChatJson(journalPath: string): Promise<void> {
  const { readTextFile, writeTextFile, exists, remove } = await import('@tauri-apps/plugin-fs')
  const ndjsonPath = `${journalPath}/chat.ndjson`
  const legacyPath = `${journalPath}/chat.json`

  const [hasNdjson, hasLegacy] = await Promise.all([exists(ndjsonPath), exists(legacyPath)])

  if (!hasLegacy) return
  if (hasNdjson) {
    console.warn(
      '[chatPersistence] Both chat.json and chat.ndjson exist; preferring chat.ndjson and leaving chat.json in place. Delete chat.json manually if intended.',
    )
    return
  }

  try {
    const text = await readTextFile(legacyPath)
    const data = JSON.parse(text) as { sessions?: unknown[] }
    const sessions = Array.isArray(data?.sessions) ? data.sessions : []
    const body = sessions.map((s) => JSON.stringify(s)).join('\n')
    await writeTextFile(ndjsonPath, sessions.length > 0 ? body + '\n' : '')
    await remove(legacyPath)
    console.log(
      '[chatPersistence] Migrated',
      sessions.length,
      'sessions from chat.json to chat.ndjson',
    )
  } catch (e) {
    console.warn('[chatPersistence] Failed to migrate legacy chat.json:', e)
  }
}

export async function loadChatFromDisk(journalPath: string): Promise<ChatSession[]> {
  if (!hasFileSystem() || !journalPath) return []

  await migrateLegacyChatJson(journalPath)

  const { readTextFile, exists } = await import('@tauri-apps/plugin-fs')
  const filePath = `${journalPath}/chat.ndjson`

  if (!(await exists(filePath))) {
    unreadableLines.delete(journalPath)
    return []
  }

  try {
    const text = await readTextFile(filePath)
    const lines = text.split('\n')
    const sessions: ChatSession[] = []
    const unreadable: string[] = []
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim()
      if (!line) continue
      try {
        sessions.push(parseSessionLine(line))
      } catch (e) {
        unreadable.push(lines[i])
        console.warn('[chatPersistence] Skipping malformed line', i + 1, ':', e)
      }
    }
    unreadableLines.set(journalPath, unreadable)
    if (unreadable.length > 0) {
      console.warn('[chatPersistence] Skipped', unreadable.length, 'malformed line(s) while loading chat.ndjson')
    }
    console.log('[chatPersistence] Loaded', sessions.length, 'sessions from disk (ndjson)')
    return sessions
  } catch (e) {
    console.warn('[chatPersistence] Failed to read chat.ndjson:', e)
    return []
  }
}

// --- Lazy hydration ---

export async function hydrateEntryContext(
  entryContextRef: string,
  journalPath: string,
): Promise<ChatEntryContext | null> {
  if (!hasFileSystem() || !journalPath || !entryContextRef) return null

  const { readTextFile, exists } = await import('@tauri-apps/plugin-fs')
  const filePath = `${journalPath}/${entryContextRef}`

  if (!(await exists(filePath))) {
    console.warn('[chatPersistence] Entry context file not found:', filePath)
    return null
  }

  try {
    const text = await readTextFile(filePath)
    const { frontmatter, content } = parseMarkdown(text)
    const title = (frontmatter.title as string) || entryContextRef.replace('.md', '')
    const date = (frontmatter.createdAt as string) || extractDateFromFilename(entryContextRef) || undefined
    const id = typeof frontmatter.id === 'string' ? frontmatter.id : undefined
    console.log('[chatPersistence] Hydrated entry context from', entryContextRef)
    return { id, title, content, date }
  } catch (e) {
    console.warn('[chatPersistence] Failed to read entry context:', e)
    return null
  }
}

// --- Debounced writer ---

let pendingTimer: ReturnType<typeof setTimeout> | null = null
let pendingSessions: ChatSession[] | null = null
let pendingPath: string | null = null
// The file is written whole, so two writes must not overlap.
let lastWrite: Promise<void> = Promise.resolve()

function writePending(): Promise<void> {
  const write = lastWrite.then(async () => {
    const sessions = pendingSessions
    const path = pendingPath
    if (!sessions || !path) return
    // Taken before writing, so that a change made meanwhile is a save of its own.
    pendingSessions = null
    pendingPath = null
    try {
      await saveChatToDisk(sessions, path)
    } catch (e) {
      // Still unsaved, unless something newer is already waiting.
      if (!pendingSessions) {
        pendingSessions = sessions
        pendingPath = path
      }
      throw e
    }
  })
  lastWrite = write.catch(() => {})
  return write
}

export function scheduleChatSave(sessions: ChatSession[], journalPath: string): void {
  pendingSessions = sessions
  pendingPath = journalPath
  if (pendingTimer) clearTimeout(pendingTimer)
  pendingTimer = setTimeout(() => {
    pendingTimer = null
    writePending().catch((e) => console.warn('[chatPersistence] Could not save conversations:', e))
  }, 2000)
}

export async function flushChatSave(): Promise<void> {
  if (pendingTimer) {
    clearTimeout(pendingTimer)
    pendingTimer = null
  }
  await writePending()
}
