import { ArrowLeft } from 'lucide-react'

interface BackButtonProps {
  /** The page it returns to, e.g. "Insights" or "September 2026". */
  label: string
  onClick: () => void
}

/**
 * The header's back arrow. Icon-only: a left arrow at the top-left of a page
 * needs no caption, and the destination lives in the tooltip and aria-label.
 * It hangs in the gutter and leaves the title where it is. Its place, and its
 * sizes for touch and for narrow gutters, are in index.css.
 */
export function BackButton({ label, onClick }: BackButtonProps) {
  const name = `Back to ${label}`
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={name}
      title={name}
      className="nopy-focus nopy-back flex items-center justify-center flex-shrink-0"
      style={{
        width: 32, height: 32, padding: 0,
        borderRadius: 'var(--radius-sm)', background: 'transparent', border: 'none',
        color: 'var(--sage)', cursor: 'pointer',
        transition: 'color var(--transition-fast), background var(--transition-fast)',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.color = 'var(--forest)'
        e.currentTarget.style.background = 'var(--warm-cream)'
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.color = 'var(--sage)'
        e.currentTarget.style.background = 'transparent'
      }}
    >
      <ArrowLeft size={18} strokeWidth={1.8} />
    </button>
  )
}
