import { describe, it, expect } from 'vitest'
import { dayInWords, momentInWords, monthInWords, timeInWords } from '../../utils/dayInWords'

/** Wednesday 23 December 2026, half past eight in the evening, where the writer is. */
const NOW = new Date(2026, 11, 23, 20, 30)
const at = (year: number, month: number, day: number, hour = 9) => new Date(year, month - 1, day, hour).toISOString()

describe('Days in words', () => {
  it('says when something was the way a person would', () => {
    /**
     * The companion's page says "Where you left off, this afternoon" and puts
     * a day beside each past conversation. A weekday alone only means one day
     * while it is less than a week ago, and a date needs its year once the
     * year has changed.
     *
     * Input: moments from this morning back to last year, on a Wednesday.
     * Expected: the words below. `moment` ends a sentence, `day` stands alone.
     */
    const words = (when: string) => [momentInWords(when, NOW), dayInWords(when, NOW)]
    expect(words(at(2026, 12, 23, 11))).toEqual(['this morning', 'Today'])
    expect(words(at(2026, 12, 23, 12))).toEqual(['this afternoon', 'Today'])
    expect(words(at(2026, 12, 23, 17))).toEqual(['this evening', 'Today'])
    expect(words(at(2026, 12, 22, 23))).toEqual(['yesterday', 'Yesterday'])
    expect(words(at(2026, 12, 17))).toEqual(['on Thursday', '17 December'])
    expect(words(at(2026, 12, 16))).toEqual(['on 16 December', '16 December'])
    expect(words(at(2025, 12, 16))).toEqual(['on 16 December 2025', '16 December 2025'])
    expect([at(2026, 12, 1), at(2025, 12, 1)].map((when) => monthInWords(when, NOW))).toEqual(['December', 'December 2025'])
  })

  it('gives a time its day only when that was not today', () => {
    /**
     * Pointing at a message shows when it was said. "3:42 pm" is enough for
     * today and would mislead for anything earlier.
     *
     * Input: the same hour today, yesterday, this month and last year.
     * Expected: the words below.
     */
    const when = [at(2026, 12, 23, 15), at(2026, 12, 22, 15), at(2026, 12, 12, 15), at(2025, 12, 12, 9)]
    expect(when.map((w) => timeInWords(w, NOW))).toEqual([
      '3:00 pm', 'Yesterday, 3:00 pm', '12 December, 3:00 pm', '12 December 2025, 9:00 am',
    ])
  })
})
