import { flushChatSave } from './chatPersistence'
import { grantFsScope, hasFileSystem } from './fs'
import { useSettingsStore } from '../stores/settingsStore'
import { useIndexingStore } from '../stores/indexingStore'
import { useJournalStore } from '../stores/journalStore'
import { useProfileStore } from '../stores/profileStore'
import { useChatStore } from '../stores/chatStore'
import { useContextStore } from '../stores/contextStore'
import { useJournalNavStore } from '../stores/journalNavStore'
import { usePageMemoryStore } from '../stores/pageMemoryStore'
import { useNavigationStore } from '../stores/navigationStore'

export interface JournalSwitchResult {
  added: number
  profileLoaded: boolean
  contextNotes: number
}

/** Throws, in words for the writer, when nopy cannot look inside the folder. */
async function checkReadable(path: string): Promise<void> {
  const { readDir } = await import('@tauri-apps/plugin-fs')
  try {
    await readDir(path)
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e)
    throw new Error(`nopy could not read the folder ${path}. ${reason}`)
  }
}

/**
 * Point the app at a different journal folder.
 *
 * Every per-journal cache (entries, chat sessions, profile, context notes) is
 * wiped and then rebuilt from the target folder so that the files on disk are
 * always the source of truth — nothing leaks from the journal we're leaving.
 * This is the single place that owns the "clear all, reload all" contract;
 * forgetting one store here is exactly how stale data bleeds across journals.
 *
 * Used for both switching to an existing journal and switching into a freshly
 * created (empty) folder. A folder that cannot be read is refused before
 * anything is wiped. One that opened joins the recent journals.
 */
export async function switchJournal(path: string): Promise<JournalSwitchResult> {
  await grantFsScope(path)
  if (hasFileSystem()) await checkReadable(path)

  // An update belongs to the journal being left: no more of it may be sent.
  // Replies and a profile are stopped as their stores are cleared below.
  useIndexingStore.getState().abort()
  useIndexingStore.getState().stopEntry()

  // Persist any debounced chat writes against the *current* journal first.
  await flushChatSave()

  // Wipe every per-journal cache (Zustand state + IndexedDB keys).
  await useChatStore.getState().clear()
  await useJournalStore.getState().clear()
  await useProfileStore.getState().clear()
  await useContextStore.getState().clear()
  // Where the reader was in the old journal means nothing in the new one.
  useJournalNavStore.getState().clear()
  // Likewise the pages behind them: a remembered filter or a Back into the
  // old journal's entries would point at things that no longer exist.
  usePageMemoryStore.getState().clear()
  useNavigationStore.getState().clear()

  useSettingsStore.getState().setJournalPath(path)

  // Rebuild every cache from the new folder. Each load runs against the empty
  // cache above, so disk wins: loadContext() in particular reads the new
  // journal's context/ folder rather than returning the previous journal's
  // cached notes.
  await useJournalStore.getState().loadEntries()
  const { added } = await useJournalStore.getState().syncFromDisk()
  await useChatStore.getState().loadSessionList()
  const profileLoaded = await useProfileStore.getState().loadProfileFromDisk()
  await useContextStore.getState().loadContext()
  const contextNotes = useContextStore.getState().notes.length

  useSettingsStore.getState().recordJournal(path)
  return { added, profileLoaded, contextNotes }
}
