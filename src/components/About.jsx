import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { HERO_RUN, ABOUT_RUN, stageState } from '../lib/stage.js'
import { VINE, FLOWER, leafPath, veinPath, petalPath } from '../lib/vine.js'
import { createRatchet, RATCHET_MIN_GAP } from '../lib/ratchetSound.js'
import './About.css'

/*
 * About: it takes over from the laptop's screen. On the dark page a single tile opens at the centre,
 * tiles burst out from it in off-white and greys, each settling into the grid's colour
 * as it lands, until the screen is an off-black grid, and the middle cell
 * (the frame) carries the text, one line at a time. The frame, and every grid line with it, refits
 * to each line. All of it is driven by the scroll (q, 0 → 1, through About's share of the stage);
 * the eyes' look around and the vine's growth round the last line's frame run on their own clocks.
 */

const EYE = 'eye' // the eyes, as a word
const ASK = 'ask' // the question mark, which arrives on its own

// The lines. A word is a string, or { t, dim } (quieter), or { t, live } (it moves with the scroll's speed).
// (The name is the landing's; About picks up from it.)
const LINES = [
  ['A', 'software', 'engineer', { t: 'to be', dim: true }],
  ['In', 'love', 'with', { t: 'dynamic', live: true }, 'sites'],
  ['and', 'gorgeous', 'pages'],
  ['that', 'mesmerize', 'the', EYE],
  ['What', 'do', 'I', 'think', ASK],
  ['Software', 'is', 'meant', 'to', 'be', 'beautiful.'],
]
// Sheets: small labelled notes, one to a cell of the bands above and below the frame (each band is
// split in four by its hairlines), staggered round it. With the first line, the facts behind it
// (clear of the cap on the top-left corner); with "gorgeous pages", what makes a page: its type,
// colours, grid and motion (filled in in the markup).
const FACTS = [
  { key: 'Degree', value: 'BS Software Engineering', top: true, col: 1 },
  { key: 'University', value: 'NUST', top: true, col: 3 },
  { key: 'Class of', value: '2028', top: false, col: 0 },
  { key: 'Based in', value: 'Islamabad', top: false, col: 2 },
]
const SPEC = [
  { key: 'Type', top: true, col: 0 },
  { key: 'Palette', top: true, col: 2 },
  { key: 'Grid', top: false, col: 1 },
  { key: 'Motion', top: false, col: 3 },
]
const PAGES_AT = 2 // the line they're for
const FACTS_IN = 1.1 // s, all of them
const FACTS_OUT = 0.35 // s
const FACT_EACH = 0.5 // of the way in: each fact's own entrance (its label, then its value)
const FACT_TICK = 0.035 // the ratchet's faint click as each value lands
const FACT_MIN_W = 150 // px: a fact's cell, at the least
const FACT_MIN_H = 60 // px
// "dynamic": heavier and leaning with the scroll's speed, settling back as it stops.
const LIVE_SPEED = 2400 // px/s: full effect
const LIVE_WEIGHT = [500, 800]
const LIVE_LEAN = 12 // deg, at full speed (forward as the page goes down)
// The last line, signed (public/icons/signature.svg, in the ink's colour), written on left to right
// in the band below the frame once the vine has started; then a nod on to the work.
const SIGN_RATIO = 1024 / 464 // the file's viewBox
const SIGN_IN = 2.4 // s, from the vine's start: the hand, then the nod
const SIGN_OUT = 0.5 // s
const SIGN_WRITE = [0.18, 0.78] // of SIGN_IN: the signature written
const SIGN_NOD = [0.72, 1] // the "see the work" nod

// The heading over the frame: "About", always; it plays along with each line. With "dynamic" it
// leans and thickens with the scroll's speed (as the word does); with "gorgeous pages" a small heart
// pops onto its top-right corner; with "the eye" it blinks; with the question it turns into a "?"
// and back; with the answer a little of the vine grows on its top-left corner.
const HEAD_PLANT = 0.0125 // the vine's scale on the heading, × its type size (px)

const SAY =
  'A software engineer to be (BS Software Engineering, NUST, class of 2028, based in Islamabad), in love with dynamic sites and gorgeous pages that mesmerize the eye. What do I think? Software is meant to be beautiful.'

// The switch to the dark grid plays on its own clock once About is reached (and back, all of it,
// on leaving): TP holds its parts, as parts of the transition (0 -> 1).
const TP = {
  plate: [0, 0.12], // the page settles to plain off-white over the laptop's screen
  seed: [0.08, 0.3], // the first tile opens at the centre
  burst: [0.28, 0.9], // tiles burst out from it to cover the screen (each takes BURST_EACH)
  fit: [0.32, 0.95], // the frame widens from the tile to the first line
  chrome: [0.82, 1], // grid lines and labels come up
}
const SWITCH_IN = 1.3 // s (after the swoosh of the dive: kept close behind it)
const SWITCH_OUT = 1.1 // s
const BURST_EACH = 0.36
// The tiles burst out in off-white and greys, and each settles into the grid's own colour as it
// lands (from this far into its burst, to a little after).
const TINT_WHITE = [243, 241, 236]
const TINTS = [TINT_WHITE, [214, 212, 206], [172, 170, 165], [124, 123, 119], [82, 81, 79]]
const BASE_RGB = [10, 10, 11] // About.css --base
const BAND_RGB = [18, 18, 20] // About.css --band
const SETTLE_FROM = 0.5 // of a tile's burst
const SETTLE_PAST = 0.03 // of the transition, after it lands (the last tile still settles by its end)
const SEED_SETTLE = [0.34, 0.72] // the first tile (the frame): white, settling as it widens
// Each tile's shade, scattered (mostly the lighter ones; the darker greys here and there).
const SHADE_OF = [
  [0, 2, 1, 3, 0],
  [3, 0, 1, 0, 2],
  [1, 4, -1, 2, 0],
  [0, 1, 0, 4, 1],
  [2, 0, 3, 0, 1],
]
const tintOf = (r, c) => TINTS[SHADE_OF[r][c]]
// The lines, on the scroll: [in from, in to, out from, out to], as parts of q.
const T = {
  slots: [
    [0.06, 0.12, 0.19, 0.22], // (a gap after the switch: the scroll is held at HOLD_AT till it's done)
    [0.22, 0.27, 0.35, 0.38],
    [0.38, 0.43, 0.5, 0.53],
    [0.53, 0.58, 0.68, 0.71], // the eyes
    [0.71, 0.75, 0.86, 0.89], // the question
    [0.89, 0.95, 2, 2], // the answer stays
  ],
  look: 0.58, // the eyes start looking around
  ask: [0.78, 0.82], // the question mark drops in
  vine: 0.95, // the vine starts growing round the frame once the last line is in
}
const FIT = 0.015 // the frame finishes refitting this far into a line's entrance
const HOLD_AT = 0.015 // arriving, the scroll is set back to here and held while the switch plays
// As the frame resizes from one line to the next, the hero's ratchet ticks, faintly: a click each
// time its width moves by another notch, a touch higher as it widens and lower as it narrows.
const TICK_NOTCH = 0.25 // × the type size
const TICK_VOLUME = 0.05 // (the hero's ratchet clicks at 0.28)
const LOOK_SPEED = 1.7 // the eyes' look around, this much faster than written
// The cap on the first line's frame: it drops onto the top-left corner, tilted, its tassel swinging.
const CAP_IN = 1 // s
const CAP_OUT = 0.35 // s
const CAP_SIZE = 2.8 // its width, × the type size
const CAP_TILT = -18 // deg
const CAP_SEAT = [0.35, 0.2] // where it sits: in from the frame's corner by this × the type size (x, y)
const VINE_IN = 1.8 // s: stalks, leaves, then the flower
const VINE_OUT = 0.9 // s: back, on scrolling up
const VINE_LAG = 0.12 // the second corner's piece starts this much later (of the growth)
const VINE_SIZE = 1.8 // the vine's scale against the type (its units are 1/100 of the type size)
const VINE_ON_EDGE = 28 // its units: each piece moves in by this, so its stalks run along the frame's edges

// Round "What do I think?": question marks (drawn here, in the type's colours) pop up all round the frame
// once its own mark has dropped in, and pop away as the line leaves.
const ASKS_IN = 1.1 // s, all of them
const ASKS_OUT = 0.4 // s
const ASKS_EACH = 0.32 // of the pop-in: each mark's own pop
const ASKS = (() => {
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const n = 18
  const order = Array.from({ length: n }, (_, i) => i).sort(() => rnd() - 0.5)
  return Array.from({ length: n }, (_, i) => {
    const size = 0.4 + rnd() ** 1.6 * 0.85 // × the type size
    return {
      at: (i + 0.15 + rnd() * 0.7) / n, // where round the frame (0 → 1, clockwise from its top-left)
      off: 0.25 + rnd() * 1.3 + size * 0.4, // out from the frame's edge, × the type size
      size,
      tilt: (rnd() * 2 - 1) * 28, // deg
      from: (order[i] / n) * (1 - ASKS_EACH), // when it pops, of the pop-in
      bob: -rnd() * 3, // s: its idle bob's phase
      tone: rnd() < 0.22 ? 'rose' : size < 0.7 ? 'dim' : 'ink', // the small ones quieter; a few in the vine's red
    }
  })
})()

const clamp01 = (v) => Math.min(1, Math.max(0, v))
const part = (q, [a, b]) => clamp01((q - a) / (b - a))
const ease = (v) => (v < 0.5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2) // cubic in-out
const out = (v) => 1 - (1 - v) ** 3
const back = (v, s = 1.6) => 1 + (s + 1) * (v - 1) ** 3 + s * (v - 1) ** 2 // overshoots, settles
const mix = (a, b, t) => a + (b - a) * t
const mixRgb = (a, b, t) => `rgb(${a.map((v, i) => Math.round(mix(v, b[i], t))).join(' ')})`
const px = (v) => Math.round(v * 10) / 10

const EYE_AT = LINES.findIndex((l) => l.includes(EYE))
const ASK_AT = LINES.findIndex((l) => l.includes(ASK))
// Settling: when the scroll comes to rest part-way between lines, it glides on to the nearest line's
// resting place (fully in, before it starts to leave), so a line is never left half in.
const SETTLE_IDLE = 200 // ms without scrolling before it counts as at rest
const SETTLE_ON = 0.25 // of the way to the next line (in the scroll's direction) that settles on it, not back
const STOPS = T.slots.map(([, inTo, outFrom], i) => {
  if (i === T.slots.length - 1) return (inTo + 1) / 2 // the last line stays: past its vine's start
  const from = i === ASK_AT ? T.ask[1] : inTo // the question's rest is with its mark in
  return (from + outFrom) / 2
})
const word = (w) => (typeof w === 'string' ? { t: w } : w)

// One piece of the vine (VINE, src/lib/vine.js): stalks, leaves, and its flower; grown from JS.
function VinePiece() {
  return (
    <g className="about__vine">
      {VINE.stalks.map(({ d }, i) => (
        <path key={i} className="about__stalk" d={d} pathLength="1" />
      ))}
      {VINE.leaves.map(({ x, y, rot, len, bud }, i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${rot})`}>
          <g className="about__leaf" transform="scale(0)">
            <path className={bud ? 'about__bud' : 'about__leaf-body'} d={leafPath(len, bud)} />
            {!bud && <path className="about__leaf-vein" d={veinPath(len)} />}
          </g>
        </g>
      ))}
      <g transform={`translate(${FLOWER.x} ${FLOWER.y})`}>
        {Array.from({ length: FLOWER.petals }, (_, i) => (
          <g key={i} className="about__petal" transform="scale(0)">
            <path className="about__petal-body" d={petalPath(FLOWER.len)} />
            <path className="about__petal-vein" d={veinPath(FLOWER.len * 0.75)} />
          </g>
        ))}
        <g className="about__heart" transform="scale(0)">
          <circle className="about__heart-out" r="8.5" />
          <circle className="about__heart-in" r="3.6" />
        </g>
      </g>
    </g>
  )
}

// A sheet's notes (placed from JS): a quiet label at the top of the cell, the value at its foot.
function Sheet({ className, items, values = {} }) {
  return (
    <div className={`about__facts ${className}`} aria-hidden="true">
      {items.map(({ key, value }) => (
        <div key={key} className="about__fact">
          <span className="about__fact-key">
            <span>{key}</span>
          </span>
          <span className="about__fact-value">
            <span>{values[key] ?? value}</span>
          </span>
        </div>
      ))}
    </div>
  )
}

// What "gorgeous pages" are made of, drawn small: this site's own type, colours, grid and motion.
const SPEC_VALUES = {
  Type: (
    <>
      <span className="about__spec-aa">Aa</span> Cabinet Grotesk
    </>
  ),
  Palette: (
    <span className="about__spec-row">
      <i className="about__swatch" style={{ background: '#0a0a0b' }} />
      <i className="about__swatch" style={{ background: '#f3f1ec' }} />
      <i className="about__swatch" style={{ background: '#9e1636' }} />
    </span>
  ),
  Grid: (
    <span className="about__spec-row">
      <svg className="about__spec-art" viewBox="0 0 60 20">
        {Array.from({ length: 6 }, (_, i) => (
          <rect key={i} x={i * 10 + 1} y="1" width="8" height="18" rx="1" />
        ))}
      </svg>
      6 col
    </span>
  ),
  Motion: (
    <span className="about__spec-row">
      <svg className="about__spec-art" viewBox="0 0 60 20">
        <path className="about__spec-axis" d="M2 18H58" />
        <path d="M2 18C24 18 36 2 58 2" />
        <circle cx="58" cy="2" r="2.2" />
      </svg>
      ease-out
    </span>
  ),
}

export default function About({ onHold, onSettle }) {
  const rootRef = useRef(null)
  // Read through a ref, so a new callback never restarts the effect.
  const onHoldRef = useRef(onHold)
  const onSettleRef = useRef(onSettle)
  useEffect(() => {
    onHoldRef.current = onHold
    onSettleRef.current = onSettle
  }, [onHold, onSettle])

  useEffect(() => {
    const root = rootRef.current
    const stage = root.closest('.stage')
    if (!stage) return undefined
    const $ = (s) => root.querySelector(s)
    const $$ = (s) => [...root.querySelectorAll(s)]
    const plate = $('.about__plate')
    const svg = $('.about__grid')
    const frameRect = $('.about__frame-cell')
    const backRect = $('.about__back')
    const linesPath = $('.about__lines')
    const crossPath = $('.about__cross')
    const frame = $('.about__frame')
    const caret = $('.about__caret')
    const labels = $$('.about__label')
    const head = $('.about__label')
    const headWord = $('.about__head-word')
    const headPlant = $('.about__head-plant')
    const lines = $$('.about__line').map((el) => ({
      el,
      words: [...el.querySelectorAll('.about__wi')],
    }))
    const ask = $('.about__ask')
    const vineLayer = $('.about__vines')
    const capEl = $('.about__cap')
    const liveEl = $('.about__live')
    const signLayer = $('.about__sign')
    const nodEl = $('.about__nod')
    const capHat = $('.about__hat')
    const capTassel = $('.about__tassel')
    const askLayer = $('.about__asks')
    const askMarks = $$('.about__qm')
    // The frame's two corners' vines, then the heading's.
    const vines = [...$$('.about__vines .about__vine'), $('.about__head-plant .about__vine')].map((g) => ({
      g,
      stalks: [...g.querySelectorAll('.about__stalk')],
      leaves: [...g.querySelectorAll('.about__leaf')],
      petals: [...g.querySelectorAll('.about__petal')],
      heart: g.querySelector('.about__heart'),
    }))
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // The cells around the frame: a 5 × 5 grid, the frame in the middle.
    const cells = []
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        if (r === 2 && c === 2) continue
        const el = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
        const band = r === 2 || c === 2
        el.setAttribute('class', `about__cell${band ? ' is-band' : ''}`)
        svg.insertBefore(el, frameRect)
        const d = Math.max(Math.abs(r - 2), Math.abs(c - 2)) // ring: 1 next to the frame, 2 outside
        const jitter = ((r * 7 + c * 3) % 5) * 0.005 // not all at once
        const at = TP.burst[0] + (d - 1) * 0.2 + jitter * 6
        const tint = tintOf(r, c)
        const settle = [at + BURST_EACH * SETTLE_FROM, at + BURST_EACH + SETTLE_PAST]
        cells.push({ el, r, c, d, span: [at, at + BURST_EACH], tint, settle, to: band ? BAND_RGB : BASE_RGB })
      }
    }

    // The eyes: they look around, then at us, and start.
    const eye = $('.about__eye')
    const pupils = eye.querySelectorAll('.about__pupil')
    const whites = eye.querySelectorAll('.about__white')
    gsap.set(pupils, { x: 6, y: 0 })
    const look = gsap
      .timeline({ paused: true })
      .to(pupils, { x: -8, y: 1, duration: 0.38, ease: 'power2.inOut' })
      .to(pupils, { x: 7, y: -4, duration: 0.42, ease: 'power2.inOut' }, '+=0.35')
      .to(pupils, { x: 9, y: 2, duration: 0.28, ease: 'power2.inOut' }, '+=0.3')
      .to(pupils, { x: 0, y: 0, duration: 0.3, ease: 'power3.out' }, '+=0.45') // at us
      .addLabel('start', '+=0.18')
      .to(
        whites,
        { scaleX: 1.05, scaleY: 1.12, transformOrigin: '50% 50%', duration: 0.18, ease: 'back.out(3)' },
        'start',
      )
      .to(pupils, { scale: 0.6, transformOrigin: '50% 50%', duration: 0.18, ease: 'back.out(3)' }, 'start')
      .to(eye, { y: -3, duration: 0.12, ease: 'power2.out', yoyo: true, repeat: 1 }, 'start')
    let looked = false

    // Sizes, per viewport.
    let geo = null
    const measure = () => {
      const vw = root.clientWidth
      const vh = root.clientHeight
      const a = Math.min(150, Math.max(40, vw * 0.085)) // the side bands' width
      let fs = Math.min(68, Math.max(26, vw * 0.046))
      root.style.setProperty('--about-fs', `${fs}px`)
      for (const l of lines) l.el.style.display = 'block'
      ask.style.transform = 'none'
      let widths = lines.map((l) => l.el.offsetWidth)
      const askW = ask.offsetWidth
      for (const l of lines) l.el.style.display = ''
      // Everything scales with the type: shrink it if the widest line would not fit.
      const pad = (f) => f * 1.1
      const room = vw - 2 * a - 24
      const widest = Math.max(...widths) + 2 * pad(fs)
      let k = 1
      if (widest > room) {
        k = room / widest
        fs *= k
        root.style.setProperty('--about-fs', `${fs}px`)
      }
      widths = widths.map((w) => w * k)
      const fh = fs * 2.6
      const frameW = widths.map((w) => w + 2 * pad(fs))
      const askFrameW = frameW[ASK_AT] - askW * k // the question before its mark
      // The frame's width through the scroll: [q, width] keys, eased between.
      const keys = [[0, frameW[0]]]
      for (let i = 1; i < LINES.length; i++) {
        const to = i === ASK_AT ? askFrameW : frameW[i]
        keys.push([T.slots[i - 1][2], frameW[i - 1]], [T.slots[i][0] + FIT, to])
        if (i === ASK_AT) keys.push([T.ask[0], askFrameW], [T.ask[1], frameW[i]])
      }
      geo = {
        vw,
        vh,
        a,
        b: fh * 0.8,
        fh,
        fs,
        keys,
        askW: askW * k,
        headFs: parseFloat(getComputedStyle(head).fontSize),
      }
    }
    const widthAt = (q) => {
      const { keys } = geo
      if (q <= keys[0][0]) return keys[0][1]
      for (let i = 1; i < keys.length; i++) {
        const [q1, w1] = keys[i]
        if (q <= q1) {
          const [q0, w0] = keys[i - 1]
          return q1 === q0 ? w1 : mix(w0, w1, ease((q - q0) / (q1 - q0)))
        }
      }
      return keys[keys.length - 1][1]
    }

    // The vine: grown from v (0 → 1); each corner's piece a little apart from the other.
    const grow = { v: 0 }
    let growing = null
    const r2 = (v) => Math.round(v * 100) / 100
    // Round the frame's top-left and bottom-right corners (the cell the sentence sits in), sized
    // with the type.
    let frameBox = null // [x0, y0, x1, y1], set by render
    const placeVines = () => {
      if (!frameBox || !geo) return
      const [x0, y0, x1, y1] = frameBox
      const u = Math.round(geo.fs * VINE_SIZE) / 100
      const inset = `scale(${u}) translate(${VINE_ON_EDGE} ${VINE_ON_EDGE})`
      vines[0].g.setAttribute('transform', `translate(${px(x0)} ${px(y0)}) ${inset}`)
      vines[1].g.setAttribute('transform', `translate(${px(x1)} ${px(y1)}) rotate(180) ${inset}`)
      const hu = Math.round(geo.headFs * HEAD_PLANT * 100) / 100
      vines[2].g.setAttribute('transform', `scale(${hu}) translate(${VINE_ON_EDGE * 0.4} ${VINE_ON_EDGE * 0.4})`)
    }
    const drawVines = () => {
      vineLayer.style.visibility = grow.v > 0 ? 'visible' : 'hidden'
      headPlant.style.visibility = vineLayer.style.visibility
      if (grow.v <= 0) return
      placeVines()
      vines.forEach(({ stalks, leaves, petals, heart }, n) => {
        const lag = n * VINE_LAG // each piece a little after the last
        const v = clamp01((grow.v - lag) / (1 - lag))
        VINE.stalks.forEach(({ at }, i) => {
          const p = out(part(v, at))
          stalks[i].style.strokeDashoffset = String(r2(1 - p))
          stalks[i].style.opacity = p > 0 ? '1' : '0'
        })
        VINE.leaves.forEach(({ at }, i) => {
          const p = part(v, at)
          leaves[i].setAttribute('transform', `scale(${r2(p > 0 ? back(p, 1.4) : 0)})`)
        })
        const [b0, b1] = VINE.bloom
        const span = (b1 - b0) * 0.55
        petals.forEach((el, i) => {
          const s = b0 + (i / FLOWER.petals) * (b1 - b0 - span)
          const p = part(v, [s, s + span])
          const turn = FLOWER.turn + (i * 360) / FLOWER.petals - (1 - out(p)) * 45 // unfurling
          el.setAttribute('transform', `rotate(${r2(turn)}) scale(${r2(p > 0 ? 0.15 + 0.85 * back(p, 1.2) : 0)})`)
        })
        const h = part(v, [b1 - 0.1, 1])
        heart.setAttribute('transform', `scale(${r2(h > 0 ? back(h, 2) : 0)})`)
      })
    }
    const growTo = (want) => {
      if (growing?.vars.v === want || (!growing && grow.v === want)) return
      growing?.kill()
      if (reduced) {
        grow.v = want
        drawVines()
        return
      }
      growing = gsap.to(grow, {
        v: want,
        duration: (want ? VINE_IN : VINE_OUT) * Math.abs(want - grow.v),
        ease: 'none', // its parts ease themselves
        onUpdate: drawVines,
        onComplete: () => {
          growing = null
        },
      })
    }

    // The frame's resize ticks (see TICK_NOTCH). Only between lines (on), not as it opens from the
    // seed; a fast scroll crossing several notches in one frame clicks once.
    const ratchet = reduced ? { click() {}, close() {} } : createRatchet()
    let notchW = null
    let lastTick = 0
    let tickGeo = null
    let resizedAt = -Infinity
    const onWindowResize = () => {
      resizedAt = performance.now()
    }
    window.addEventListener('resize', onWindowResize)
    const tickResize = (w, on) => {
      if (!on || !geo) {
        notchW = null
        return
      }
      // A new layout (the window resizing, the font arriving): the frame jumps, but nothing ticks.
      // (Renders during a resize can still use the old layout, so the window gets a moment to settle.)
      if (notchW === null || geo !== tickGeo || performance.now() - resizedAt < 400) {
        notchW = w
        tickGeo = geo
        return
      }
      const notch = geo.fs * TICK_NOTCH
      const moved = w - notchW
      if (Math.abs(moved) < notch) return
      notchW += Math.trunc(moved / notch) * notch
      const now = performance.now()
      if (now - lastTick < RATCHET_MIN_GAP * 1000) return
      lastTick = now
      const j = 1 + (Math.random() * 2 - 1) * 0.04 // not a machine
      ratchet.click({ rate: (moved > 0 ? 1.06 : 0.92) * j, volume: TICK_VOLUME * j })
    }

    let lastQ = 0
    const sw = { tp: 0 } // the switch's progress
    let holding = false
    const release = () => {
      if (!holding) return
      holding = false
      onHoldRef.current?.(false)
    }

    // The cap: c (0 → 1) drops it onto the frame's top-left corner and swings its tassel.
    const cap = { c: 0 }
    let capping = null
    const placeCap = () => {
      capEl.style.visibility = cap.c > 0 ? 'visible' : 'hidden'
      if (cap.c <= 0 || !frameBox || !geo) return
      const { fs } = geo
      const d = part(cap.c, [0, 0.45])
      const e = d > 0 ? back(d, 1.3) : 0
      const s = Math.round(((fs * CAP_SIZE) / 200) * 1000) / 1000 // drawn 200 wide
      const lift = (1 - e) * fs * 1.4
      const rot = mix(-55, CAP_TILT, e)
      capEl.style.opacity = String(px(Math.min(1, d * 3) * 10) / 10)
      capHat.setAttribute(
        'transform',
        `translate(${px(frameBox[0] + fs * CAP_SEAT[0])} ${px(frameBox[1] + fs * CAP_SEAT[1] - lift)}) rotate(${px(rot)}) scale(${s}) translate(-100 -78)`,
      )
      // The tassel: swung out as it lands, then dying away.
      const w = part(cap.c, [0.4, 1])
      const swing = w > 0 ? 24 * Math.exp(-3.2 * w) * Math.sin(w * Math.PI * 4.5) : -12 * (1 - e)
      capTassel.setAttribute('transform', `rotate(${px(swing)} 168 52)`)
    }
    const capTo = (want) => {
      if (capping?.vars.c === want || (!capping && cap.c === want)) return
      capping?.kill()
      if (reduced) {
        cap.c = want
        placeCap()
        return
      }
      capping = gsap.to(cap, {
        c: want,
        duration: (want ? CAP_IN : CAP_OUT) * Math.abs(want - cap.c),
        ease: 'none',
        onUpdate: placeCap,
        onComplete: () => {
          capping = null
        },
      })
    }
    // The question marks round the frame: a (0 → 1) pops them in, one after another.
    const asks = { a: 0 }
    let asking = null
    const placeAsks = () => {
      askLayer.style.visibility = asks.a > 0 ? 'visible' : 'hidden'
      if (asks.a <= 0 || !frameBox || !geo) return
      const { fs, vw, vh } = geo
      const [x0, y0, x1, y1] = frameBox
      const cx = (x0 + x1) / 2
      const cy = (y0 + y1) / 2
      ASKS.forEach((m, i) => {
        const el = askMarks[i]
        const p = part(asks.a, [m.from, m.from + ASKS_EACH])
        if (p <= 0) {
          el.style.opacity = '0'
          return
        }
        // Round the frame, grown by this mark's offset: along the top, down the right, back along
        // the bottom, up the left.
        const size = m.size * fs
        const hx = (x1 - x0) / 2 + m.off * fs
        const hy = (y1 - y0) / 2 + m.off * fs
        let d = m.at * 4 * (hx + hy)
        let x
        let y
        if (d < 2 * hx) [x, y] = [-hx + d, -hy]
        else if ((d -= 2 * hx) < 2 * hy) [x, y] = [hx, -hy + d]
        else if ((d -= 2 * hy) < 2 * hx) [x, y] = [hx - d, hy]
        else [x, y] = [-hx, hy - (d - 2 * hx)]
        const edge = size / 2 + 8
        x = Math.min(vw - edge, Math.max(edge, cx + x))
        y = Math.min(vh - edge, Math.max(edge, cy + y))
        const e = back(p, 2.4)
        el.style.width = `${px(size)}px`
        el.style.opacity = String(px(Math.min(1, p * 4) * 10) / 10)
        el.style.transform = `translate(${px(x - size / 2)}px, ${px(y - size / 2)}px) rotate(${px(m.tilt + (1 - out(p)) * -40)}deg) scale(${r2(e)})`
      })
    }
    const asksTo = (want) => {
      if (asking?.vars.a === want || (!asking && asks.a === want)) return
      asking?.kill()
      if (reduced) {
        asks.a = want
        placeAsks()
        return
      }
      asking = gsap.to(asks, {
        a: want,
        duration: (want ? ASKS_IN : ASKS_OUT) * Math.abs(want - asks.a),
        ease: 'none', // each mark eases its own pop
        onUpdate: placeAsks,
        onComplete: () => {
          asking = null
        },
      })
    }
    // A sheet (see FACTS): f (0 → 1) brings its notes in one after another, each into its cell.
    const makeSheet = (layer, items) => {
      const notes = [...layer.querySelectorAll('.about__fact')].map((el) => ({
        el,
        key: el.querySelector('.about__fact-key > span'),
        value: el.querySelector('.about__fact-value > span'),
        landed: false,
      }))
      const st = { f: 0 }
      let tween = null
      const place = () => {
        layer.style.visibility = st.f > 0 ? 'visible' : 'hidden'
        if (st.f <= 0 || !frameBox || !geo) return
        const [x0, y0, x1, y1] = frameBox
        const { b, vh } = geo
        // A quarter of the frame's width each, in the bands. Where that's too tight (a phone), the
        // frame's full width, stacked in the tall cells just outside the bands: two above, two below.
        const wide = (x1 - x0) / 4 >= FACT_MIN_W && b >= FACT_MIN_H
        const cw = (x1 - x0) / 4
        const by0 = Math.max(0, Math.round(y0 - b)) // the bands' outer edges
        const by1 = Math.min(vh, Math.round(y1 + b))
        items.forEach((item, i) => {
          const n = notes[i]
          let cx0 = x0
          let cx1 = x1
          let cy0
          if (wide) {
            // Its cell, between the hairlines (as the grid draws them, on whole pixels).
            cx0 = Math.round(x0 + cw * item.col)
            cx1 = Math.round(x0 + cw * (item.col + 1))
            cy0 = item.top ? by0 : y1
          } else {
            const j = items.filter((o) => o.top === item.top).indexOf(item) // its place in its pair
            cy0 = item.top ? by0 - (2 - j) * FACT_MIN_H : by1 + j * FACT_MIN_H
          }
          const cy1 = wide ? (item.top ? y0 : by1) : cy0 + FACT_MIN_H
          n.el.style.transform = `translate(${cx0}px, ${cy0}px)`
          n.el.style.width = `${cx1 - cx0}px`
          n.el.style.height = `${cy1 - cy0}px`
          const from = (i / items.length) * (1 - FACT_EACH)
          const k = out(part(st.f, [from, from + FACT_EACH * 0.7]))
          const v = out(part(st.f, [from + FACT_EACH * 0.3, from + FACT_EACH]))
          n.key.style.transform = `translateY(${px((1 - k) * 110)}%)`
          n.value.style.transform = `translateY(${px((1 - v) * 110)}%)`
          // A faint click as each value lands (only on the way in).
          const landed = v >= 1
          if (landed && !n.landed && tween?.vars.f === 1) ratchet.click({ rate: 1.08 + i * 0.03, volume: FACT_TICK })
          n.landed = landed
        })
      }
      const to = (want) => {
        if (tween?.vars.f === want || (!tween && st.f === want)) return
        tween?.kill()
        if (reduced) {
          st.f = want
          place()
          return
        }
        tween = gsap.to(st, {
          f: want,
          duration: (want ? FACTS_IN : FACTS_OUT) * Math.abs(want - st.f),
          ease: 'none', // each note eases its own entrance
          onUpdate: place,
          onComplete: () => {
            tween = null
          },
        })
      }
      return { place, to, on: () => st.f > 0, kill: () => tween?.kill() }
    }
    const factSheet = makeSheet($('.about__facts.is-facts'), FACTS)
    const specSheet = makeSheet($('.about__facts.is-spec'), SPEC)

    // "dynamic" (see LIVE_SPEED): the scroll's speed, eased, sets its weight and lean. Only while
    // its line is up; it lets go of its styles once it has settled.
    let lastY = window.scrollY
    let lastT = performance.now()
    let lean = 0
    let leaning = false
    const liveTick = () => {
      const now = performance.now()
      const dt = Math.max(1, now - lastT) / 1000
      const speed = (window.scrollY - lastY) / dt
      lastY = window.scrollY
      lastT = now
      const [l0, , , l3] = T.slots[1]
      const on = lastQ > l0 && lastQ < l3 && !holding
      const want = on ? Math.max(-1, Math.min(1, speed / LIVE_SPEED)) : 0
      lean += (want - lean) * (Math.abs(want) > Math.abs(lean) ? 0.25 : 0.08) // quick to lean, slow to settle
      if (Math.abs(lean) < 0.004 && want === 0) {
        if (leaning) {
          liveEl.style.fontWeight = ''
          liveEl.style.transform = ''
          headWord.style.fontWeight = ''
          headWord.style.transform = ''
          leaning = false
        }
        lean = 0
        return
      }
      leaning = true
      const weight = String(Math.round(mix(LIVE_WEIGHT[0], LIVE_WEIGHT[1], Math.abs(lean))))
      const skew = `skewX(${px(-LIVE_LEAN * lean)}deg)`
      for (const el of [liveEl, headWord]) {
        el.style.fontWeight = weight
        el.style.transform = skew
      }
    }
    if (!reduced) gsap.ticker.add(liveTick)

    // The signature (see SIGN_RATIO): s (0 → 1) writes it, then nods on to the work.
    const sign = { s: 0 }
    let signing = null
    const placeSign = () => {
      signLayer.style.visibility = sign.s > 0 ? 'visible' : 'hidden'
      if (sign.s <= 0 || !frameBox || !geo) return
      const [x0, , x1, y1] = frameBox
      const { b, vw, vh, fs } = geo
      const by1 = Math.min(vh, Math.round(y1 + b))
      const wide = (x1 - x0) / 4 >= FACT_MIN_W && b >= FACT_MIN_H
      // In the band below the frame, at its left (the vine has the right); below the band on a phone.
      const h = wide ? b * 0.7 : Math.min(80, (vh - by1) * 0.35)
      const top = wide ? y1 + (b - h) / 2 : by1 + 6
      const left = wide ? x0 + fs * 0.2 : x0
      signLayer.style.transform = `translate(${px(left)}px, ${px(top)}px)`
      signLayer.style.height = `${px(h)}px`
      signLayer.style.width = `${px(h * SIGN_RATIO)}px`
      // Written on: a soft edge sweeping left to right (as the hand moves).
      const w = ease(part(sign.s, SIGN_WRITE))
      signLayer.style.setProperty('--write', `${px(w * 112 - 6)}%`)
      // The nod: in the cell below, centred, rising in.
      const n = out(part(sign.s, SIGN_NOD))
      nodEl.style.opacity = String(px(n * 10) / 10)
      const ny = wide ? (by1 + vh) / 2 : Math.min(vh - 40, top + h + 40)
      nodEl.style.transform = `translate(${px(vw / 2)}px, ${px(ny + (1 - n) * 12)}px) translate(-50%, -50%)`
    }
    const signTo = (want) => {
      if (signing?.vars.s === want || (!signing && sign.s === want)) return
      signing?.kill()
      if (reduced) {
        sign.s = want
        placeSign()
        return
      }
      signing = gsap.to(sign, {
        s: want,
        duration: (want ? SIGN_IN : SIGN_OUT) * Math.abs(want - sign.s),
        ease: 'none', // its parts ease themselves
        onUpdate: placeSign,
        onComplete: () => {
          signing = null
        },
      })
    }
    // The nav's colours (Nav.css): dark once About's grid covers the page. Not while the Toolkit's
    // light sheet has them (it set 'light' and gives them back when it goes).
    const setSurface = (v) => {
      const html = document.documentElement
      if (html.dataset.surface === 'light') return
      if (v) html.dataset.surface = v
      else delete html.dataset.surface
    }
    let switching = null
    const render = (q = lastQ) => {
      // While the hero's dive plays on its own, About hasn't been reached, whatever the scroll says.
      if (stageState.diving) q = 0
      lastQ = q
      // Reaching About plays the switch through; leaving plays it back, whatever the scroll does.
      const want = q > 0 ? 1 : 0
      if (switching?.vars.tp !== want && sw.tp !== want) {
        switching?.kill()
        switching = gsap.to(sw, {
          tp: want,
          duration: (want ? SWITCH_IN : SWITCH_OUT) * Math.abs(want - sw.tp),
          ease: 'none', // its parts ease themselves
          onUpdate: () => render(),
          onComplete: () => {
            switching = null
            release()
          },
        })
        if (!want) release()
        // Arriving: however fast the scroll came in, it's set back to just inside About and held
        // there until the switch is done, so the first line is never skipped. (After the tween
        // exists: moving the scroll renders again, and that must not start a second one.)
        if (want && !reduced && !holding) {
          holding = true
          onHoldRef.current?.(true, start() + window.innerHeight * ABOUT_RUN * HOLD_AT)
          q = lastQ = HOLD_AT
        }
      }
      const tp = reduced ? want : sw.tp
      if (reduced) sw.tp = want
      root.style.visibility = tp > 0 ? 'visible' : 'hidden'
      if (tp <= 0) {
        setSurface(null)
        return
      }
      if (!geo) measure()
      const { vw, vh, a, b, fh, askW } = geo
      plate.style.opacity = String(px(ease(part(tp, TP.plate)) * 100) / 100)

      // The frame: a square seed, then as wide as its line.
      const seed = part(tp, TP.seed)
      const side = fh * (seed > 0 ? back(seed, 1.2) : 0)
      const fit = ease(part(tp, TP.fit))
      const w = fit > 0 ? mix(fh, widthAt(q), fit) : side
      const h = fit > 0 ? fh : side
      // Every edge of the grid on a whole pixel: the cells are drawn with crisp edges, and a
      // fractional edge snaps differently in two neighbouring cells, opening a 1px seam that
      // flickers (the off-white plate shows through) as the frame resizes.
      const fx0 = Math.round((vw - w) / 2)
      const fy0 = Math.round((vh - h) / 2)
      const fx1 = Math.round((vw + w) / 2)
      const fy1 = Math.round((vh + h) / 2)
      const fw = fx1 - fx0
      const fhh = fy1 - fy0
      frameBox = [fx0, fy0, fx1, fy1]
      tickResize(fw, fit >= 1)
      frameRect.setAttribute('x', fx0)
      frameRect.setAttribute('y', fy0)
      frameRect.setAttribute('width', Math.max(0, fw))
      frameRect.setAttribute('height', Math.max(0, fhh))
      frameRect.style.fill = mixRgb(TINT_WHITE, BASE_RGB, ease(part(tp, SEED_SETTLE)))

      // The grid around it, each cell bursting out from near the centre to its place.
      const xs = [0, Math.max(0, Math.round(fx0 - a)), fx0, fx1, Math.min(vw, Math.round(fx1 + a)), vw]
      const ys = [0, Math.max(0, Math.round(fy0 - b)), fy0, fy1, Math.min(vh, Math.round(fy1 + b)), vh]
      let covered = 0
      for (const cell of cells) {
        const bp = part(tp, cell.span)
        covered += bp
        if (bp <= 0) {
          cell.el.setAttribute('width', 0)
          continue
        }
        const { r, c, d } = cell
        const s0 = fh * (d === 1 ? 0.55 : 0.3) * out(Math.min(1, bp / 0.25))
        const p0x = vw / 2 + (c - 2) * fh * (d === 1 ? 1 : 0.9) + Math.sign(c - 2) * w * 0.15
        const p0y = vh / 2 + (r - 2) * fh * 0.95
        const e = ease(bp)
        const gap = 7 * (1 - e)
        // Edges, not sizes, rounded: then two landed neighbours share the exact same edge.
        const x = Math.round(mix(p0x - s0 / 2, xs[c], e) + gap)
        const y = Math.round(mix(p0y - s0 / 2, ys[r], e) + gap)
        const x1 = Math.round(mix(p0x + s0 / 2, xs[c + 1], e) - gap)
        const y1 = Math.round(mix(p0y + s0 / 2, ys[r + 1], e) - gap)
        cell.el.setAttribute('x', x)
        cell.el.setAttribute('y', y)
        cell.el.setAttribute('width', Math.max(0, x1 - x))
        cell.el.setAttribute('height', Math.max(0, y1 - y))
        cell.el.style.fill = mixRgb(cell.tint, cell.to, ease(part(tp, cell.settle)))
      }
      // The page reads as dark once the burst is mostly over: the nav turns light.
      // Once every cell has landed, a dark backing goes in behind them: at fractional display
      // scaling (125%, 150%) two cells' shared edge can still part by a pixel as the frame resizes,
      // and the seam must show dark, not the off-white plate.
      backRect.style.visibility = covered >= cells.length - 0.001 ? 'visible' : 'hidden'
      setSurface(covered / cells.length > 0.6 ? 'dark' : null)

      // Hairlines on every edge, a few within the bands, and a cross on each corner of the frame.
      const chrome = ease(part(tp, TP.chrome))
      svg.style.setProperty('--chrome', chrome)
      if (chrome > 0) {
        let d = ''
        // (Whole pixels too, or a hairline hops between two pixels as the frame resizes.)
        for (const x of xs.slice(1, 5)) d += `M${x} 0V${vh}`
        for (const y of ys.slice(1, 5)) d += `M0 ${y}H${vw}`
        for (const f of [0.25, 0.5, 0.75]) {
          const x = Math.round(fx0 + fw * f)
          d += `M${x} ${ys[1]}V${fy0}M${x} ${fy1}V${ys[4]}`
        }
        const my = Math.round((fy0 + fy1) / 2)
        d += `M${xs[1]} ${my}H${fx0}M${fx1} ${my}H${xs[4]}`
        linesPath.setAttribute('d', d)
        const k = 6
        let x2 = ''
        for (const [x, y] of [
          [fx0, fy0],
          [fx1, fy0],
          [fx0, fy1],
          [fx1, fy1],
        ]) {
          x2 += `M${x - k} ${y}H${x + k}M${x} ${y - k}V${y + k}`
        }
        crossPath.setAttribute('d', x2)
      }
      for (const el of labels) {
        el.style.opacity = String(chrome)
        // Centred in the cell above the bands.
        el.style.transform = `translate(-50%, -50%) translateY(${px(ys[1] / 2)}px)`
      }

      // The text, in the frame (which clips it).
      frame.style.transform = `translate(${fx0}px, ${fy0}px)`
      frame.style.width = `${Math.max(0, fw)}px`
      frame.style.height = `${Math.max(0, fhh)}px`
      caret.style.opacity = String(seed * (1 - part(q, [T.slots[0][0], T.slots[0][0] + 0.02])))
      lines.forEach((line, i) => {
        const [i0, i1, o0, o1] = T.slots[i]
        const pin = part(q, [i0, i1])
        const pout = part(q, [o0, o1])
        const on = pin > 0 && pout < 1 && fit > 0.6 // no words until the frame is open
        line.el.style.display = on ? 'block' : ''
        if (!on) return
        const n = line.words.length
        const st = n > 1 ? Math.min(0.14, 0.5 / (n - 1)) : 0
        const len = 1 - (n - 1) * st
        line.words.forEach((el, k) => {
          const ein = ease(part(pin, [k * st, k * st + len]))
          const eout = ease(part(pout, [k * st, k * st + len]))
          el.style.transform = `translateY(${px((1 - ein) * 110 - eout * 110)}%)`
        })
      })
      // The heading plays along with the line that's up (see HEAD_PLANT): from halfway into it
      // until it starts to leave. (The lean is liveTick's; the plant grows with the vine.)
      const up = (i) => q >= (T.slots[i][0] + T.slots[i][1]) / 2 && q < T.slots[i][2]
      head.classList.toggle('is-love', up(PAGES_AT))
      head.classList.toggle('is-blink', up(EYE_AT))
      head.classList.toggle('is-ask', up(ASK_AT))
      // The question mark: dropped in with a tilt, the line shifting to make room.
      const ap = part(q, T.ask)
      const ae = ap > 0 ? back(ap, 2.2) : 0
      ask.style.opacity = ap > 0 ? '1' : '0'
      ask.style.transform = `translateY(${px((1 - ae) * -0.9)}em) rotate(${px((1 - ae) * -28)}deg)`
      ask.classList.toggle('is-wobble', ap >= 1)
      lines[ASK_AT].el.style.setProperty('--shift', `${px((askW / 2) * (1 - ease(ap)))}px`)
      growTo(q >= T.vine ? 1 : 0)
      if (grow.v > 0) placeVines()
      const [c0, c1, c2] = T.slots[0]
      capTo(q >= (c0 + c1) / 2 && q < c2 ? 1 : 0) // while the first line is up
      if (cap.c > 0) placeCap()
      factSheet.to(q >= (c0 + c1) / 2 && q < c2 ? 1 : 0) // with it
      if (factSheet.on()) factSheet.place()
      const [g0, g1, g2] = T.slots[PAGES_AT]
      specSheet.to(q >= (g0 + g1) / 2 && q < g2 ? 1 : 0) // with "gorgeous pages"
      if (specSheet.on()) specSheet.place()
      signTo(q >= T.vine ? 1 : 0)
      if (sign.s > 0) placeSign()
      asksTo(q >= T.ask[1] && q < T.slots[ASK_AT][2] ? 1 : 0) // once its mark is in, till the line leaves
      if (asks.a > 0) placeAsks()

      // The eyes: their look around plays once the line is in, and rewinds if we go back.
      if (q >= T.look && !looked) {
        looked = true
        if (reduced) look.progress(1)
        else look.timeScale(LOOK_SPEED).play()
      } else if (q < T.slots[EYE_AT][0] && looked) {
        looked = false
        look.timeScale(3).reverse()
      }
    }

    const start = () => stage.offsetTop + window.innerHeight * HERO_RUN
    const trigger = ScrollTrigger.create({
      trigger: stage,
      start,
      end: () => start() + window.innerHeight * ABOUT_RUN,
      onUpdate: (self) => render(self.progress),
      onRefresh: (self) => {
        geo = null
        render(self.progress)
      },
    })
    // Settling onto a line (see STOPS): once the scroll has been still a moment, and not while a
    // finger is still on the screen, a hold is on, or the dive is playing.
    // It goes the way the scroll was going: on to the next line once a little way towards it, else
    // back to the one just left; and never when on the way out of About (above its first line going
    // up, or past its last), so leaving is never pulled back.
    let settleTimer = 0
    let touching = false
    let dir = 0
    let scrollWas = window.scrollY
    const settle = () => {
      if (touching || holding || stageState.diving) return
      const q = trigger.progress
      const last = STOPS.length - 1
      if (q <= HOLD_AT + 0.01 || q >= STOPS[last] || trigger.progress >= 1) return
      let stop
      if (q < STOPS[0]) {
        if (dir < 0) return
        stop = STOPS[0]
      } else {
        let i = 0
        while (i < last - 1 && q >= STOPS[i + 1]) i++
        const a = STOPS[i]
        const b = STOPS[i + 1]
        const f = (q - a) / (b - a)
        stop = dir < 0 ? (f < 1 - SETTLE_ON ? a : b) : f > SETTLE_ON ? b : a
      }
      const y = trigger.start + stop * (trigger.end - trigger.start)
      if (Math.abs(y - window.scrollY) < 2) return
      onSettleRef.current?.(y)
    }
    const onScroll = () => {
      const y = window.scrollY
      if (y !== scrollWas) dir = Math.sign(y - scrollWas)
      scrollWas = y
      clearTimeout(settleTimer)
      settleTimer = setTimeout(settle, SETTLE_IDLE)
    }
    const onTouch = (e) => {
      touching = e.type === 'touchstart'
      if (!touching) onScroll()
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('touchstart', onTouch, { passive: true })
    window.addEventListener('touchend', onTouch, { passive: true })
    window.addEventListener('touchcancel', onTouch, { passive: true })

    // The type's widths change once the web font is in.
    document.fonts?.ready.then(() => {
      geo = null
      render(trigger.progress)
    })

    return () => {
      trigger.kill()
      look.kill()
      switching?.kill()
      growing?.kill()
      capping?.kill()
      asking?.kill()
      factSheet.kill()
      specSheet.kill()
      signing?.kill()
      gsap.ticker.remove(liveTick)
      clearTimeout(settleTimer)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('touchstart', onTouch)
      window.removeEventListener('touchend', onTouch)
      window.removeEventListener('touchcancel', onTouch)
      release()
      ratchet.close()
      window.removeEventListener('resize', onWindowResize)
      delete document.documentElement.dataset.surface
    }
  }, [])

  return (
    <section ref={rootRef} className="about" aria-label="About">
      <p className="about__sr">{SAY}</p>
      <div className="about__plate" aria-hidden="true" />
      <svg className="about__grid" aria-hidden="true">
        <rect className="about__back" width="100%" height="100%" />
        <rect className="about__cell about__frame-cell" />
        <path className="about__lines" />
        <path className="about__cross" />
      </svg>
      <p className="about__label" aria-hidden="true">
        <span className="about__head-word">About</span>
        <span className="about__head-ask">?</span>
        <svg className="about__love" viewBox="0 0 24 22">
          <path d="M12 21C5 15.5 1 11.6 1 7.2 1 3.8 3.6 1.2 6.9 1.2c2.1 0 3.9 1.1 5.1 2.8 1.2-1.7 3-2.8 5.1-2.8 3.3 0 5.9 2.6 5.9 6 0 4.4-4 8.3-11 13.8Z" />
        </svg>
        <svg className="about__head-plant">
          <VinePiece />
        </svg>
      </p>
      <div className="about__frame" aria-hidden="true">
        <span className="about__caret" />
        {LINES.map((line, i) => (
          <p key={i} className="about__line">
            {line.map((raw, k) => {
              if (raw === ASK) {
                return (
                  <span key={k} className="about__ask">
                    ?
                  </span>
                )
              }
              const gap = k > 0 ? ' ' : ''
              if (raw === EYE) {
                return (
                  <span key={k}>
                    {gap}
                    <span className="about__w">
                      <span className="about__wi">
                        <svg className="about__eye" viewBox="12 5 76 70">
                          <ellipse className="about__white" cx="64" cy="40" rx="19" ry="33" />
                          <ellipse className="about__white" cx="34" cy="40" rx="19" ry="33" />
                          <circle className="about__pupil" cx="66" cy="42" r="9" />
                          <circle className="about__pupil" cx="36" cy="42" r="9" />
                        </svg>
                      </span>
                    </span>
                  </span>
                )
              }
              const w = word(raw)
              return (
                <span key={k}>
                  {gap}
                  <span className={`about__w${w.dim ? ' is-dim' : ''}`}>
                    <span className="about__wi">{w.live ? <span className="about__live">{w.t}</span> : w.t}</span>
                  </span>
                </span>
              )
            })}
          </p>
        ))}
      </div>
      <Sheet className="is-facts" items={FACTS} />
      <Sheet className="is-spec" items={SPEC} values={SPEC_VALUES} />
      <div className="about__sign" aria-hidden="true" />
      <p className="about__nod" aria-hidden="true">
        See the work <span className="about__nod-arrow">↓</span>
      </p>
      <div className="about__asks" aria-hidden="true">
        {ASKS.map((m, i) => (
          <span key={i} className={`about__qm is-${m.tone}`} style={{ '--bob': `${m.bob}s` }}>
            <svg viewBox="0 0 100 100">
              <path d="M31 35C31 20 42 11 55 11C69 11 78 20 78 32C78 43 71 48 64 53C57 58 54 62 54 70" />
              <circle cx="54" cy="88" r="7.5" />
            </svg>
          </span>
        ))}
      </div>
      {/* The graduation cap on the first line's frame (drawn 200 × 130; placed from JS). */}
      <svg className="about__cap" aria-hidden="true">
        <g className="about__hat">
          {/* The skull: a short band under the board, its bottom curved. */}
          <path className="about__cap-band" d="M48 50V94Q100 120 152 94V50Q100 74 48 50Z" />
          <path className="about__cap-shade" d="M48 50Q100 74 152 50V60Q100 84 48 60Z" />
          {/* The board: a square seen at a slant, with a little thickness. */}
          <path className="about__cap-edge" d="M4 40L100 72L196 40V44L100 76L4 44Z" />
          <path className="about__cap-board" d="M100 8L196 40L100 72L4 40Z" />
          <path className="about__cap-cord" d="M100 40L168 52" />
          <circle className="about__cap-button" cx="100" cy="40" r="4" />
          <g className="about__tassel">
            <path className="about__cap-cord" d="M168 52V98" />
            <circle className="about__cap-knot" cx="168" cy="99" r="4" />
            <path className="about__cap-fringe" d="M162 102H174L177 128Q168 131 159 128Z" />
            <path className="about__cap-strand" d="M165 106L164 126M168 106V127M171 106L172 126" />
          </g>
        </g>
      </svg>
      {/* The vine round the frame's corners: outside it, so it can grow over its edges. */}
      <svg className="about__vines" aria-hidden="true">
        {['tl', 'br'].map((corner) => (
          <VinePiece key={corner} />
        ))}
      </svg>
    </section>
  )
}
