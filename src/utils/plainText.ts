/** Lines that hold no words: a rule (***, - - -) or the underline of a heading (====). */
const RULE = /^\s*(?:([-*_])(?:\s*\1){2,}|={3,})\s*$/

/** What a line can start with: quote marks, then a heading or a list mark, then a tick box. */
const LINE_START = /^\s*(?:>\s+)*(?:#{1,6}\s+|[-*+]\s+(?:\[[ xX]\]\s+)?)?/

const IMAGE = /!\[([^\]\n]*)\]\((?:[^\s()]|\([^\s()]*\))*\)/g

/** Only when the brackets hold something that is plainly an address: "[me](honestly)" is writing. */
const LINK = /\[([^\]\n]+)\]\((?:[a-z][a-z\d+.-]*:\/\/|mailto:|www\.|\.{0,2}\/|#)(?:[^\s()]|\([^\s()]*\))*\)/gi

/** One to three marks hugging the words between them, so "2 * 3 * 4" and snake_case stay. */
const STARS = /(^|[^\w*\\])(\*{1,3})([^\s*](?:[^*\n]*[^\s*])?)\2(?![\w*])/g
const UNDERSCORES = /(^|[^\w\\])(_{1,3})([^\s_](?:[^_\n]*[^\s_])?)\2(?!\w)/g

const CODE = /(`+)([^`\n]+)\1/g

function plainLine(line: string): string {
  if (RULE.test(line)) return ''
  let text = line.replace(LINE_START, '').replace(IMAGE, '$1').replace(LINK, '$1').replace(CODE, '$2')
  // Twice, for emphasis inside emphasis.
  for (let i = 0; i < 2; i++) text = text.replace(STARS, '$1$3').replace(UNDERSCORES, '$1$3')
  return text.trim()
}

/**
 * The start of an entry as plain words, at most `length` characters, with its
 * line breaks. It is for reading a preview, not a markdown parser: it takes out
 * the marks it is sure of and leaves everything else as the writer typed it, so
 * a wrong guess can never hide words. Numbers in a numbered list stay.
 *
 * Only the part that can be shown is worked on, so a long entry costs no more
 * than a short one.
 */
export function plainText(markdown: string, length: number): string {
  const from = Math.max(0, markdown.search(/\S/))
  // Marks and addresses take room that the result will not, so read further.
  const start = markdown.slice(from, from + length * 2 + 400)
  const cut = from + start.length < markdown.length

  const words = start.split('\n').map(plainLine).filter(Boolean).join('\n') || start.trim()
  if (!cut && words.length <= length) return words

  const shown = words.slice(0, length)
  const lastSpace = shown.search(/\s\S*$/)
  // End on a whole word, unless the text has no spaces near its end.
  const end = lastSpace > length - 40 && words.length > length ? lastSpace : shown.length
  // Never half of an emoji.
  return `${shown.slice(0, end).replace(/[\uD800-\uDBFF]$/, '').trimEnd()}…`
}
