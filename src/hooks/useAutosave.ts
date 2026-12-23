import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { registerSaver, saveBeforeWindowCloses } from '../services/pendingSaves'

/**
 * Save shortly after the writer pauses, at least every `maxWait` while they
 * don't, and whenever the page is hidden, closed or left.
 *
 * `save` is called with `leaving: true` when the editor is on its way out. It
 * must read the latest text itself (from a ref, not from a render) and must
 * put it somewhere lasting before its first await. It rejects when the text
 * could not be saved; the page then stays dirty so the next chance retries.
 */
export function useAutosave(
  save: (options: { leaving: boolean }) => Promise<void>,
  { delay = 1500, maxWait = 3000 }: { delay?: number; maxWait?: number } = {},
): {
  markDirty: () => void
  markClean: () => void
  /** Save now, even if nothing changed. Never rejects. */
  saveNow: () => Promise<void>
  /** Save now if anything is unsaved, and resolve once every save so far has finished. Never rejects. */
  flush: (options?: { leaving?: boolean }) => Promise<void>
} {
  const dirtyRef = useRef(false)
  const pauseTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const maxWaitTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const runningRef = useRef<Promise<unknown>>(Promise.resolve())
  const saveRef = useRef(save)
  useLayoutEffect(() => {
    saveRef.current = save
  })

  const cancelTimers = useCallback(() => {
    if (pauseTimer.current) clearTimeout(pauseTimer.current)
    if (maxWaitTimer.current) clearTimeout(maxWaitTimer.current)
    pauseTimer.current = null
    maxWaitTimer.current = null
  }, [])

  const run = useCallback(async (leaving: boolean) => {
    cancelTimers()
    // Clean from here, not from when the save ends: whatever is typed while
    // it runs is unsaved again and must still count as such.
    dirtyRef.current = false
    const saving = saveRef.current({ leaving }).catch(() => {
      if (!leaving) dirtyRef.current = true
    })
    runningRef.current = Promise.all([runningRef.current, saving])
    await saving
  }, [cancelTimers])

  const saveNow = useCallback(() => run(false), [run])

  const flush = useCallback(async ({ leaving = false }: { leaving?: boolean } = {}) => {
    if (dirtyRef.current) await run(leaving)
    await runningRef.current
  }, [run])

  const markDirty = useCallback(() => {
    dirtyRef.current = true
    if (pauseTimer.current) clearTimeout(pauseTimer.current)
    pauseTimer.current = setTimeout(saveNow, delay)
    maxWaitTimer.current ??= setTimeout(saveNow, maxWait)
  }, [saveNow, delay, maxWait])

  const markClean = useCallback(() => {
    cancelTimers()
    dirtyRef.current = false
  }, [cancelTimers])

  useEffect(() => {
    saveBeforeWindowCloses()
    const unregister = registerSaver(flush)
    const onHide = () => { void flush() }
    const onVisibilityChange = () => { if (document.visibilityState === 'hidden') onHide() }
    window.addEventListener('pagehide', onHide)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      unregister()
      window.removeEventListener('pagehide', onHide)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [flush])

  // A layout effect, so the words are in the store as the next page appears.
  // StrictMode also runs this right after mounting, when nothing is dirty.
  useLayoutEffect(() => () => { void flush({ leaving: true }) }, [flush])

  return { markDirty, markClean, saveNow, flush }
}
