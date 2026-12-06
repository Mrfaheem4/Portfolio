// The flowering vine that grows round the frame of About's last line: one corner piece, drawn round a
// corner at (0, 0) with the frame off to +x / +y (units: 1/100 of the type size). The bottom-right
// piece is the same, turned half round. It grows in order: the stalks draw out from the corner,
// leaves open along them just behind the tip, then the flower blooms at the corner.

// Stalks: cubic Béziers [p0, c1, c2, p3]; `at` is when each draws (as parts of the growth, 0 → 1).
const STALKS = [
  {
    pts: [
      [-2, -26],
      [46, -50],
      [108, -48],
      [166, -34],
    ],
    at: [0, 0.38],
  }, // along the top
  {
    pts: [
      [-28, -4],
      [-50, 32],
      [-48, 76],
      [-32, 118],
    ],
    at: [0.04, 0.4],
  }, // down the side
]
// The top stalk ends in a curl.
const CURL = { d: 'M166 -34C192 -28 206 -50 192 -60C180 -68 168 -54 180 -48', at: [0.34, 0.5] }

// Leaves: on stalk s at t along it, turned off the stalk by `turn` degrees (+ = clockwise), len long.
const LEAVES = [
  { s: 0, t: 0.16, turn: -55, len: 20 },
  { s: 0, t: 0.34, turn: 50, len: 24 },
  { s: 0, t: 0.52, turn: -50, len: 28 },
  { s: 0, t: 0.7, turn: 45, len: 22 },
  { s: 0, t: 0.86, turn: -45, len: 20 },
  { s: 1, t: 0.2, turn: 55, len: 24 },
  { s: 1, t: 0.4, turn: -40, len: 18 },
  { s: 1, t: 0.58, turn: 50, len: 28 },
  { s: 1, t: 0.76, turn: -40, len: 20 },
  { s: 1, t: 0.9, turn: 45, len: 18 },
  { s: 1, t: 1, turn: 0, len: 18, bud: true }, // a closed bud at the tip
]
export const FLOWER = { x: -24, y: -24, petals: 5, len: 40, turn: -20 }

const at = ([p0, p1, p2, p3], t) => {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]
}
const slope = ([p0, p1, p2, p3], t) => {
  const u = 1 - t
  const dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0])
  const dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1])
  return (Math.atan2(dy, dx) * 180) / Math.PI
}
const r1 = (v) => Math.round(v * 10) / 10

// A leaf along +x from its base: pointed, a little fuller near the base, with a midrib.
export const leafPath = (L, bud) =>
  bud
    ? `M0 0C${r1(L * 0.3)} ${r1(-L * 0.36)} ${r1(L * 0.8)} ${r1(-L * 0.3)} ${L} 0C${r1(L * 0.8)} ${r1(L * 0.3)} ${r1(L * 0.3)} ${r1(L * 0.36)} 0 0Z`
    : `M0 0C${r1(L * 0.22)} ${r1(-L * 0.42)} ${r1(L * 0.72)} ${r1(-L * 0.36)} ${L} 0C${r1(L * 0.7)} ${r1(L * 0.3)} ${r1(L * 0.24)} ${r1(L * 0.38)} 0 0Z`
export const veinPath = (L) => `M${r1(L * 0.1)} 0Q${r1(L * 0.5)} ${r1(-L * 0.05)} ${r1(L * 0.82)} 0`
// A petal along +x from the flower's middle: broad, with a slightly turned point.
export const petalPath = (P) =>
  `M0 0C${r1(P * 0.08)} ${r1(-P * 0.5)} ${r1(P * 0.72)} ${r1(-P * 0.52)} ${r1(P * 0.97)} ${r1(-P * 0.08)}L${P} 0C${r1(P * 0.76)} ${r1(P * 0.44)} ${r1(P * 0.2)} ${r1(P * 0.44)} 0 0Z`

export const VINE = {
  stalks: [
    ...STALKS.map(({ pts, at: when }) => ({
      d: `M${pts[0].join(' ')}C${pts[1].join(' ')} ${pts[2].join(' ')} ${pts[3].join(' ')}`,
      at: when,
    })),
    CURL,
  ],
  // Each leaf opens as its stalk's tip passes it.
  leaves: LEAVES.map(({ s, t, turn, len, bud }) => {
    const {
      pts,
      at: [a, b],
    } = STALKS[s]
    const [x, y] = at(pts, t)
    const start = a + (b - a) * t + 0.03
    return { x: r1(x), y: r1(y), rot: r1(slope(pts, t) + turn), len, bud, at: [start, start + 0.16] }
  }),
  bloom: [0.5, 0.92], // the flower opens once the stalks and leaves are out
}
