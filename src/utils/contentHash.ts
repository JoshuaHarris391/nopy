/**
 * A short fingerprint of an entry's text: the same words always give the same
 * one. Space at the end of a line or of the text is left out, since editors
 * add and remove it without the writer changing anything.
 *
 * This is cyrb53, a 53-bit string hash. It is synchronous and quick, and only
 * has to tell an entry apart from its own earlier version; it is not meant to
 * keep anything secret.
 *
 * Fingerprints are stored in people's files. Changing what this returns would
 * make every indexed entry look rewritten.
 */
export function contentHash(text: string): string {
  const words = text.replace(/[^\S\n]+$/gm, '').trimEnd()
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < words.length; i++) {
    const code = words.charCodeAt(i)
    h1 = Math.imul(h1 ^ code, 2654435761)
    h2 = Math.imul(h2 ^ code, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0')
}
