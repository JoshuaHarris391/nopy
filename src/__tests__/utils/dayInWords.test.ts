import { describe, it, expect } from 'vitest'
import { dayInWords, momentInWords, monthInWords, stretchInWords, timeInWords, withinStretchInWords } from '../../utils/dayInWords'

/** Wednesday 23 December 2026, half past eight in the evening, where the writer is. */
const NOW = new Date(2026, 11, 23, 20, 30)
const at = (year: number, month: number, day: number, hour = 9) => new Date(year, month - 1, day, hour).toISOString()

describe('Days in words', () => {
  it('says when something was the way a person would', () => {
    /**
     * A conversation says under its title that it began "this afternoon", and
     * a message says the day it was sent. A weekday alone only means one day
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

  it('puts a conversation under today, yesterday or its month, and says when within that', () => {
    /**
     * The list of conversations is in groups. What stands beside each one adds
     * to the name of its group and does not repeat it: under "Today" the time
     * is enough, and under "December" the day is.
     *
     * Input: this morning, yesterday, two days ago, and last November.
     * Expected: the group and the words beside the conversation.
     */
    const words = (when: string) => [stretchInWords(when, NOW), withinStretchInWords(when, NOW)]
    expect(words(at(2026, 12, 23, 9))).toEqual(['Today', '9:00 am'])
    expect(words(at(2026, 12, 22, 20))).toEqual(['Yesterday', '8:00 pm'])
    expect(words(at(2026, 12, 21))).toEqual(['December', 'Mon 21'])
    expect(words(at(2025, 11, 2))).toEqual(['November 2025', 'Sun 2'])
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
