import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useAutosave } from '../../hooks/useAutosave'

describe('useAutosave', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('saves immediately when dirty and cancels the pending debounce', async () => {
    /**
     * The editor debounces saves by 1.5s. Turning the page or closing the
     * editor inside that window used to drop the last edits, because leaving
     * cancelled the timer without saving. flush() is what those actions call
     * first: it must run the save right away and not let the timer fire a
     * second time afterwards.
     *
     * Input: markDirty(), then flush() before any time passes, then 2s pass.
     * Expected: save called exactly once.
     */
    const save = vi.fn(async () => {})
    const { result } = renderHook(() => useAutosave(save))

    act(() => result.current.markDirty())
    await act(async () => {
      await result.current.flush()
    })
    expect(save).toHaveBeenCalledTimes(1)

    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('does nothing when there is nothing to save', async () => {
    /**
     * flush() runs before every page turn. With no edits pending it must not
     * write the file again; otherwise every flick through the diary would
     * rewrite an unchanged entry.
     *
     * Input: flush() on a clean hook.
     * Expected: save never called.
     */
    const save = vi.fn(async () => {})
    const { result } = renderHook(() => useAutosave(save))

    await act(async () => {
      await result.current.flush()
    })
    expect(save).not.toHaveBeenCalled()
  })

  it('still autosaves on the debounce when not flushed', () => {
    /**
     * Regression guard for the existing behaviour: with no flush, typing then
     * pausing for 1.5s saves once.
     *
     * Input: markDirty(), 1500ms pass.
     * Expected: save called once.
     */
    const save = vi.fn(async () => {})
    const { result } = renderHook(() => useAutosave(save))

    act(() => result.current.markDirty())
    act(() => {
      vi.advanceTimersByTime(1500)
    })
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('saves every three seconds while the writer keeps typing', () => {
    /**
     * Each keystroke restarts the 1.5s wait, so someone who writes without
     * pausing used to have nothing saved until they stopped. A second clock,
     * started by the first unsaved keystroke, limits how much a crash or a
     * power cut can take.
     *
     * Input: a keystroke every 100ms for seven seconds.
     * Expected: two saves, both while the typing was still going on.
     */
    const save = vi.fn(async () => {})
    const { result } = renderHook(() => useAutosave(save))

    act(() => {
      for (let ms = 0; ms < 7000; ms += 100) {
        result.current.markDirty()
        vi.advanceTimersByTime(100)
      }
    })
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('saves words typed while an earlier save was still running', async () => {
    /**
     * A save takes time, and people type through it. Those later words are
     * not part of the running save, so leaving straight afterwards has to
     * save again. Marking the page clean when the first save ended used to
     * hide them.
     *
     * Input: type; a save starts and is slow; type more; the save ends; the
     * editor closes.
     * Expected: a second save, told that the editor is being left.
     */
    let finishFirstSave = () => {}
    const save = vi.fn<(options: { leaving: boolean }) => Promise<void>>(
      () => new Promise((resolve) => { finishFirstSave = resolve }),
    )
    const { result, unmount } = renderHook(() => useAutosave(save))

    act(() => result.current.markDirty())
    act(() => { void result.current.flush() })
    act(() => result.current.markDirty())
    await act(async () => finishFirstSave())
    unmount()

    expect(save.mock.calls).toEqual([[{ leaving: false }], [{ leaving: true }]])
  })
})
