/** The date nopy used to put in front of a generated title: "2026-12-15 — The review". */
const LEADING_DATE = /^\d{4}-\d{2}-\d{2}(?:\s*[—–]\s*|\s+-\s+|:\s+)(?=\S)/

/** A conversation's name as shown. Saved titles keep their date, because files are not rewritten. */
export function conversationTitle(title: string): string {
  return title.replace(LEADING_DATE, '')
}
