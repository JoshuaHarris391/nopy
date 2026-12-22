import { describe, it, expect } from 'vitest'
import { plainText } from '../../utils/plainText'

describe('plainText: the start of an entry as plain words', () => {
  it('takes out markdown marks and keeps the words and lines', () => {
    /**
     * Entries are markdown files, so a preview of the raw text is full of
     * marks: "## The review", "**Note to self:**", a web address in the middle
     * of a sentence. Previews are for reading, so the marks come out.
     *
     * Input: an entry with a heading, bold and italic words, a link, a quote,
     * a bulleted list, a to-do and a dividing line.
     * Expected: the words alone, one line for each line that had any.
     */
    const entry = [
      '## The review',
      '',
      'Priya was **kind about *all* of it**, which made it _harder_.',
      'We used [this guide](https://example.com/a_(b)?q=1).',
      '',
      '---',
      '> She said more.',
      '- the pattern',
      '- [ ] tell her the `reason`',
    ].join('\n')

    expect(plainText(entry, 500)).toBe([
      'The review',
      'Priya was kind about all of it, which made it harder.',
      'We used this guide.',
      'She said more.',
      'the pattern',
      'tell her the reason',
    ].join('\n'))
  })

  it.each([
    ['a sum', '2 * 3 * 4 = 24'],
    ['a file name', 'renamed my_old_notes to my_new_notes'],
    ['a hashtag', '#grateful today'],
    ['a temperature', '-5 degrees, and I went out'],
    ['an aside in brackets', 'I told [him](honestly) no'],
    ['a year that starts a line', '2026. What a year.'],
    ['a word starred out', 'what a sh** day, f**k it'],
    ['a blank to fill in', 'I feel ____ about ____'],
    ['less than and more than', 'x < 3 and y > 5'],
  ])('leaves %s as it was typed', (_what, text) => {
    /**
     * People use the same characters without meaning markdown. Taking them
     * out would change what the writer said, or hide a word, and that is far
     * worse than showing a stray star.
     *
     * Input: a line that looks a little like markdown and is not.
     * Expected: the same line back.
     */
    expect(plainText(text, 500)).toBe(text)
  })

  it('stops at a whole word, and shows the marks when there is nothing else', () => {
    /**
     * A card shows a few lines, so the rest of a long entry is not needed. The
     * cut falls between words and says so with "…". An entry made only of
     * marks is shown as it is, because an empty preview would say that
     * nothing was written.
     *
     * Input: a sentence cut at 12 characters; a very long entry; "***".
     * Expected: "The long…"; at most 100 characters and the mark; "***".
     */
    expect(plainText('The long walk home', 12)).toBe('The long…')
    const long = plainText('word '.repeat(50_000), 100)
    expect(long.length).toBeLessThanOrEqual(101)
    expect(long.endsWith('word…')).toBe(true)
    expect(plainText('***', 100)).toBe('***')
  })
})
