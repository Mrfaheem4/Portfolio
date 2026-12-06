/*
 * Drawings for projects with no screenshot, in bold, thick lines on the card's dark: sized to fill a
 * card's picture area (viewBox 720 × 392, cropped to cover).
 *
 * hands (TD-Replica): a webcam's view of a hand, tracked: its 21 landmarks joined into a skeleton,
 * the viewfinder's corners round it, and the visuals it drives rippling out from the index fingertip.
 *
 * more: the deck's last card, "and many more".
 */

// The hand's landmarks (an open right hand, palm on): wrist, then thumb, index, middle, ring, pinky
// (base to tip, four each).
const HAND = [
  [300, 312],
  [258, 292],
  [226, 262],
  [204, 232],
  [188, 200],
  [268, 202],
  [258, 156],
  [253, 124],
  [250, 94],
  [304, 194],
  [305, 144],
  [306, 110],
  [307, 78],
  [340, 202],
  [349, 156],
  [354, 126],
  [358, 98],
  [370, 220],
  [389, 184],
  [398, 160],
  [405, 136],
]
const BONES = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [9, 10],
  [10, 11],
  [11, 12],
  [13, 14],
  [14, 15],
  [15, 16],
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [5, 9],
  [9, 13],
  [13, 17],
]
const TIP = HAND[8]

function Hands() {
  const bones = BONES.map(([a, b]) => `M${HAND[a][0]} ${HAND[a][1]}L${HAND[b][0]} ${HAND[b][1]}`).join('')
  return (
    <svg className="art art--hands" viewBox="0 0 720 392" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect className="art__bg" width="720" height="392" />
      {/* the visuals it drives: rings out from the index fingertip */}
      {[60, 120, 190, 270, 360].map((r, i) => (
        <circle key={r} className="art__ring" cx={TIP[0]} cy={TIP[1]} r={r} style={{ opacity: 0.55 - i * 0.1 }} />
      ))}
      {/* the webcam's viewfinder */}
      <path className="art__frame" d="M56 96V56H96M624 56H664V96M664 296V336H624M96 336H56V296" />
      <circle className="art__rec" cx="92" cy="92" r="7" />
      {/* the tracked hand */}
      <path className="art__bones" d={bones} />
      {HAND.map(([x, y], i) => (
        <circle
          key={i}
          className={i % 4 === 0 && i > 0 ? 'art__joint is-tip' : 'art__joint'}
          cx={x}
          cy={y}
          r={i === 8 ? 11 : 8}
        />
      ))}
    </svg>
  )
}

// zuban (Zuban): its name in Urdu, زبان, set between a tag's brackets, < and />, in the same bold
// line; a line of it underneath, faint, as code.
function Zuban() {
  return (
    <svg className="art art--zuban" viewBox="0 0 720 392" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect className="art__bg" width="720" height="392" />
      {/* <  …  /> */}
      <path className="art__bracket" d="M172 132L100 186L172 240" />
      <path className="art__bracket" d="M520 244L560 128M592 132L664 186L592 240" />
      <text className="art__urdu" x="360" y="186" lang="ur" direction="rtl">
        زبان
      </text>
      <text className="art__code" x="360" y="320">
        likho(&quot;Salam Duniya!&quot;);
      </text>
    </svg>
  )
}

// more (the last card, "and many more"): the deck's own cards, outlined, fanning back and fading out
// behind a front one that says so, a few spec tags for what's behind it.
const GHOSTS = [3, 2, 1] // farthest first
function More() {
  return (
    <svg className="art art--more" viewBox="0 0 720 392" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect className="art__bg" width="720" height="392" />
      {GHOSTS.map((i) => (
        <rect
          key={i}
          className={i === 3 ? 'art__ghost is-far' : 'art__ghost'}
          x={150 + i * 34}
          y={84 - i * 22}
          width="380"
          height="228"
          rx="14"
          style={{ opacity: 0.62 - i * 0.16 }}
        />
      ))}
      <rect className="art__front" x="150" y="84" width="380" height="228" rx="14" />
      <text className="art__more" x="186" y="196">
        and many
      </text>
      <text className="art__more" x="186" y="256">
        more<tspan className="art__more-dot">.</tspan>
      </text>
      <text className="art__spec" x="186" y="130">
        SIDE_PROJECTS · EXPERIMENTS · UNI_WORK
      </text>
    </svg>
  )
}

const ARTS = { hands: Hands, zuban: Zuban, more: More }

export default function ProjectArt({ name }) {
  const Art = ARTS[name]
  return Art ? <Art /> : null
}
