/** Route state for `/journal/list`: arrive with the cursor in the search box. */
export const SEARCH_STATE = { search: true } as const

export function wantsSearch(state: unknown): boolean {
  return typeof state === 'object' && state !== null && (state as { search?: unknown }).search === true
}
