import { differenceInCalendarDays, format, isSameYear, isValid } from 'date-fns'

/** "17 December", with the year when it is not this one. */
function dateInWords(date: Date, now: Date): string {
  return format(date, isSameYear(date, now) ? 'd MMMM' : 'd MMMM yyyy')
}

/** The day something happened, to stand alone: "Today", "Yesterday" or "17 December". */
export function dayInWords(when: string, now = new Date()): string {
  const date = new Date(when)
  if (!isValid(date)) return ''
  const daysAgo = differenceInCalendarDays(now, date)
  if (daysAgo === 0) return 'Today'
  if (daysAgo === 1) return 'Yesterday'
  return dateInWords(date, now)
}

/**
 * How someone would say when it was, to end a sentence: "this afternoon",
 * "yesterday", "on Tuesday" or "on 12 December".
 */
export function momentInWords(when: string, now = new Date()): string {
  const date = new Date(when)
  if (!isValid(date)) return ''
  const daysAgo = differenceInCalendarDays(now, date)
  if (daysAgo === 0) {
    const hour = date.getHours()
    return hour < 12 ? 'this morning' : hour < 17 ? 'this afternoon' : 'this evening'
  }
  if (daysAgo === 1) return 'yesterday'
  return `on ${daysAgo > 1 && daysAgo <= 6 ? format(date, 'EEEE') : dateInWords(date, now)}`
}

/** The time something was said, with the day when it was not today: "3:42 pm" or "Yesterday, 3:42 pm". */
export function timeInWords(when: string, now = new Date()): string {
  const date = new Date(when)
  if (!isValid(date)) return ''
  const day = dayInWords(when, now)
  const time = format(date, 'h:mm aaa')
  return day === 'Today' ? time : `${day}, ${time}`
}

/** "December", with the year when it is not this one. */
export function monthInWords(when: string, now = new Date()): string {
  const date = new Date(when)
  if (!isValid(date)) return 'Undated'
  return format(date, isSameYear(date, now) ? 'MMMM' : 'MMMM yyyy')
}
