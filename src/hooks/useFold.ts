import { useState } from 'react'
import { useMediaQuery } from './useMediaQuery'

/** Below this width a side panel squeezes the page, so it starts folded. */
const NARROW = '(max-width: 1023px)'

interface Fold {
  folded: boolean
  setFolded: (folded: boolean) => void
  /** The window is too narrow to keep the panel open by default. */
  narrow: boolean
}

/**
 * Whether a side panel is folded. In a wide window that is the writer's
 * remembered choice, and `setFolded` changes it. In a narrow one the panel
 * starts folded whatever they chose: `setFolded` then only lasts until the
 * window is widened or the panel unmounts, and `remember` is never called.
 */
export function useFold(remembered: boolean, remember: (folded: boolean) => void): Fold {
  const narrow = useMediaQuery(NARROW)
  const [openWhileNarrow, setOpenWhileNarrow] = useState(false)
  if (!narrow && openWhileNarrow) setOpenWhileNarrow(false)

  return {
    folded: narrow ? !openWhileNarrow : remembered,
    setFolded: (folded) => (narrow ? setOpenWhileNarrow(!folded) : remember(folded)),
    narrow,
  }
}
