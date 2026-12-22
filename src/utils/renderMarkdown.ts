import { Marked } from 'marked'

/** The only addresses that become links. Everything else stays as words. */
const LINKABLE = /^(https?:\/\/|mailto:)/i

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** Text exactly as typed: every special character is shown, entities included. */
function literal(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c])
}

/** Prose: the same, except that an entity such as `&copy;` is shown as its character. */
function prose(text: string): string {
  return text.replace(/[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g, (c) => ESCAPES[c])
}

function link(address: string, title: string | null | undefined, contents: string): string {
  let href: string
  try {
    if (!LINKABLE.test(address)) return contents
    // Leaves escapes that are already in the address as they are.
    href = encodeURI(address).replaceAll('%25', '%')
  } catch {
    return contents
  }
  const titleAttr = title ? ` title="${prose(title)}"` : ''
  // _blank keeps the page from replacing nopy: a browser opens a new tab, and
  // in the desktop app the opener plugin passes the click to the system.
  return `<a href="${prose(href)}"${titleAttr} target="_blank" rel="noopener noreferrer">${contents}</a>`
}

/**
 * Its own instance, so no global option elsewhere can change these rules.
 * Renderers not listed here only wrap their contents in fixed tags.
 */
const markdown = new Marked({
  breaks: true,
  renderer: {
    // A block of HTML keeps its lines; a tag inside a sentence stays in it.
    html: (token) => 'block' in token && token.block
      ? `<p>${literal(token.text.trim()).replaceAll('\n', '<br>')}</p>\n`
      : literal(token.text),
    // marked passes text inside a raw <code> or <pre> tag through unescaped,
    // so its own `text` renderer is not used.
    text(token) {
      return 'tokens' in token && token.tokens ? this.parser.parseInline(token.tokens) : prose(token.text)
    },
    // The language is dropped: nothing here highlights code.
    code: ({ text }) => `<pre><code>${literal(text.replace(/\n$/, ''))}\n</code></pre>\n`,
    link({ href, title, tokens }) {
      return link(href, title, this.parser.parseInline(tokens))
    },
    // Pictures are never fetched. The description stands in, or else the address.
    image: ({ href, title, text }) => text.trim() ? prose(text) : link(href, title, prose(href)),
  },
})

/**
 * Turn markdown into HTML that is safe to put on the page, whoever wrote it.
 * Only markdown's own formatting comes out. HTML in the source is shown as the
 * characters typed, links go only to web pages and mail, and nothing is loaded.
 *
 * This is the only place where nopy turns text into HTML, so a component that
 * needs HTML must call it. `renderMarkdown.test.ts` fails on any other way.
 */
export function renderMarkdown(source: string): string {
  return markdown.parse(source, { async: false })
}
