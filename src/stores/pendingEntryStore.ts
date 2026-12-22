import { create } from 'zustand'

/**
 * The entry a writer asked to talk about before the companion could start:
 * usually because no provider is set up yet. ChatView starts the conversation
 * the next time it is open and a provider is ready.
 *
 * Not persisted, and cleared with the conversations on a journal switch.
 */
interface PendingEntryState {
  pendingEntryId: string | null
  setPendingEntry: (id: string | null) => void
  /** Read and clear in one step, so an entry is only ever picked up once. */
  takePendingEntry: () => string | null
}

export const usePendingEntryStore = create<PendingEntryState>()((set, get) => ({
  pendingEntryId: null,
  setPendingEntry: (id) => set({ pendingEntryId: id }),
  takePendingEntry: () => {
    const id = get().pendingEntryId
    if (id) set({ pendingEntryId: null })
    return id
  },
}))
