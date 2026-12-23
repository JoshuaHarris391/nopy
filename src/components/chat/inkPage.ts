import { findWords, type Words } from './arrivedWords'
import { inkMotion, newInkPath, SETTLE_MS } from './inkMotion'
import { InkPace } from './inkPace'

/** What stands beside words and comes up with the first of them: a bullet, a quotation's bar, the lines of a table, a rule. */
const FRAMES = new Set(['LI', 'BLOCKQUOTE', 'TR', 'HR'])

/** Which word an element was made for, so that the next drawing keeps it and its fade goes on. */
const madeFor = new WeakMap<Node, string>()
/** WebKit draws an emoji at full strength whatever its colour, so a word with one fades as a whole. */
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\ufe0f/u
/**
 * Words that a line cannot break inside, so that a copy of one fits exactly on
 * it. Not those with a dash, or in scripts that break between letters or run
 * from right to left.
 */
const FLOATS = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{M}\p{N}.,:;!?…'’"“”()*]+$/u
const setProperties = (el: HTMLElement, properties: Record<string, string>) => {
  for (const [name, value] of Object.entries(properties)) el.style.setProperty(name, value)
}
const isWord = (node: Node) => !!madeFor.get(node)?.startsWith('word')

function span(className: string, text: string): HTMLSpanElement {
  const el = document.createElement('span')
  el.className = className
  el.append(text)
  return el
}

/**
 * Copy the words of `source` that are on the page by now, with the elements
 * they are in and nothing after them. A word that is still coming up gets an
 * element of its own. `whole` keeps what follows the last word too, and once
 * every word has settled the result is an exact copy.
 */
function copyShown(source: Node, { pieces, spans }: Words, { births, shown }: InkPace, pathOf: (word: number) => Record<string, string>, whole: boolean, now: number): DocumentFragment {
  const settles = (word: number) => births[word] + SETTLE_MS
  const isFading = (word: number) => word < shown && settles(word) > now

  const fade = <T extends HTMLElement>(el: T, className: string, word: number, key: string): T => {
    el.className = className
    // Counted from when the word begins, whenever this is drawn.
    el.style.animationDelay = `${Math.round(births[word] - now)}ms`
    madeFor.set(el, `${key} ${word}`)
    return el
  }

  /** `link`: the words draw the line under them, so that it comes up with them. `table`: what is not due is there, unseen. */
  const copyText = (node: Node, link: boolean, table: boolean): Node[] => {
    const text = node.nodeValue ?? ''
    const parts = pieces.get(node)!
    const out: Node[] = []
    let from = 0
    let i = 0
    while (i < parts.length && parts[i].word < shown && !isFading(parts[i].word)) from = parts[i++].end
    const settled = text.slice(0, from)
    for (; i < parts.length && parts[i].word < shown; i++) {
      const { word, end } = parts[i]
      const letters = text.slice(from, end)
      const className = EMOJI.test(letters) ? 'ink-emoji' : link ? 'ink ink-underlined' : 'ink'
      const el = fade(span('', letters), className, word, 'word')
      const [, space, letter] = /^(\s*)(.*)$/s.exec(letters)!
      if (className === 'ink' && FLOATS.test(letter)) {
        // Without the space before it, which can be on the line above.
        const own = span('', letter)
        own.dataset.word = letter
        el.className = 'ink ink-afloat'
        el.replaceChildren(space, own)
      }
      setProperties(el, pathOf(word))
      out.push(el)
      from = end
    }
    const due = i === parts.length
    if (out.length === 0 && due && !link) return [document.createTextNode(text)]
    if (settled) out.unshift(link ? span('ink-underlined', settled) : document.createTextNode(settled))
    const rest = text.slice(from)
    if (rest && due) out.push(document.createTextNode(rest))
    else if (rest && table) out.push(span('ink-later', rest))
    return out
  }

  const copyInto = (to: Node, from: Node, link: boolean, table: boolean) => {
    /** Without words, such as a line break or a rule. They come with the next word. */
    let waiting: Node[] = []
    for (const child of from.childNodes) {
      const range = spans.get(child)
      if (!range) {
        waiting.push(child.cloneNode(true))
        continue
      }
      const begun = range.first < shown
      if (!begun && !table) return
      for (const node of waiting) {
        if (node.nodeName === 'HR' && isFading(range.first)) fade(node as HTMLElement, 'ink-frame', range.first, 'rule')
        to.appendChild(node)
      }
      waiting = []
      if (child.nodeType === Node.TEXT_NODE) {
        for (const node of copyText(child, link, table)) to.appendChild(node)
      } else {
        const el = child.cloneNode(false) as HTMLElement
        const fadingLink = child.nodeName === 'A' && begun && isFading(Math.min(range.last, shown - 1))
        if (fadingLink) el.className = 'ink-link'
        if (FRAMES.has(child.nodeName) && isFading(range.first)) fade(el, 'ink-frame', range.first, child.nodeName)
        if (child.nodeName === 'TR' && !begun) el.className = 'ink-later-row'
        copyInto(el, child, link || fadingLink, table || child.nodeName === 'TABLE')
        to.appendChild(el)
      }
      if (range.last >= shown && !table) return
    }
    if (from !== source || whole) for (const node of waiting) to.appendChild(node)
  }

  const copy = document.createDocumentFragment()
  copyInto(copy, source, false, false)
  return copy
}

/** Make `live` the same as `wanted`, and leave alone what already is: a fade goes on, and selected words stay selected. */
function patch(live: Node, wanted: Node) {
  let at = live.firstChild
  for (const want of [...wanted.childNodes]) {
    const key = isWord(want) ? madeFor.get(want) : null
    let match = at
    // Words that have settled are now part of the text before the others.
    while (match && isWord(match) && madeFor.get(match) !== key) match = match.nextSibling
    if (!match || match.nodeName !== want.nodeName || isWord(match) !== !!key) {
      live.insertBefore(want, at)
      continue
    }
    while (at !== match) {
      const settled = at!
      at = settled.nextSibling
      live.removeChild(settled)
    }
    at = match.nextSibling
    if (match.nodeType === Node.TEXT_NODE) {
      const text = match as Text
      const { data } = want as Text
      if (data.startsWith(text.data)) { if (data !== text.data) text.appendData(data.slice(text.data.length)) }
      else text.data = data
    } else {
      copyAttributes(match as Element, want as Element)
      patch(match, want)
    }
  }
  while (at) {
    const next = at.nextSibling
    live.removeChild(at)
    at = next
  }
}

function copyAttributes(live: Element, want: Element) {
  const key = madeFor.get(want)
  if (key && madeFor.get(live) === key) return // a new delay would start the fade over
  if (key) madeFor.set(live, key)
  else madeFor.delete(live)
  for (const { name } of [...live.attributes]) if (!want.hasAttribute(name)) live.removeAttribute(name)
  for (const { name, value } of want.attributes) if (live.getAttribute(name) !== value) live.setAttribute(name, value)
}

/**
 * One reply on the page while it arrives. It is told what has arrived and
 * draws as much of it as is due, at most once in a frame and only when
 * something changes. When the last word has settled, `onDone` is called and
 * nothing runs any more.
 */
export class InkPage {
  private pace = new InkPace()
  /** By word: each keeps its way, also when its element is made again. */
  private paths: Record<string, string>[] = []
  private source: Node = document.createDocumentFragment()
  private words: Words | null = null
  private ended = false
  private frame: number | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  private target: HTMLElement
  private onDone: () => void

  constructor(target: HTMLElement, onDone: () => void) {
    this.target = target
    setProperties(target, inkMotion)
    this.onDone = onDone
  }

  /**
   * This much has arrived: `source` is what `renderMarkdown` made of `text`.
   * `ended`: nothing more will come. `atOnce`: nothing waits and nothing fades.
   */
  show(source: Node, text: string, { ended, atOnce }: { ended: boolean; atOnce: boolean }) {
    const now = performance.now()
    this.source = source
    this.words = findWords(source, text, ended)
    this.ended = ended
    // What is on the page stays, also if it could now be the start of formatting.
    this.pace.arrive(Math.max(this.words.count, Math.min(this.pace.shown, this.words.total)), now)
    if (atOnce) {
      this.pace.showAll()
      this.draw(now)
      this.next(now)
    } else {
      this.stop()
      this.frame = requestAnimationFrame(this.tick)
    }
  }

  stop() {
    if (this.frame !== null) cancelAnimationFrame(this.frame)
    if (this.timer !== null) clearTimeout(this.timer)
    this.frame = this.timer = null
  }

  private tick = () => {
    const now = performance.now()
    const before = this.pace.shown
    this.pace.advance(now)
    // With nothing waiting, this is new text or the end of the last fade.
    if (this.pace.shown !== before || this.pace.waiting === 0) this.draw(now)
    this.next(now)
  }

  private next(now: number) {
    this.stop()
    const { waiting, settledAt } = this.pace
    if (waiting > 0) {
      this.frame = requestAnimationFrame(this.tick)
      return
    }
    if (settledAt > now) this.timer = setTimeout(this.tick, Math.ceil(settledAt - now))
    else if (this.ended) this.onDone()
  }

  private draw(now: number) {
    if (!this.words) return
    const whole = this.ended && this.pace.waiting === 0
    const pathOf = (word: number) => this.paths[word] ??= newInkPath()
    patch(this.target, copyShown(this.source, this.words, this.pace, pathOf, whole, now))
  }
}
