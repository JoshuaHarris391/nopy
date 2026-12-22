import { describe, it, expect } from 'vitest'

/** Every component's source as text, by path. */
const sources = import.meta.glob<string>('../../components/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true })

interface Rule {
  name: string
  pattern: RegExp
  /** Lines that match and are right as they are: the file, some text on the line, and why. */
  allowed: { file: string; text: string; why: string }[]
}

const RULES: Rule[] = [
  {
    name: 'a font size written as a number',
    pattern: /(fontSize|font-size)\s*[:=][^,;]*\d/,
    allowed: [
      { file: 'insights/charts/', text: 'fontSize: 12', why: 'SVG text is sized in the units of its own drawing' },
      { file: 'insights/charts/', text: 'fontSize={12}', why: 'SVG text is sized in the units of its own drawing' },
      { file: 'insights/charts/', text: 'fontSize={11}', why: 'SVG text where 12 does not fit' },
    ],
  },
  {
    name: 'text in Stone',
    pattern: /(?<![\w-])color\s*[:=][^,;]*var\(--stone\)/,
    allowed: [
      { file: 'journal/EditorToolbar.tsx', text: 'textSizeIndex ===', why: 'a switched-off button that holds only an icon' },
      { file: 'journal/EntryNav.tsx', text: 'inert ?', why: 'a switched-off button that holds only an icon' },
      { file: 'journal/books/Breadcrumb.tsx', text: 'aria-hidden', why: 'the mark between two links, not something to read' },
    ],
  },
  {
    name: 'text in plain white',
    pattern: /(?<![\w-])color\s*[:=][^,;]*(\bwhite\b|#fff)/i,
    allowed: [],
  },
]

/** The size tokens have digits in their names (--text-h1), so blank them before looking for numbers. */
const withoutSizeTokens = (line: string) => line.replace(/var\(--text-\w+\)/g, '')

function findings({ pattern, allowed }: Rule): string[] {
  return Object.entries(sources).flatMap(([path, source]) => {
    const file = path.replace('../../components/', '')
    return source.split('\n').flatMap((line, i) =>
      pattern.test(withoutSizeTokens(line)) && !allowed.some((a) => file.startsWith(a.file) && line.includes(a.text))
        ? [`src/components/${file}:${i + 1}  ${line.trim()}`]
        : [],
    )
  })
}

describe('Component styles', () => {
  it.each(RULES)('no component has $name', (rule) => {
    /**
     * nopy has one scale of eight text sizes and a set of text colours that
     * are checked to be readable, all named in index.css. Before they existed
     * the components held 21 different sizes, and chat times were pale beige
     * on cream. A size or colour typed straight into a component looks fine
     * on its own, so this is how the drift came about one line at a time.
     *
     * Input: the source of every file in src/components.
     * Expected: no line that breaks the rule. A failure lists file and line.
     * To fix one, use a token: --text-ui and friends for a size, --sage-text
     * for quiet text, --on-accent for text on a filled button. If a line is
     * right as it is, add it to `allowed` above with the reason.
     */
    expect(Object.keys(sources).length).toBeGreaterThan(50)
    expect(findings(rule)).toEqual([])
  })
})
