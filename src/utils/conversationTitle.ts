/** The date nopy used to put in front of a generated title: "2026-12-15 — The review". */
const LEADING_DATE = /^\d{4}-\d{2}-\d{2}(?:\s*[—–]\s*|\s+-\s+|:\s+)(?=\S)/

/** "<title>" and "</title>". Not "<3", "Me < him" or "2 > 1", which people write. */
const TAG = /<\/?[a-z][\w-]*>/gi

/** "Title:", and the same in bold: "**Title:**" or "**Title**:". */
const LABEL = /^(?:(\*\*|__|\*|_)title(?::\s*\1|\1\s*:)|title\s*:)\s*/i

/** Marks and quotes round the whole name. The same mark inside means it is not round the whole. */
const WRAPPINGS = [
  /^#{1,6}\s+(.+)$/,
  /^\*\*((?:(?!\*\*).)+)\*\*$/,
  /^__((?:(?!__).)+)__$/,
  /^\*([^*]+)\*$/,
  /^_([^_]+)_$/,
  /^`([^`]+)`$/,
  /^"([^"]+)"$/,
  /^“([^“”]+)”$/,
  /^‘(.+)’$/,
  /^'((?:[^']|'(?=\w))+)'$/,
]

/** Only marks: the fence of a code block, or quotes and stars with nothing in them. */
const NO_WORDS = /^[\s"'“”‘’*_#`]*$/

/**
 * A conversation's name as shown, without tags or a leading date. The saved
 * name keeps them, because files are not rewritten. A name that is nothing but
 * a tag is one the writer typed, so it is shown as it is.
 */
export function conversationTitle(title: string): string {
  const words = title.replace(TAG, '')
  return (words === title ? title : words.trim()).replace(LEADING_DATE, '') || title
}

function bareName(line: string): string {
  let name = line.replace(TAG, '').trim()
  for (let before = ''; before !== name;) {
    before = name
    name = name.replace(LABEL, '').replace(LEADING_DATE, '')
    for (const wrapping of WRAPPINGS) name = name.replace(wrapping, '$1').trim()
  }
  return NO_WORDS.test(name) ? '' : name
}

/**
 * The name in a model's answer, without what models put around one, or '' when
 * there is none. Only for generated names: what the writer types is theirs.
 */
export function generatedName(answer: string): string {
  return answer.split('\n').map(bareName).find(Boolean) ?? ''
}

/** True for a saved name such as "<title>", with no words in it besides a tag and a date. */
export function isOnlyTags(title: string): boolean {
  const words = title.replace(TAG, '')
  return words !== title && !generatedName(words.replace(/^\s*\d{4}-\d{2}-\d{2}\s*[—–:-]?\s*$/, ''))
}
