import type { CSSProperties } from 'react'
import { DayPicker } from 'react-day-picker'
import { format } from 'date-fns'
import { Popover } from './Popover'
import { useMediaQuery } from '../../hooks/useMediaQuery'

interface DateTimePickerProps {
  /** Current value as an ISO timestamp string. */
  value: string
  /** Called with a new ISO timestamp whenever the date or time changes. */
  onChange: (iso: string) => void
  onOpenChange?: (open: boolean) => void
}

/** Smaller days, so that six weeks fit above or below any line of a 600px window. */
const SHORT_WINDOW = {
  '--rdp-day-width': '32px', '--rdp-day-height': '29px',
  '--rdp-day_button-width': '30px', '--rdp-day_button-height': '28px',
  '--rdp-nav-height': '32px', '--rdp-nav_button-height': '32px',
} as CSSProperties

/**
 * Inline date + time editor for entry metadata. Resting state renders the
 * formatted date as a subtle sage text button (matching the old static
 * display); clicking it opens a popover with a calendar (react-day-picker) for
 * the date and a native `<input type="time">` for the time. Both controls only
 * ever produce valid values, so the stored ISO string can never be malformed.
 *
 * The popover keeps off the line being written, so the writer can still see
 * where they were.
 *
 * Timezone: all conversions use local wall-clock getters/setters and local
 * `Date` construction, then `toISOString()` to store. `format(new Date(iso))`
 * renders in local time. No `Z` is appended manually and no UTC getters are
 * used, so the round-trip preserves the user's intended instant.
 */
export function DateTimePicker({ value, onChange, onOpenChange }: DateTimePickerProps) {
  const date = new Date(value)
  const short = useMediaQuery('(max-height: 760px)')

  // Combine a freshly picked day with the current time-of-day so changing the
  // date never resets the clock the user already set.
  const commitDate = (day: Date) => {
    const combined = new Date(
      day.getFullYear(), day.getMonth(), day.getDate(),
      date.getHours(), date.getMinutes(), 0, 0,
    )
    onChange(combined.toISOString())
  }

  // Combine a new time with the current calendar day. Guards empty/invalid
  // input so clearing the field never wipes the stored date.
  const commitTime = (hhmm: string) => {
    if (!hhmm) return
    const [h, m] = hhmm.split(':').map(Number)
    if (Number.isNaN(h) || Number.isNaN(m)) return
    const next = new Date(value)
    next.setHours(h, m, 0, 0)
    onChange(next.toISOString())
  }

  return (
    <Popover
      label="Choose entry date and time"
      clearOfWriting
      onOpenChange={onOpenChange}
      style={{ padding: 12 }}
      trigger={(button) => (
        <button
          {...button}
          type="button"
          aria-label="Edit entry date and time"
          className="nopy-focus"
          style={{
            fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)',
            background: 'transparent', border: 'none', padding: 0,
            cursor: 'pointer', textAlign: 'left',
            transition: 'color var(--transition-gentle)',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--forest-text)')}
          onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--sage-text)')}
        >
          {format(date, 'd MMMM yyyy · EEEE · h:mm a')}
        </button>
      )}
    >
      {() => (
        <div className={short ? 'flex' : undefined}>
          <DayPicker
            className="nopy-rdp"
            style={short ? SHORT_WINDOW : undefined}
            mode="single"
            required
            selected={date}
            defaultMonth={date}
            onSelect={(day) => commitDate(day)}
          />
          <div
            className="flex"
            style={short
              ? { flexDirection: 'column', gap: 6, borderLeft: '1px solid var(--stone)', padding: '6px 0 0 14px', marginLeft: 10 }
              : { alignItems: 'center', gap: 8, borderTop: '1px solid var(--stone)', paddingTop: 10, marginTop: 4 }}
          >
            <label
              htmlFor="entry-time"
              style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--sage-text)' }}
            >
              Time
            </label>
            <input
              id="entry-time"
              type="time"
              aria-label="Entry time"
              value={format(date, 'HH:mm')}
              onChange={(e) => commitTime(e.target.value)}
              style={{
                fontFamily: 'var(--font-ui)', fontSize: 'var(--text-label)', color: 'var(--ink)',
                background: 'transparent', border: '1px solid var(--stone)',
                borderRadius: 'var(--radius-sm)', padding: '4px 8px',
                colorScheme: 'light dark', outline: 'none',
              }}
            />
          </div>
        </div>
      )}
    </Popover>
  )
}
