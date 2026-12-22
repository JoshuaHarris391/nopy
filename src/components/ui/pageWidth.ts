import type { CSSProperties } from 'react'

/** `reading` for prose and settings (720px), `wide` for tables and cards (1000px). */
export type PageWidth = 'reading' | 'wide'

/** The centred column that MainHeader and PageBody share. */
export function pageColumn(width: PageWidth): CSSProperties {
  return { width: '100%', maxWidth: width === 'wide' ? 'var(--content-wide)' : 'var(--content-max)', margin: '0 auto' }
}
