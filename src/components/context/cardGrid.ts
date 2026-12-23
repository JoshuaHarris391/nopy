/** "Reads" and "Not read" share one grid, so their cards line up. */
export const CARD_GRID: React.CSSProperties = {
  display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12,
}
export const CARD_HEIGHT = 208

/** Stands for the "New note" tile where a card's id is expected. */
export const NEW_NOTE = 'new-note'
