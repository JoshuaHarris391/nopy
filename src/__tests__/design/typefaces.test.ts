// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest'
import { build, type Rolldown } from 'vite'

/** What `npm run build` puts in the app, by file name. Nothing is written to disk. */
const built = new Map<string, string>()
const text = (ending: string) => [...built].filter(([name]) => name.endsWith(ending)).map(([, content]) => content).join('\n')

beforeAll(async () => {
  const { output } = await build({ logLevel: 'silent', build: { write: false } }) as Rolldown.RolldownOutput
  for (const file of output) built.set(file.fileName, file.type === 'chunk' ? file.code : String(file.source))
}, 60_000)

describe('The typefaces in the built app', () => {
  it('come with the app, so that opening nopy contacts nobody', () => {
    /**
     * PRIVACY TEST: later work must not weaken it. nopy promises that somebody
     * without an online AI provider contacts no other computer. A page asks for
     * whatever its HTML and its styles name, before any of our code runs, so
     * one <link> to a font service is enough to break the promise.
     *
     * Input: the page and the styles as they are built for the app.
     * Expected: no `src`, `href`, `@import` or `url(...)` in them starts with
     * the address of another computer.
     */
    expect(text('.html')).toContain('<div id="root">')
    expect(text('.html')).not.toMatch(/(src|href)\s*=\s*["']?\s*(https?:)?\/\//i)
    expect(text('.css')).not.toMatch(/(url\(|@import)\s*["']?\s*(https?:)?\/\//i)
  })

  it('are files of their own, never written into the stylesheet', () => {
    /**
     * The build tool saves a request by copying files under 4 KB into the
     * stylesheet as `data:`. The packaged app refuses typefaces from there (see
     * contentSecurityPolicy.test.ts), and one of ours is that small: Cyrillic
     * letters in JetBrains Mono. They would be missing in the packaged app only,
     * where nobody looks until after a release. `vite.config.ts` prevents it.
     *
     * Input: every @font-face rule in the built styles.
     * Expected: all four typefaces, and each rule names a file that is there.
     */
    const rules = text('.css').match(/@font-face\s*\{[^}]*\}/g) ?? []
    const families = new Set(rules.map((rule) => /font-family:\s*["']?([^;"']+)/.exec(rule)?.[1]))
    expect([...families].sort()).toEqual(['JetBrains Mono', 'Lora', 'Source Sans 3', 'Source Serif 4'])

    const addresses = rules.map((rule) => /url\(["']?([^"')]+)/.exec(rule)?.[1] ?? 'none')
    expect(addresses.filter((address) => !built.has(address.replace(/^\//, '')))).toEqual([])
  })
})
