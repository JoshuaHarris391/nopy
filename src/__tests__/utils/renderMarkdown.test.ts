import { describe, it, expect } from 'vitest'
import { renderMarkdown } from '../../utils/renderMarkdown'

/** Draw markdown the way the components do, and hand back the element. */
function draw(markdown: string): HTMLElement {
  const el = document.createElement('div')
  el.innerHTML = renderMarkdown(markdown)
  return el
}

/**
 * SECURITY TEST: later work must not weaken it.
 *
 * `renderMarkdown` is the only place where nopy turns text into HTML. The
 * text comes from an AI model, so it may hold anything. Only markdown's own
 * formatting may come out: no HTML from the text, no pictures, and no links
 * except to web pages and mail.
 */
describe('renderMarkdown', () => {
  it('draws ordinary markdown', () => {
    /**
     * Showing HTML as text must not cost the formatting people see every day.
     * Input: a reply with a heading, emphasis, a list, a table and code.
     * Expected: each becomes its own element, a single line break is kept,
     * and the code shows its angle brackets.
     */
    const el = draw([
      '## This week', '', 'You were *kind*', 'and **steady**.', '', '- slept', '- walked', '',
      '| Day | Mood |', '|---|---|', '| Mon | 6 |', '', '```html', 'a < b', '```',
    ].join('\n'))

    expect(el.querySelector('h2')).toHaveTextContent('This week')
    expect(el.querySelector('em')).toHaveTextContent('kind')
    expect(el.querySelector('strong')).toHaveTextContent('steady')
    expect(el.querySelectorAll('p br')).toHaveLength(1)
    expect([...el.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['slept', 'walked'])
    expect([...el.querySelectorAll('th, td')].map((c) => c.textContent)).toEqual(['Day', 'Mood', 'Mon', '6'])
    expect(el.querySelector('pre code')?.textContent).toBe('a < b\n')
  })

  it.each([
    ['in a sentence', 'before <b title="x">HTML</b> after', '<b title="x">HTML</b>'],
    ['in a block of its own', '<section class="fixed">\nHTML\n</section>', '<section class="fixed">'],
    ['in a table cell', '| A |\n|---|\n| <b title="x">HTML</b> |', '<b title="x">HTML</b>'],
    ['in link text', '[<b title="x">HTML</b>](https://example.invalid)', '<b title="x">HTML</b>'],
    ['in the description of a picture', '![<b title="x">HTML</b>](https://example.invalid/a.png)', '<b title="x">HTML</b>'],
    ['cut off after an opening code tag', '<code> then <b title="x"', '<b title="x"'],
  ])('shows HTML %s as the characters typed', (_where, markdown, shown) => {
    /**
     * HTML can stand anywhere in markdown, and a streamed reply can stop in
     * the middle of a tag. The parser treats each place differently, so each
     * has a row here.
     * Input: a tag in that place.
     * Expected: the tag can be read, and no such element exists.
     */
    const el = draw(markdown)
    expect(el.textContent).toContain(shown)
    expect(el.querySelector('b, section, [title], [class]')).toBeNull()
  })

  it('takes nothing but text from the language of a code block', () => {
    /**
     * The word after a code fence is free text too. nopy has no use for it,
     * so it is left out of the page.
     * Input: a fence whose language holds an encoded space and a class name.
     * Expected: a plain code block with no attributes.
     */
    const code = draw('```js&#32;fixed"\nlet a\n```').querySelector('code')!
    expect(code.textContent).toBe('let a\n')
    expect(code.attributes).toHaveLength(0)
  })

  it.each([
    ['[page](https://example.invalid/a?b=1)', 'https://example.invalid/a?b=1'],
    ['[page](HTTP://example.invalid/)', 'http://example.invalid/'],
    ['https://example.invalid/', 'https://example.invalid/'],
    ['[mail](mailto:someone@example.invalid)', 'mailto:someone@example.invalid'],
  ])('keeps %s as a link that opens outside nopy', (markdown, href) => {
    /**
     * A link in a reply should open in the browser or mail app. Without
     * target="_blank" the page would replace nopy in its own window; with it,
     * Tauri's opener plugin hands the address to the system.
     * Input: a web or mail address.
     * Expected: a link to it, set to open outside.
     */
    const a = draw(markdown).querySelector('a')!
    expect(a.href).toBe(href)
    expect(a.target).toBe('_blank')
    expect(a.rel).toBe('noopener noreferrer')
  })

  it.each([
    '[words](javascript:void0)',
    '[words]( JaVaScRiPt:void0)',
    '[words](java&#115;cript:void0)',
    '[words](data:text/plain,hi)',
    '[words](file:///tmp/a)',
    '[words](/settings)',
    '[words](//example.invalid)',
    '[words][ref]\n\n[ref]: javascript:void0',
  ])('shows %s as its text only', (markdown) => {
    /**
     * Links are for web pages and mail. Nothing else is worth a click in a
     * reply, so any other kind of address is left as words.
     * Input: one such link, in different spellings.
     * Expected: the words, and no link.
     */
    const el = draw(markdown)
    expect(el.textContent?.trim()).toBe('words')
    expect(el.querySelector('a')).toBeNull()
  })

  it('never loads a picture', () => {
    /**
     * nopy contacts only the services the writer chose, so showing a reply
     * must not fetch anything by itself.
     * Input: a picture with a description, and one without.
     * Expected: the description as text, the bare address as a link to click
     * if the reader chooses, and no img element.
     */
    const el = draw('![a quiet lake](https://example.invalid/a.png)\n\n![](https://example.invalid/b.png)')
    expect(el.querySelector('img')).toBeNull()
    expect(el.textContent).toContain('a quiet lake')
    expect([...el.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['https://example.invalid/b.png'])
  })
})

describe('renderMarkdown is the only way text becomes HTML', () => {
  const sources = import.meta.glob(['../../**/*.{ts,tsx}', '!../../__tests__/**'], {
    query: '?raw', import: 'default', eager: true,
  }) as Record<string, string>

  it('no other file parses markdown or writes HTML itself', () => {
    /**
     * SECURITY TEST: later work must not weaken it. The tests above only
     * protect text that goes through `renderMarkdown`. A new component that
     * parsed markdown itself, or put a string on the page as HTML, would
     * bypass them without failing anything.
     * Input: the source of every file in `src` outside the tests.
     * Expected: `marked` is named only in renderMarkdown.ts, and each
     * `dangerouslySetInnerHTML` is given a direct call to `renderMarkdown`.
     */
    expect(Object.keys(sources).length).toBeGreaterThan(50)
    const offenders = Object.entries(sources).filter(([path, code]) => {
      const rest = code.replaceAll(/dangerouslySetInnerHTML=\{\{ __html: renderMarkdown\([^{}]*\) \}\}/g, '')
      return /dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML|createContextualFragment|srcdoc/i.test(rest)
        || (/['"]marked['"/]/.test(code) && !path.endsWith('/utils/renderMarkdown.ts'))
    }).map(([path]) => path)
    expect(offenders).toEqual([])
  })
})
