import { describe, it, expect } from 'vitest'
import css from '../../index.css?raw'

/** The `--name: value` pairs declared in the first block with this selector. */
function tokensIn(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`index.css has no "${selector}" block`)
  const block = css.slice(start, css.indexOf('\n}', start))
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
}

const light = tokensIn(':root')
// Dark mode restates only what differs, so the rest comes from light, as in the browser.
const themes = { light, dark: { ...light, ...tokensIn('[data-theme="dark"]') } }

/** Two hex colours mixed as `color-mix(in srgb, a share, b)` does it. */
function mix(a: string, share: number, b: string): string {
  return '#' + [1, 3, 5].map((i) => {
    const [x, y] = [a, b].map((hex) => parseInt(hex.slice(i, i + 2), 16))
    return Math.round(x * share + y * (1 - share)).toString(16).padStart(2, '0')
  }).join('')
}

/** The hex colour a token ends up as, following `var(--other)` and a mix of two tokens. */
function hexOf(tokens: Record<string, string>, name: string): string {
  const value = tokens[name]
  const alias = /^var\(--([\w-]+)\)$/.exec(value ?? '')
  if (alias) return hexOf(tokens, alias[1])
  const mixed = /^color-mix\(in srgb, var\(--([\w-]+)\) (\d+)%, var\(--([\w-]+)\)\)$/.exec(value ?? '')
  if (mixed) return mix(hexOf(tokens, mixed[1]), Number(mixed[2]) / 100, hexOf(tokens, mixed[3]))
  if (!/^#[0-9a-f]{6}$/i.test(value ?? '')) throw new Error(`--${name} is not a six-digit hex colour: ${value}`)
  return value
}

/** WCAG 2 contrast between two hex colours: 1 is invisible, 21 is black on white. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** The hex colour seen when a see-through `rgba()` token is laid over a background. */
function washOver(tokens: Record<string, string>, name: string, background: string): string {
  const [r, g, b, alpha] = (tokens[name].match(/[\d.]+/g) ?? []).map(Number)
  const under = [1, 3, 5].map((i) => parseInt(hexOf(tokens, background).slice(i, i + 2), 16))
  return '#' + [r, g, b].map((c, i) => Math.round(c * alpha + under[i] * (1 - alpha)).toString(16).padStart(2, '0')).join('')
}

/** Each text token with every background it is written on. */
const PAIRS: [text: string, backgrounds: string[]][] = [
  ...['ink', 'manuscript', 'forest-text', 'sage-text', 'bark-text', 'coral-text', 'green-text'].map(
    (text): [string, string[]] => [text, ['parchment', 'warm-cream']],
  ),
  // What the writer said: in the list of conversations, and on its paper in one.
  ['said-ink', ['parchment', 'warm-cream']],
  // Beside the message box, what there is no room for is said without a marker's fill.
  ['monitor-text', ['parchment']],
  ['on-accent', ['forest', 'bark-fill']],
  ['on-danger', ['danger-fill']],
]

describe('Text contrast', () => {
  it.each(['light', 'dark'] as const)('every text colour can be read on its backgrounds in the %s theme', (theme) => {
    /**
     * Pale text on pale paper is hard to read, above all for older eyes or on
     * a bright screen. WCAG AA sets the floor at a contrast of 4.5 to 1.
     * nopy's plain Sage, Bark and Coral miss it, so text uses tokens of its
     * own, such as --sage-text. This reads the real values from index.css, so
     * a change to a colour that makes some text too faint fails here.
     *
     * Input: each text token and the backgrounds it is used on.
     * Expected: no pair below 4.5. A failure lists the pair and its ratio.
     */
    const tooFaint = PAIRS.flatMap(([text, backgrounds]) =>
      backgrounds
        .map((bg) => ({ pair: `--${text} on --${bg}`, ratio: contrast(hexOf(themes[theme], text), hexOf(themes[theme], bg)) }))
        .filter(({ ratio }) => ratio < 4.5)
        .map(({ pair, ratio }) => `${pair}: ${ratio.toFixed(2)}`),
    )

    expect(tooFaint).toEqual([])
  })

  it.each(['light', 'dark'] as const)('the safety markers can be read in the %s theme', (theme) => {
    /**
     * An entry that mentions harm carries a small "monitor" or "concern"
     * marker. It is the last thing in nopy that should be hard to read, and
     * its dark red once sat almost unseen on the dark page. The marker's fill
     * is a see-through wash, so what the eye sees depends on the page under it.
     *
     * Input: each marker's text on its wash, over both page backgrounds.
     * Expected: at least 4.5 to 1 everywhere.
     */
    const tokens = themes[theme]
    for (const marker of ['monitor', 'concern']) {
      for (const page of ['parchment', 'warm-cream']) {
        const ratio = contrast(hexOf(tokens, `${marker}-text`), washOver(tokens, `${marker}-fill`, page))
        expect(ratio, `${marker} on --${page}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it.each(['light', 'dark'] as const)('the words in an empty message box can be read in the %s theme', (theme) => {
    /**
     * An empty message box says "Share what's on your mind...". The words must
     * be quieter than what the writer types, and still be readable. They are
     * ink thinned with the colour of the paper, by an amount for each theme.
     *
     * Input: the share of ink in the box's placeholder rule in index.css.
     * Expected: at least 4.5 to 1 on the paper, and less than plain ink.
     */
    const start = theme === 'dark' ? '\\n\\[data-theme="dark"\\] ' : '\\n'
    const rule = new RegExp(`${start}\\.message-box textarea::placeholder \\{[^}]*color-mix\\(in srgb, var\\(--ink\\) (\\d+)%, var\\(--warm-cream\\)\\)`)
    const share = Number(rule.exec(css)?.[1]) / 100
    const paper = hexOf(themes[theme], 'warm-cream')
    const ink = hexOf(themes[theme], 'ink')
    const mixed = mix(ink, share, paper)
    expect(contrast(mixed, paper)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(mixed, paper)).toBeLessThan(contrast(ink, paper))
  })

  it.each(['light', 'dark'] as const)('what the writer has sent is quieter than a reply in the %s theme', (theme) => {
    /**
     * Someone in a conversation reads the companion's words first, and their
     * own when they look for them. So sent words have less contrast than a
     * reply. That they can still be read is checked with the pairs above.
     *
     * Input: the ink of sent words on their paper, and of a reply on the page.
     * Expected: sent words have clearly less contrast.
     */
    const on = (ink: string, paper: string) => contrast(hexOf(themes[theme], ink), hexOf(themes[theme], paper))
    expect(on('said-ink', 'warm-cream')).toBeLessThan(on('manuscript', 'parchment') * 0.75)
  })

  it.each(['light', 'dark'] as const)('the chosen day in the date picker can be read in the %s theme', (theme) => {
    /**
     * The date picker comes from a library, so its colours are set by a rule
     * in index.css and not by a component. The chosen day is a filled square,
     * and its number has to stand out from the fill.
     *
     * Input: the text and fill tokens named in the picker's selected-day rule.
     * Expected: at least 4.5 to 1.
     */
    const rule = /\.rdp-selected \.rdp-day_button \{([^}]*)\}/.exec(css)?.[1] ?? ''
    const token = (property: string) => new RegExp(`(?:^|[\\s;])${property}: var\\(--([\\w-]+)\\)`).exec(rule)?.[1] ?? 'missing'

    expect(contrast(hexOf(themes[theme], token('color')), hexOf(themes[theme], token('background')))).toBeGreaterThanOrEqual(4.5)
  })
})
