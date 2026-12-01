/*
 * The waving hand: the user's traced SVG (src/assets/wave-hand.svg), drawn inline so it takes the
 * ink colour (currentColor) and stays crisp at any size. Its paths and the trace's own transform are
 * read from the file, so swapping the file swaps the drawing.
 *
 * It pops in from the wrist once an ancestor gets `.is-on`, then gives one wave (Hero.css).
 */
import svg from '../assets/wave-hand.svg?raw'

const VIEWBOX = svg.match(/viewBox="([^"]+)"/)?.[1] ?? '0 0 100 100'
const GROUP_TRANSFORM = svg.match(/<g[^>]*transform="([^"]+)"/)?.[1]
const PATHS = [...svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1].replace(/\s+/g, ' '))

export default function WaveHand() {
  return (
    <svg className="wave-hand" viewBox={VIEWBOX} aria-hidden="true">
      <g transform={GROUP_TRANSFORM} fill="currentColor">
        {PATHS.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
    </svg>
  )
}
