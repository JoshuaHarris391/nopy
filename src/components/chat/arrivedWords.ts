/**
 * What of an unfinished reply can be shown: whole words, and formatting only
 * once it is certain. `readyPart` works on the text, before it is formatted,
 * and `findWords` on the elements `renderMarkdown` made from it.
 */

/**
 * Something that opens like bold, italics, code or a link but is not closed
 * after this many words was not formatting. Longer than a long sentence,
 * because the companion likes to put its question in italics.
 */
const NOT_FORMATTING_AFTER_WORDS = 40

/** Chinese and Japanese put no spaces between words, so there every character counts as one. */
const CJK = '[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}]'
/** Where a line may break. A no-break space holds its two words together, so they appear together too. */
const SPACE = '[^\\S\\u00a0\\u202f]'
const PIECE = new RegExp(
  `${SPACE}*(?:[\\p{Ps}\\p{Pi}]*${CJK}(?:(?!${CJK})[^\\s\\p{L}\\p{N}\\p{Ps}\\p{Pi}])*|(?:(?!${CJK}|${SPACE}).)+)`, 'gsu')
const STARTS_CJK = new RegExp(`^${SPACE}*[\\p{Ps}\\p{Pi}]*${CJK}`, 'u')
const STARTS_SPACE = new RegExp(`^${SPACE}`)
const ENDS_SPACE = new RegExp(`${SPACE}$`)
/** The last word, with what follows it still unknown. */
const LAST_WORD = new RegExp(`(?:[\\p{Ps}\\p{Pi}]*${CJK}(?:(?!${CJK}|${SPACE}).)*|(?:(?!${CJK}|${SPACE}).)+)$`, 'su')

const FENCE = /^[\s>]*(?:(?:[-*+]|\d+[.)])\s+)*(`{3,}|~{3,})/
/** The start of a line that has only marks so far: a bullet, a number, a quotation's bar, a heading, a rule. */
const ONLY_MARKS = /^[\s>]*(?:(?:[-*+]|\d{1,9}[.)])\s+)*(?:\[[ xX]\]\s*|#{1,6}\s*|[-*_=|:+\s]*)$/
/** A backslash that ends a line breaks it, but only if another line follows. */
const BACKSLASH_AT_END = /\S*\\\n\s*$/
const BLANK = /^[\s>]*$/
const TABLE_RULE = /^[\s>]*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length

/**
 * The part of a reply that can be formatted now, while more is still coming.
 * It ends after a whole word, and before a line whose kind is not clear yet: a
 * bullet without words, or a line that may turn out to be a table's heading. A
 * table waits until it is complete, because every cell decides how wide the
 * columns are. `before` is the part given last time, which is never taken back.
 */
export function readyPart(text: string, before: string): string {
  const ready = text.slice(0, text.length - (LAST_WORD.exec(text)?.[0].length ?? 0))
  const cut = Math.min(uncertainFrom(ready), BACKSLASH_AT_END.exec(ready)?.index ?? Infinity)
  return text.slice(0, Math.max(cut, before.length))
}

/** Where the lines begin of which nobody can tell yet what they are. */
function uncertainFrom(text: string): number {
  const lines = text.split('\n')
  const last = lines.length - 1
  let start = 0
  let fence: string | null = null
  let table: number | null = null
  for (let i = 0; i <= last; i++) {
    const line = lines[i]
    const mark = FENCE.exec(line)?.[1]
    if (fence) {
      if (mark?.startsWith(fence) && line.trimEnd().endsWith(mark)) fence = null
    } else if (mark) {
      if (i === last) return start // the rest of this line would not be shown
      fence = mark
      table = null
    } else if (BLANK.test(line)) {
      if (i < last) table = null // the last line may still get another row
    } else if (table === null && line.includes('|')) {
      const next = i < last ? lines[i + 1] : null
      if (next !== null && i + 1 < last && TABLE_RULE.test(next)) table = start
      else if (next === null || (i + 1 === last && ONLY_MARKS.test(next))) {
        const fromBar = line.slice(line.indexOf('|'))
        if (/^[\s>]*\|/.test(line) || countWords(fromBar) <= NOT_FORMATTING_AFTER_WORDS) return start
      }
    }
    if (i === last && !fence && table === null && ONLY_MARKS.test(line)) return start
    start += line.length + 1
  }
  return table ?? text.length
}

/** Part of a word in one text node, with the space before it. A word that is half bold has two. */
export interface Piece { end: number; word: number }

export interface Words {
  /** How many can be shown. While a reply arrives, the ones after unfinished formatting are not counted. */
  count: number
  /** How many there are. */
  total: number
  /** For every text node with words in it. */
  pieces: Map<Node, Piece[]>
  /** The first and last word in each node that has any. */
  spans: Map<Node, { first: number; last: number }>
}

/** Elements that do not end the word they are in. */
const INLINE = new Set(['A', 'CODE', 'DEL', 'EM', 'STRONG'])

/** Find the words in what `renderMarkdown` made of `source`. With `ended`, nothing more is coming and nothing has to wait. */
export function findWords(root: Node, source: string, ended: boolean): Words {
  const pieces = new Map<Node, Piece[]>()
  const spans: Words['spans'] = new Map()
  let words = 0
  /** The word that the next text could belong to. */
  let open: 'word' | 'cjk' | null = null
  /** The text of the last paragraph, and which word each character belongs to. */
  let block: Node | null = null
  let blockText = ''
  let blockWords: number[] = []

  const visit = (node: Node, parentBlock: Node, literal: boolean) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.nodeValue ?? ''
      const found: Piece[] = []
      for (const match of text.matchAll(PIECE)) {
        const piece = match[0]
        const cjk = STARTS_CJK.test(piece)
        const joins = open && match.index === 0 && !STARTS_SPACE.test(piece) && !cjk && (open === 'word' || !/^[\p{L}\p{N}]/u.test(piece))
        if (!joins) words++
        open = cjk ? 'cjk' : 'word'
        found.push({ end: match.index + piece.length, word: words - 1 })
        if (block !== parentBlock) { block = parentBlock; blockText = ''; blockWords = [] }
        blockText += literal ? piece.replace(/\S/g, 'x') : piece
        for (let i = 0; i < piece.length; i++) blockWords.push(words - 1)
      }
      if (ENDS_SPACE.test(text)) {
        open = null
        if (block === parentBlock) { blockText += ' '; blockWords.push(words - 1) }
      }
      if (found.length) {
        pieces.set(node, found)
        spans.set(node, { first: found[0].word, last: words - 1 })
      }
      return
    }
    const inline = INLINE.has(node.nodeName)
    if (!inline) open = null
    // Marks inside code or an address are part of it.
    const inside = literal || node.nodeName === 'CODE' || node.nodeName === 'A'
    let first: number | null = null
    for (const child of node.childNodes) {
      visit(child, inline ? parentBlock : node, inside)
      first ??= spans.get(child)?.first ?? null
    }
    if (first !== null) spans.set(node, { first, last: words - 1 })
    if (!inline) open = null
  }
  for (const child of root.childNodes) visit(child, root, false)

  let count = words
  if (!ended && !/\n[ \t>]*\n[\s>]*$/.test(source)) {
    // Where formatting may be open: its mark was not used, so it is still in the text.
    const text = /\s$/.test(source) ? blockText : `${blockText}x`
    for (const opener of text.matchAll(/\*+(?=[^\s*])|(?<![\p{L}\p{N}_])_+(?=[^\s_])|~+(?=[^\s~])|`+|\[(?=(?:[^[\]]|\[[^\]]*\])*(?:\]\([^)]*)?$)/gu)) {
      const word = blockWords[Math.min(opener.index, blockWords.length - 1)]
      if (words - word > NOT_FORMATTING_AFTER_WORDS) continue
      count = word
      break
    }
  }
  return { count, total: words, pieces, spans }
}
