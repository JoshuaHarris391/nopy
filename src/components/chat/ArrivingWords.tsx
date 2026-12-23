import { memo, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { renderMarkdown } from '../../utils/renderMarkdown'
import { readyPart } from './arrivedWords'
import { InkPage } from './inkPage'

/**
 * A reply that comes up out of the page word by word, at the page's own pace.
 * The words that are there when this comes on the page are simply there.
 */
export function ArrivingWords({ text, ended, atOnce }: {
  /** Everything that has arrived. */
  text: string
  ended: boolean
  /** Show everything now, without a fade. */
  atOnce: boolean
}) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const wordsRef = useRef<HTMLSpanElement>(null)
  const sourceRef = useRef<HTMLTemplateElement>(null)
  const pageRef = useRef<InkPage | null>(null)
  const [done, setDone] = useState(false)
  // Coming back in the middle of a reply, there are words already.
  const [waits] = useState(() => !readyPart(text, '').trim())

  const [part, setPart] = useState('')
  const ready = ended ? text : readyPart(text, part)
  if (ready !== part) setPart(ready)

  useLayoutEffect(() => {
    const source = sourceRef.current?.content
    if (!source || !wordsRef.current) return
    const arriving = pageRef.current
    const page = pageRef.current ??= new InkPage(wordsRef.current, () => setDone(true))
    page.show(source, part, { ended, atOnce: atOnce || reducedMotion || !arriving })
  }, [part, ended, atOnce, reducedMotion])

  useLayoutEffect(() => () => {
    pageRef.current?.stop()
    pageRef.current = null
  }, [])

  return (
    <>
      {/* Its contents belong to InkPage. */}
      <span ref={wordsRef} />
      {waits && !done && <TypingDots />}
      {!done && <Source contentRef={sourceRef} text={part} />}
    </>
  )
}

/** What the words are copied from. A template is not part of the page: it is never drawn or read out. */
const Source = memo(function Source({ contentRef, text }: { contentRef: RefObject<HTMLTemplateElement | null>; text: string }) {
  return <template ref={contentRef} dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }} />
})

/** Until the first word, which comes up in their place while they go (index.css). */
function TypingDots() {
  return (
    <span className="typing-dots">
      <span>
        {[0, 1, 2].map((i) => <span key={i} style={{ animationDelay: `${i * 0.2}s` }} />)}
      </span>
    </span>
  )
}
