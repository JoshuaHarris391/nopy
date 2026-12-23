import type { ReactNode, Ref } from 'react'
import { PageBody } from '../ui/PageBody'
import { pageColumn } from '../ui/pageWidth'

interface EntryPageProps {
  scrollRef?: Ref<HTMLDivElement>
  /** The controls at the foot. Previews leave the same room empty. */
  footer?: ReactNode
  children: ReactNode
}

/**
 * One diary page: the part that scrolls, and below it a foot that does not, so
 * the controls never lie over the writing. The open entry and the previews on
 * either side both use it, which is what makes a turned page land exactly.
 */
export function EntryPage({ scrollRef, footer, children }: EntryPageProps) {
  return (
    <div className="h-full flex flex-col">
      <PageBody width="reading" scrollRef={scrollRef} style={{ overflowX: 'hidden', scrollPaddingBottom: 24 }}>
        {children}
      </PageBody>
      <div
        className="relative"
        style={{
          flexShrink: 0, height: 60,
          padding: '0 calc(var(--page-gutter) + var(--scrollbar-room)) 0 var(--page-gutter)',
        }}
      >
        <div
          aria-hidden
          className="absolute"
          style={{
            left: 0, right: 'var(--scrollbar-room)', bottom: '100%', height: 20,
            background: 'linear-gradient(to top, var(--parchment), transparent)', pointerEvents: 'none',
          }}
        />
        <div className="h-full" style={pageColumn('reading')}>{footer}</div>
      </div>
    </div>
  )
}
