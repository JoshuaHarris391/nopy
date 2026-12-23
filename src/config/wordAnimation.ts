/**
 * How the words of a reply come onto the page. The owner chose these numbers in
 * the word animation lab, and the names are those of the YAML it exports. This
 * is the only place they stand: change one here and the page follows. What the
 * lab can also set, and the owner left out, is not in nopy: uneven starts, fade,
 * blur, size, a random time, and saturation at the start or the end.
 */
export const wordAnimation = {
  pace: {
    /** About a line in a second. Still more than twice as fast as reading. */
    words_per_second: 12.5,
  },
  direction: {
    /** Where words come from, clockwise: 0 is above, 90 the right, 180 below. */
    from_degrees: 90,
    /** How wide an angle around that they are spread over, at random. */
    spread_degrees: 105,
    /** How far away they start. 1 em is the height of the type. */
    distance_em: 0.5,
    /** How much nearer some start, at random. */
    distance_variation_percent: 10,
    /** How far the way bends to one side, at random. */
    curve_percent: 15,
  },
  landing: {
    travel_ms: 2000,
    /** 1 stops dead. Higher slows down for longer. */
    softness: 4.1,
    /** How far a word drifts past its place before it comes back. */
    overshoot_percent: 25,
    /** How far a word is turned at the start, at random, either way. */
    tilt_degrees: 3,
  },
  colour: {
    /** From bare paper to full ink. */
    ink_ms: 1150,
    /** How green a word gets on its way. 100 is as green as Forest, and the most there is. */
    saturation_on_the_way_percent: 95,
    /** Until the green has come and gone. */
    saturation_ms: 850,
  },
}
