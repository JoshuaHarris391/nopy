import { useLayoutEffect, useState, type RefObject } from 'react'

export interface OptionalColumns {
  tags: boolean
  summary: boolean
}

/** The table's width, in px, from which a column has room beside a readable title. */
const TAGS_FROM = 560
const SUMMARY_FROM = 800

/**
 * Which columns the table has room for: Summary goes first, then Tags. It
 * measures the table's own space rather than the window, because opening the
 * sidebar takes from one and not the other.
 */
export function useOptionalColumns(ref: RefObject<HTMLElement | null>): OptionalColumns {
  const [columns, setColumns] = useState<OptionalColumns>({ tags: true, summary: true })

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      const tags = el.clientWidth >= TAGS_FROM
      const summary = el.clientWidth >= SUMMARY_FROM
      setColumns((c) => (c.tags === tags && c.summary === summary ? c : { tags, summary }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])

  return columns
}
