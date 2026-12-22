const chip: React.CSSProperties = {
  fontSize: 'var(--text-meta)', lineHeight: 1.5, padding: '1px 6px', background: 'var(--warm-cream)',
  border: '1px solid rgba(212, 201, 184, 0.5)', borderRadius: 10,
  color: 'var(--bark-text)', whiteSpace: 'nowrap',
}

/** About what one line of the Tags column holds, counting each tag's own padding as characters. */
const LINE_CHARS = 26
const TAG_PADDING_CHARS = 3

/** How many tags to show in full on one line: always the first, then while they fit. */
function howManyFit(tags: string[]): number {
  let used = 0
  for (let i = 0; i < tags.length; i++) {
    used += tags[i].length + TAG_PADDING_CHARS
    if (i > 0 && used > LINE_CHARS) return i
  }
  return tags.length
}

/** An entry's tags on one line, with "+2" for the ones that do not fit. */
export function TagLine({ tags }: { tags: string[] }) {
  const shown = tags.slice(0, howManyFit(tags))
  const rest = tags.slice(shown.length)
  return (
    <div className="flex items-center gap-1">
      {shown.map((tag) => (
        <span key={tag} className="truncate" title={tag} style={{ ...chip, minWidth: 0 }}>{tag}</span>
      ))}
      {rest.length > 0 && (
        <span title={rest.join(', ')} style={{ fontSize: 'var(--text-meta)', color: 'var(--bark-text)', flexShrink: 0 }}>+{rest.length}</span>
      )}
    </div>
  )
}

/** Every tag, on as many lines as it takes. */
export function AllTags({ tags }: { tags: string[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {tags.map((tag) => <span key={tag} style={{ ...chip, fontFamily: 'var(--font-ui)' }}>{tag}</span>)}
    </div>
  )
}
