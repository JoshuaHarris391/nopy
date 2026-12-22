import { useLayoutEffect, useRef, type CSSProperties, type ReactNode, type Ref } from 'react'
import { pageColumn, type PageWidth } from './pageWidth'

interface PageBodyProps {
  /** Same value as the page's MainHeader. Omit for a page that fills the window. */
  width?: PageWidth
  /** The scrolling element, for `useRememberedScroll`. */
  scrollRef?: Ref<HTMLDivElement>
  onScroll?: () => void
  /** Styles for the scroll area, e.g. to make it a flex column or change its padding. */
  style?: CSSProperties
  /** Styles for the column inside it, e.g. `flex: 1` to fill the height. */
  columnStyle?: CSSProperties
  children: ReactNode
}

/**
 * The part of a page that scrolls, with the page's column inside it. With a
 * `width` it always keeps room for the scrollbar and measures it, and MainHeader
 * leaves the same, so the title and the content line up on long and short pages.
 */
export function PageBody({ width, scrollRef, onScroll, style, columnStyle, children }: PageBodyProps) {
  const columnRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const body = columnRef.current?.parentElement
    if (!width || !body) return
    document.documentElement.style.setProperty('--scrollbar-room', `${body.offsetWidth - body.clientWidth}px`)
  }, [width])

  return (
    <div ref={scrollRef} onScroll={onScroll} className={width ? 'page-body page-body--framed' : 'page-body'} style={style}>
      <div ref={columnRef} style={{ ...(width && pageColumn(width)), ...columnStyle }}>{children}</div>
    </div>
  )
}
