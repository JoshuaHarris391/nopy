/** Everything that decides where a textarea breaks its lines. */
const SHAPE = [
  'boxSizing', 'width', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontFeatureSettings', 'fontKerning',
  'letterSpacing', 'wordSpacing', 'lineHeight', 'tabSize', 'textIndent', 'textTransform',
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
] as const

/**
 * The top and bottom of the line the caret is on, in pixels from the top of
 * the textarea. A textarea does not say where its caret is, so this lays the
 * same text out in a hidden copy and measures there. Too slow for every key in
 * a long entry; fine for a press, or while the text is short.
 */
export function caretLine(textarea: HTMLTextAreaElement): { top: number; bottom: number } {
  const style = getComputedStyle(textarea)
  const copy = document.createElement('div')
  for (const property of SHAPE) copy.style[property] = style[property]
  Object.assign(copy.style, {
    position: 'absolute', top: '0', left: '-9999px', visibility: 'hidden',
    borderStyle: 'solid', whiteSpace: 'pre-wrap', overflowWrap: 'break-word',
  })
  const at = textarea.selectionEnd
  // The rest of the word the caret is in decides which line that word is on.
  const restOfWord = textarea.value.slice(at).match(/^\S*/)?.[0] ?? ''
  const caret = document.createElement('span')
  caret.textContent = restOfWord || '\u200b' // a space of no width, so there is something to measure
  copy.append(textarea.value.slice(0, at), caret)
  document.body.append(copy)
  const line = parseFloat(style.lineHeight) || caret.offsetHeight
  // A long word can itself run on; the caret is where it starts.
  const first = caret.getClientRects()[0] ?? caret.getBoundingClientRect()
  const centre = first.top + first.height / 2 - copy.getBoundingClientRect().top
  copy.remove()
  return { top: centre - line / 2, bottom: centre + line / 2 }
}
