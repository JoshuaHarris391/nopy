/**
 * The game to play while a profile is written: leaves fall, and a basket that
 * follows the mouse catches them. Speeds are in pixels a frame.
 */
export const leafGame = {
  leaves: {
    /** Lower is more leaves. 30 is about two in a second. */
    frames_between: 30,
    colours: ['#5B7F5E', '#8B7355', '#C49A6C', '#7A9E7E', '#A67C52'],
    smallest_px: 8,
    largest_px: 14,
    slowest_start: 0.15,
    fastest_start: 0.4,
    /** How much faster a leaf falls with every frame. */
    gravity: 0.00325,
    /** How far leaves sway from side to side. */
    wind_strength: 0.5,
    /** How much some leaves drift to one side from the start, at random. */
    drift: 0.3,
    /** How fast some leaves turn, at random. */
    spin: 0.03,
  },
  basket: {
    /** The opening. A wider one catches more. */
    rim_width_px: 60,
    bottom_width_px: 36,
    height_px: 30,
    /** How hard the bottom is pulled along under the opening. */
    spring: 0.5,
    /** How much of its speed the bottom keeps with every frame. Higher swings for longer. */
    damping: 0.2,
  },
}
