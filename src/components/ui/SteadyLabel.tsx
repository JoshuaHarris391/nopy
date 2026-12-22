import type { ReactNode } from 'react'

interface SteadyLabelProps {
  children: string
  /** Every text the button can show. */
  sizes: string[]
  icon?: ReactNode
}

/**
 * The words on a button that change while it is used, such as Generate and
 * Stop. All of `sizes` are laid out on top of each other and only `children` is
 * shown, so the button keeps one width and nothing beside it moves.
 */
export function SteadyLabel({ children, sizes, icon }: SteadyLabelProps) {
  const layer: React.CSSProperties = { gridArea: '1 / 1', display: 'inline-flex', alignItems: 'center', gap: 6 }
  return (
    <span style={{ display: 'inline-grid', justifyItems: 'center' }}>
      {sizes.filter((text) => text !== children).map((text) => (
        <span key={text} aria-hidden style={{ ...layer, visibility: 'hidden' }}>{icon}{text}</span>
      ))}
      <span style={layer}>{icon}{children}</span>
    </span>
  )
}
