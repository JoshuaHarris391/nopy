/** "Reads" and "Not read" share one grid, so their cards line up. */
export const CARD_GRID: React.CSSProperties = {
  display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12,
}
export const CARD_HEIGHT = 208
