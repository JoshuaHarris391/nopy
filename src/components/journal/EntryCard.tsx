import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import { BookOpen, Clock } from 'lucide-react'
import { MoodDot } from '../ui/MoodDot'
import { useSettingsStore } from '../../stores/settingsStore'
import { plainText } from '../../utils/plainText'
import type { JournalEntry } from '../../types/journal'

/** More than three lines of a card at its widest. */
const PREVIEW_LENGTH = 600

interface EntryCardProps {
  entry: JournalEntry
  index: number
  /** Play the staggered entrance. Off when a month scroll is being restored. */
  animate?: boolean
  /** Briefly mark this card as the one the reader just came back from. */
  highlighted?: boolean
}

export function EntryCard({ entry, index, animate = true, highlighted = false }: EntryCardProps) {
  const wordCount = entry.content.split(/\s+/).filter(Boolean).length
  const date = new Date(entry.createdAt)
  const privateMode = useSettingsStore((s) => s.privateMode)

  return (
    <Link
      to={`/journal/${entry.id}`}
      className="block no-underline"
      data-entry-id={entry.id}
      style={{
        // Cap the stagger: with fill-mode `both`, an uncapped delay leaves the
        // tail of a long month invisible for seconds.
        animation: animate ? `cardIn 450ms ease-out ${80 + Math.min(index, 10) * 80}ms both` : 'none',
      }}
    >
      <div
        className={`relative overflow-hidden cursor-pointer${highlighted ? ' entry-card--returned' : ''}`}
        style={{
          background: 'var(--parchment)',
          border: '1px solid var(--stone)',
          borderRadius: 'var(--radius-surface)',
          padding: '22px 26px',
          transition: 'all var(--transition-gentle)',
          boxShadow: '0 2px 8px var(--shadow-warm)',
        }}
        onMouseEnter={(e) => {
          const el = e.currentTarget
          el.style.boxShadow = '0 6px 22px var(--shadow-warm-hover)'
          el.style.transform = 'translateY(-2px)'
          el.style.borderColor = 'var(--sage)'
          const accent = el.querySelector<HTMLElement>('[data-accent]')
          if (accent) accent.style.background = 'var(--amber)'
        }}
        onMouseLeave={(e) => {
          const el = e.currentTarget
          el.style.boxShadow = '0 2px 8px var(--shadow-warm)'
          el.style.transform = 'translateY(0)'
          el.style.borderColor = 'var(--stone)'
          const accent = el.querySelector<HTMLElement>('[data-accent]')
          if (accent) accent.style.background = 'transparent'
        }}
      >
        {/* Left accent bar. The card cuts its corners. */}
        <div
          data-accent
          className="absolute left-0 top-0 bottom-0"
          style={{
            width: 3,
            background: 'transparent',
            transition: 'background var(--transition-gentle)',
          }}
        />

        {/* Mood dot + date */}
        <div className="flex items-center gap-2.5" style={{ marginBottom: 7 }}>
          <MoodDot mood={entry.mood} />
          <span style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)', fontWeight: 500 }}>
            {format(date, 'd MMMM yyyy')}
          </span>
        </div>

        {/* Title, when the writer gave one: the date is already above */}
        {entry.title.trim() && (
          <div
            style={{
              fontFamily: 'var(--font-heading)',
              fontSize: 'var(--text-body)',
              fontWeight: 500,
              color: 'var(--ink)',
              marginBottom: 6,
              letterSpacing: '-0.005em',
              lineHeight: 1.35,
            }}
          >
            {entry.title}
          </div>
        )}

        {/* Preview: plain words, up to three lines */}
        <div
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--text-ui)',
            color: 'var(--manuscript)',
            lineHeight: 1.65,
            display: '-webkit-box',
            WebkitLineClamp: 3,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            whiteSpace: 'pre-line',
            overflowWrap: 'anywhere',
            opacity: 0.75,
            marginBottom: 10,
          }}
        >
          {plainText(entry.content, PREVIEW_LENGTH) || 'No content yet...'}
        </div>

        {/* Tags. The AI wrote them, so private mode hides them. */}
        {!privateMode && entry.tags.length > 0 && (
          <div className="flex flex-wrap gap-1" style={{ marginBottom: 10 }}>
            {entry.tags.map((tag) => (
              <span
                key={tag}
                style={{
                  fontFamily: 'var(--font-ui)',
                  fontSize: 'var(--text-meta)',
                  padding: '2px 8px',
                  background: 'var(--warm-cream)',
                  border: '1px solid var(--stone)',
                  borderRadius: 10,
                  color: 'var(--bark-text)',
                  whiteSpace: 'nowrap',
                }}
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* Footer — word count + time only */}
        <div
          className="flex items-center gap-4"
          style={{
            paddingTop: 10,
            borderTop: '1px solid color-mix(in srgb, var(--stone) 45%, transparent)',
          }}
        >
          <span className="flex items-center gap-1" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)' }}>
            <BookOpen size={12} strokeWidth={1.8} />
            {wordCount} words
          </span>
          <span className="flex items-center gap-1" style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)' }}>
            <Clock size={12} strokeWidth={1.8} />
            {format(date, 'h:mm a')}
          </span>
        </div>
      </div>
    </Link>
  )
}
