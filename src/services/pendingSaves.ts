import { hasFileSystem } from './fs'
import { useNotificationStore } from '../stores/notificationStore'

/** How long leaving waits for a save before going ahead without it. */
const SAVE_WAIT_MS = 3000

type Saver = () => Promise<unknown>
const savers = new Set<Saver>()

/** Add something that may hold unsaved words. Returns the function that removes it. */
export function registerSaver(saver: Saver): () => void {
  savers.add(saver)
  return () => { savers.delete(saver) }
}

/**
 * Save everything that is waiting and resolve once it has been written.
 * Never rejects, and gives up waiting after `timeoutMs`: whoever asks is on
 * their way out, and a failed or stuck save must not hold them there.
 */
export async function savePending(timeoutMs = SAVE_WAIT_MS): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<void>((resolve) => { timer = setTimeout(resolve, timeoutMs) })
  // The async wrapper turns a saver that throws outright into a rejection.
  const saves = Promise.allSettled([...savers].map(async (save) => save()))
  await Promise.race([saves, timeout])
  clearTimeout(timer)
}

let watching = false

/**
 * Save before the desktop window closes. Once a close listener exists, Tauri
 * leaves the window open until the listener has finished and then calls
 * destroy(), so the handler must always finish: savePending() guarantees it.
 * Listens once, for the life of the app: a save can still be running after
 * the editor has gone.
 *
 * On macOS, Cmd+Q and the menu's Quit come through here too: `src-tauri/src/lib.rs`
 * turns them into a close request, and quits anyway after 5 seconds. Quit in
 * the Dock's menu, logging out and shutting down do not.
 */
export function saveBeforeWindowCloses(): void {
  if (watching || !hasFileSystem()) return
  watching = true
  void (async () => {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      await getCurrentWindow().onCloseRequested(() => savePending())
    } catch (e) {
      watching = false
      console.warn('[pendingSaves] Could not listen for the window closing:', e)
    }
  })()
}

/** The notice on show for each entry that could not be saved: entry id to notice id. */
const failedSaveNotices = new Map<string, string>()

/**
 * Say that an entry could not be saved, for when the editor, and the error bar
 * in it, are no longer there to do so. The notice stays until it is dismissed
 * or the entry is saved: these words are not in the writer's folder.
 */
export function noticeFailedSave(entryId: string, name: string, error: unknown): void {
  clearFailedSaveNotice(entryId)
  const reason = error instanceof Error ? error.message : String(error)
  failedSaveNotices.set(entryId, useNotificationStore.getState().push({
    kind: 'error',
    title: `Couldn't save "${name}" to your journal folder`,
    message: `Your words are still in nopy for now. Change the entry to try again. Reason: ${reason}`,
    ttlMs: 0,
  }))
}

/** Take that notice away: the entry has been saved, or the editor is showing the problem. */
export function clearFailedSaveNotice(entryId: string): void {
  const noticeId = failedSaveNotices.get(entryId)
  if (!noticeId) return
  failedSaveNotices.delete(entryId)
  useNotificationStore.getState().dismiss(noticeId)
}
