import { useRef, useState, type KeyboardEvent } from 'react'
import { getMoodColor, moodValueToLabel } from '../../utils/mood'

interface MoodBarProps {
  value: number | null
  /** The dot pressed, or null when the writer presses the chosen dot again to clear it. */
  onChange: (value: number | null) => void
}

const VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

/**
 * Ten dots, at most one chosen. Each button keeps one size whatever its state:
 * hovering or choosing only scales the dot inside it, so the neighbours stay
 * put and the page preview shown during a page turn lines up with the editor.
 *
 * The row is one Tab stop. Arrow keys only move focus: the entry saves
 * itself, so passing over a dot must not rate it. Space or Enter does.
 */
export function MoodBar({ value, onChange }: MoodBarProps) {
  const [hovered, setHovered] = useState<number | null>(null)
  const [focused, setFocused] = useState<number | null>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const tabStop = focused ?? value ?? 1

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1
      : 0
    if (step === 0) return
    e.preventDefault()
    const next = (tabStop - 1 + step + VALUES.length) % VALUES.length
    rowRef.current?.querySelectorAll('button')[next]?.focus()
  }

  return (
    <div className="flex items-center gap-0" style={{ padding: '12px 0 4px' }}>
      <span style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)', marginRight: 12, flexShrink: 0 }}>
        Mood
      </span>
      <div className="flex items-center flex-1" style={{ position: 'relative', maxWidth: 320 }}>
        {/* Connecting line */}
        <div
          className="absolute"
          style={{
            left: 12,
            right: 12,
            top: '50%',
            height: 2,
            background: 'var(--stone)',
            transform: 'translateY(-50%)',
            borderRadius: 1,
          }}
        />
        {/* Dots */}
        <div
          ref={rowRef}
          role="radiogroup"
          aria-label="Mood"
          onKeyDown={handleKeyDown}
          onBlur={() => setFocused(null)}
          className="flex items-center justify-between w-full relative"
        >
          {VALUES.map((v) => {
            const isSelected = value === v
            const isHovered = hovered === v
            const color = getMoodColor(v)
            const name = `${v} of 10, ${moodValueToLabel(v)}`
            return (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={name}
                title={isSelected ? `${name}. Press again to clear` : name}
                tabIndex={tabStop === v ? 0 : -1}
                onClick={() => onChange(isSelected ? null : v)}
                onFocus={() => setFocused(v)}
                onMouseEnter={() => setHovered(v)}
                onMouseLeave={() => setHovered(null)}
                className="nopy-focus relative cursor-pointer flex items-center justify-center"
                style={{
                  width: 24,
                  height: 24,
                  flexShrink: 0,
                  borderRadius: '50%',
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                }}
              >
                <span
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: '50%',
                    background: isSelected ? color : `color-mix(in srgb, ${color} ${isHovered ? 55 : 30}%, var(--warm-cream))`,
                    border: `2px solid ${isSelected ? color : `color-mix(in srgb, ${color} 50%, var(--stone))`}`,
                    transform: `scale(${isSelected ? 1.5 : isHovered ? 1.35 : 1})`,
                    transition: 'all var(--transition-gentle)',
                  }}
                />
              </button>
            )
          })}
        </div>
      </div>
      {value && (
        <span style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--manuscript)', marginLeft: 12, flexShrink: 0, fontWeight: 500 }}>
          {value}/10
        </span>
      )}
    </div>
  )
}
