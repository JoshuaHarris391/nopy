import type { CSSProperties } from 'react'

/**
 * How an entry's title and writing look. Shared by the open page and the
 * previews beside it: any difference between them would show as a jump when a
 * page is turned.
 */
export const TITLE_STYLE: CSSProperties = {
  fontFamily: 'var(--font-display)', fontSize: 'var(--text-h1)', fontWeight: 700,
  color: 'var(--ink)', border: 'none', background: 'transparent',
  width: '100%', outline: 'none', letterSpacing: '-0.015em',
  padding: '0 0 8px', borderBottom: '2px solid transparent',
}

export const bodyStyle = (size: number): CSSProperties => ({
  fontFamily: 'var(--font-body)', fontSize: size,
  lineHeight: 1.8, color: 'var(--manuscript)', minHeight: 400,
  outline: 'none', border: 'none', width: '100%',
  background: 'transparent', resize: 'none', overflow: 'hidden',
})
