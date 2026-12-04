import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import LogoLoop from './LogoLoop.jsx'
import { createRatchet, ratchetVoice, ratchetLock, RATCHET_NOTCHES, RATCHET_MIN_GAP } from '../lib/ratchetSound.js'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { HERO_RUN, stageState } from '../lib/stage.js'
import { createSwoosh, SWOOSH_PEAK } from '../lib/swooshSound.js'
import { createLaptop, projector, lidForPointer, onScreen, REST_VIEW, BOX, TOUR, LID_REST, W, D, SCREEN } from '../lib/laptopFigure.js'
import './Hero.css'

/*
 * Landing hero: "Hello" inside a measurement rig. Spec: docs/decision.md → Components → Hero.
 *
 * Four dashed lines span the screen. They start as one horizontal and one vertical line crossing at
 * the centre, then split apart as the H grows from nothing — always hugging its box, with live pixel
 * labels for width and height. Once the H is full height, the whole rig glides left while the right
 * line sweeps on like a cursor, uncovering "ello" in reading order; the box widens with it and
 * "Hello" lands centred. As "ello" starts, the colours flip (dark → light), and a short gold trail
 * follows the H while it moves.
 *
 * Then the introduction: the view pulls back to make room, and "I’m", in a rig of its own, drops
 * into the row. It lands on the bottom line, which sags under it (the top line flexes with it), and
 * its rig merges into the Hello rig. "Hello I’m" then rises into the top-left, small, and "Faheem"
 * drops onto the big line below it; one rig around both.
 *
 * Everything is derived from a few 0 → 1 values per frame, so the lines, labels and letters can't
 * disagree. The introduction's words are laid out once in "world" space (the screen as "Hello"
 * settles) and a camera (scale + offset) maps them to the screen, so re-framing is one interpolation.
 *
 * Performance — every frame is GPU work only (moving/scaling/fading layers), no repainting:
 *   - The moving H and its trail are bitmaps drawn once (canvas, at device resolution; the trail
 *     pre-blurred, in gold and in its under-the-flip colour). Scaling live text would re-render the
 *     glyph every frame; scaling a bitmap doesn't. The real text H takes over the moment it settles.
 *   - "ello" is uncovered by a sliding window (the box moves one way, the text inside the other),
 *     not by animating a clip, which would repaint the text every frame.
 *   - The colour-flip circle is a small texture scaled up (a screen-sized one is ~200MB at 2× DPR).
 *   - Nothing is written to the DOM unless it changed.
 */

const LINES_IN = 600 // lines draw out from the centre
const GROW = 1000 // H grows from 0 to full size; the box splits open with it
const SPREAD = 600 // rig glides left while "ello" is uncovered
const GROW_EASE = 'expo.out'
const SPREAD_EASE = 'power3.inOut'
const LABEL_GAP = 12 // px between a label and its line's centre (clears the 14px token strip)
const LINE_HALF = 7 // half of --rig-thick: lines are placed by their centre
// Enough runs of the strip (480px each) to cover a 4K-wide screen.
const RUNS = 10

// Colour flip as "ello" is about to enter: the inversion spreads from the centre over this long.
const INVERT = 700
// When the laptop lands, the colours flip back (light → dark), spreading out from the laptop: the
// same difference circle, so the laptop's lines come out light on the dark.
const DARKEN = 900
const DARKEN_AT = 0.04 // s after the laptop lands
const INVERT_EASE = 'power2.inOut'
const INVERT_BASE = 512 // px: the circle's drawn size; scaled up on the GPU to cover the screen

// The H's after-trail: yellow-gold copies a moment behind it, edges just softened, so they show only
// while it moves (as it grows and glides left) and settle into it when it stops.
const TRAIL = [
  { lag: 0.04, blur: 0.5, opacity: 0.85 }, // lag in timeline seconds
  { lag: 0.08, blur: 1, opacity: 0.6 },
  { lag: 0.12, blur: 1.5, opacity: 0.35 },
]
const TRAIL_FULL_AT = 24 // px a copy must be behind the H to show at full strength
// While the H grows the gold copies sit on top of it (a gold echo of the growth). Once "ello" starts
// appearing they go behind the H — under the colour flip — so inside the spreading circle they show
// the colour the flip turns back into gold: #fdfbf7 − #e8b730 = #1544c7.
const TRAIL_GOLD = '#e8b730'
const TRAIL_GOLD_UNDER_FLIP = '#1544c7'
const H_INK = '#f3f1ec' // the H's colour before the flip (the bitmap is only shown until it settles)

// The tools strip along the bottom, in each logo's own colours; its name shows on hover.
// Off on the landing page for now — kept, so it can come back (here or elsewhere) by flipping this.
const SHOW_STACK = false
const STACK = [
  ['react', 'React'],
  ['typescript', 'TypeScript'],
  ['javascript', 'JavaScript'],
  ['nextjs', 'Next.js'],
  ['nodejs', 'Node.js'],
  ['threejs', 'Three.js'],
  ['electron', 'Electron'],
  ['tailwindcss', 'Tailwind CSS'],
  ['python', 'Python'],
  ['cpp', 'C++'],
  ['java', 'Java'],
  ['mysql', 'MySQL'],
  ['supabase', 'Supabase'],
  ['vercel', 'Vercel'],
  ['github', 'GitHub'],
  ['vscode', 'VS Code'],
  ['claude', 'Claude'],
  ['antigravity', 'Antigravity'],
].map(([file, title]) => ({ src: `/icons/${file}.svg`, alt: title, title }))

// ── The introduction: "I’m" and "Faheem" drop into the rig (seconds) ────────────────────────────
const BEAT = 0.5 // one even rhythm: "Hello" lands → "I’m" lands this far after
const ROOM = 0.55 // the view pulls back so the whole row fits
const DROP = 0.38 // a fall, accelerating (DROP_AT + DROP = BEAT)
const DROP_AT = BEAT - DROP // "I’m" starts falling this long after "Hello" lands…
const MERGE = 0.45 // the landed word's rig merges into the main one
const RISE_AT = 0.45 // after "I’m" lands (its sag settled), "Hello I’m" rises to the top-left…
const RISE = 0.9 // …over this long, shrinking, as the view settles on the final framing
const BUILD_AT = 0.15 // after the rise starts, the main rig grows to take in the line "Faheem" lands on
const BUILD_MERGE = 0.8 // the main rig grows to take in "Faheem" as it comes in
const SAG_DEPTH = 0.12 // how far the bottom line sags on impact, × the box height
const SAG_SPREAD = 0.85 // width of the sag, × the landing word's width
const TOP_FLEX = 0.3 // the top line flexes with it, this much
const SMALL_HELLO = 0.34 // "Hello"'s final size, × its full size
const LINE_GAP = 0.22 // between "Hello" and "I’m Faheem", × cap height
const WORD_SPACE = 0.24 // em
const LOCAL_OVERHANG = 0.35 // a word rig's lines run past its box by this × the box height
const FIT_W = 0.8 // the framed text spans at most this much of the screen's width…
const FIT_TOP = 0.26 // …and keeps this much of its height clear above and below (the spec sheets)
const SEGMENTS = 24 // the bendable top/bottom lines are made of this many short pieces
const SEG_RUNS = 3 // pattern runs per piece (a piece is ≤ 1/24 of the screen, plus travel)
const RIG_PERIOD = 480 // px, = --rig-period in Hero.css
const WORDS = ['im', 'fa']
gsap.registerPlugin(ScrollTrigger)
// The laptop (lib/laptopFigure.js, a port of Hairline's figure). On the landing its lid follows the
// pointer, or walks through Hairline's tour when no one is pointing. Scrolling on takes it through
// the dive: the lid shuts, it comes forward and turns to face us, the lid opens, and the view goes
// into its screen, where About takes over.
const LID_MAX = 130 // Hairline's widest lid at intensity 0.6
const K_FACE = 0.2 // the tilt once it faces us (how much of its top still shows)
const LID_FACE = 90 + (Math.asin(K_FACE) * 180) / Math.PI // the lid square to the view: the screen a true rectangle
// The swing of the close-in: past facing us by this much, then back; tipped to show more of its top;
// banked; swelling a little, and arcing up, as it comes.
const SWING = { past: -28, at: 0.68, tip: 0.3, bank: -9, swell: 0.18, arc: 0.1 }
// The dive, as parts of the scroll through the stage (0 → 1).
const DIVE = {
  away: [0, 0.12], // the landing fades back
  shut: [0.02, 0.26], // the lid closes
  come: [0.1, 0.55], // it sweeps forward to the middle on an arc, swelling as it passes us…
  turn: [0.12, 0.5], // …swinging round past facing us, tipped and banked, then settling square
  lift: [0.36, 0.8], // the lid opens as it keeps coming (overlaps come and into: it never stops)
  into: [0.7, 1], // the view goes on into the screen until it covers the viewport
}
// Once the lid is fully open (scrolling forward), the rest plays on its own clock, the scroll held:
// the view goes through the screen in this long (its swoosh peaking just before the screen fills
// the view), then About's switch plays, and the scroll is let go at About's start.
const LID_OPEN = DIVE.lift[1]
const DIVE_AUTO = SWOOSH_PEAK + 0.2 // s, for the part of the dive left after LID_OPEN
// As the lid opens, the screen says where we're going: "About", on its face (in its perspective),
// coming up as the lid rises and gone as the screen fills the view.
const SCREEN_WORD = 'About'
const SCREEN_WORD_SIZE = 0.15 // × the screen's width
const SCREEN_WORD_IN = [0.25, 0.75] // of the lid's rise
const SCREEN_WORD_OUT = [0.5, 0.92] // of the way into the screen
// The spec sheets above and below the name: short engineering tags, in groups (blank line between).
const META_TOP = [['01', 'SOFTWARE_ENGINEER', 'FULL_STACK', 'TYPE_SAFE'], ['CLEAN_ARCHITECTURE']]
const META_BOTTOM = [['SCALABLE_SYSTEMS', 'INTERFACE_ENGINEERING', 'PERFORMANCE_FIRST'], ['BUILD', 'TEST', 'DEPLOY', '02']]
const META_GAP = 22 // px between a sheet and the rig's line
// Their glitch: now and then a few characters of one tag scramble, then decode back.
const SCRAMBLE_EVERY = [700, 2000] // ms between glitches (random in this range)
const SCRAMBLE_RUN = [5, 9] // characters scrambled at once
const SCRAMBLE_STEP = 55 // ms per frame of noise
const SCRAMBLE_TICKS = 12 // frames per glitch (≈0.65s)
const SCRAMBLE_PAIR = 0.35 // chance a second tag glitches at the same time
const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+=/<>[]{}'
// "Faheem" drops onto the big line under "Hello I’m", the heaviest landing.
const FA_TEXT = 'Faheem'
const FA_AT = 0.5 // s after the rise starts: once "Hello I’m" has mostly cleared the line
const FA_HIT = 1.2 // its sag and shake, × "I’m"'s
const clamp01 = (v) => Math.min(1, Math.max(0, v))
// The figure (a Hairline line drawing) lands last, beside the name, on the same beat.
const FIG_HEIGHT = 1.0 // × the name block's height
const FIG_GAP = 0.35 // between "Faheem" and the figure, × cap height
const FIG_ASPECT = 1.25 // Hairline figures draw at 5:4
// The drawing sits inside its 5:4 frame with margins (measured from the Laptop, lid included): the
// rig measures and lands the drawing itself, not the frame.
const FIG_INK = { l: 0.14, t: 0.13, r: 0.22, b: 0.1 }
const SIDES = ['top', 'bottom', 'left', 'right']

const mix = (a, b, t) => a + (b - a) * t
const mixCam = (a, b, t) => ({
  k: mix(a.k, b.k, t),
  x: mix(a.x, b.x, t),
  y: mix(a.y, b.y, t),
  sx: mix(a.sx, b.sx, t),
  sy: mix(a.sy, b.sy, t),
})

export default function Hero({ play = true, onIntroDone, onHold }) {
  const onHoldRef = useRef(onHold) // App's scroll hold (see App.jsx)
  useEffect(() => {
    onHoldRef.current = onHold
  }, [onHold])
  // Read through a ref, so a new callback from the parent never restarts the animation.
  const onIntroDoneRef = useRef(onIntroDone)
  onIntroDoneRef.current = onIntroDone
  const rootRef = useRef(null)
  const hRef = useRef(null)
  const glyphRef = useRef(null)
  const elloRef = useRef(null)
  const elloInnerRef = useRef(null)
  const lineRefs = useRef({})
  const labelWRef = useRef(null)
  const labelHRef = useRef(null)
  const crossRefs = useRef([])
  const invertRef = useRef(null)
  const trailRefs = useRef([])
  const imRef = useRef(null)
  const faRef = useRef(null)
  const localRefs = useRef({ im: {}, fa: {}, fig: {} }) // each word's own rig: { top, bottom, left, right }
  const bendRefs = useRef({}) // the bendable copies of the top/bottom lines
  const stackRef = useRef(null)
  const figRef = useRef(null)
  const shadowRef = useRef(null)
  const darkenRef = useRef(null)
  const metaTopRef = useRef(null)
  const metaBottomRef = useRef(null)
  const lapSvgRef = useRef(null) // the laptop on the landing
  const diveRef = useRef(null) // the laptop through the dive (a screen-sized drawing)
  const sceneRef = useRef(null) // everything else on the landing (fades back as the dive starts)
  const lapApi = useRef(null)
  const [settled, setSettled] = useState(false) // the intro has finished: bring in the tools strip

  useEffect(() => {
    const root = rootRef.current
    const h = hRef.current
    const glyph = glyphRef.current
    const ello = elloRef.current
    const elloInner = elloInnerRef.current
    const { top, bottom, left, right } = lineRefs.current
    const labelW = labelWRef.current
    const labelH = labelHRef.current
    const crosses = crossRefs.current
    const invert = invertRef.current
    const trail = trailRefs.current // [{ el, gold, flip }]
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const wordEls = { im: imRef.current, fa: faRef.current }
    const figEl = figRef.current
    const shadowEl = shadowRef.current
    const darken = darkenRef.current
    let darkAim = null // where the darkening spreads from (the laptop's middle) and its full scale
    let figHome = null // the laptop's landed place on screen (its frame's top-left, and scale)
    // Once the landing is complete: the spec sheets and the nav come in.
    const introDone = () => {
      metaTopRef.current?.classList.add('is-on')
      metaBottomRef.current?.classList.add('is-on')
      onIntroDoneRef.current?.()
    }
    const locals = localRefs.current
    const bend = bendRefs.current
    const bendSegs = { top: [...bend.top.children], bottom: [...bend.bottom.children] }

    // The introduction's values: the pull-back, each word's fall / landing sag / merge, and the final
    // layout. Sags go 0 → 1 → a little negative → 0.
    const p2 = { on: false, room: 0, final: 0, dropIm: 0, sagIm: 0, mergeIm: 0, mergeFa: 0, place: 0, dropFig: 0, sagFig: 0, mergeFig: 0, dropFa: 0, sagFa: 0, dark: 0 }
    let world = null // the introduction's layout (see measureWorld)

    // Lines that only exist while needed (display: none otherwise — no layer).
    const showStrips = (container, on) => {
      if (on === (container.style.display === 'block')) return
      container.style.display = on ? 'block' : 'none'
    }

    // The values everything is derived from, all 0 → 1: line draw-in, H scale, the spread (rig
    // glides left + "ello" uncovered) and the colour inversion.
    const state = { draw: 0, scale: 0, spread: 0, invert: 0 }

    // Write a style value only when it changes (unchanged writes still cost style work).
    const last = new Map()
    const put = (el, prop, value) => {
      const key = el
      let props = last.get(key)
      if (!props) last.set(key, (props = {}))
      if (props[prop] === value) return
      props[prop] = value
      if (prop.startsWith('--')) el.style.setProperty(prop, value)
      else el.style[prop] = value
    }
    const putText = (el, text) => {
      if (el.textContent !== text) el.textContent = text
    }

    // Recent H positions on the timeline's clock, for the trail to sample a moment behind.
    let history = []
    const sampleAt = (t) => {
      if (!history.length) return null
      if (t <= history[0].t) return history[0]
      for (let i = history.length - 1; i > 0; i--) {
        const a = history[i - 1]
        const b = history[i]
        if (t >= a.t) {
          const k = b.t === a.t ? 1 : (t - a.t) / (b.t - a.t)
          return { x: a.x + (b.x - a.x) * k, scale: a.scale + (b.scale - a.scale) * k }
        }
      }
      return history.at(-1)
    }

    let size = null // measured at full size (see measure)

    // Ink extents above/below the baseline, measured from the real glyphs: the l's rise above the
    // H's cap height and the round letters (e, o) dip just below the baseline.
    const ink = document.createElement('canvas').getContext('2d')
    const inkOf = (text, font) => {
      ink.font = font
      const m = ink.measureText(text)
      return { ascent: m.actualBoundingBoxAscent, descent: m.actualBoundingBoxDescent }
    }

    // Draw the H once into a canvas at device resolution (optionally pre-blurred), so moving and
    // scaling it is pure GPU work.
    const paintGlyph = (canvas, color, blur) => {
      const { hW, hH, font, margin } = size
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = hW + margin * 2
      const ht = hH + margin * 2
      canvas.width = Math.ceil(w * dpr)
      canvas.height = Math.ceil(ht * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${ht}px`
      const ctx = canvas.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, ht)
      ctx.font = font
      ctx.fillStyle = color
      if (blur) ctx.filter = `blur(${blur}px)`
      ctx.fillText('H', margin, margin + hH) // the element's box is cap height: baseline at its bottom
    }

    const measure = () => {
      // Measured untransformed (the introduction scales both).
      gsap.set([h, ello], { clearProps: 'transform' })
      const hRect = h.getBoundingClientRect()
      const elloRect = elloInner.getBoundingClientRect()
      const style = getComputedStyle(h)
      const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      const fontPx = parseFloat(style.fontSize)
      size = {
        cx: root.clientWidth / 2,
        cy: root.clientHeight / 2,
        hW: hRect.width,
        hH: hRect.height, // trimmed to cap height: the element's bottom is the baseline
        elloW: elloRect.width,
        elloPad: parseFloat(getComputedStyle(ello).paddingTop),
        inkH: inkOf('H', font),
        inkWord: inkOf('Hello', font),
        font,
        margin: Math.ceil(TRAIL.at(-1).blur * 3 + fontPx * 0.04), // room for blur + glyph overhang
        cover: (Math.hypot(root.clientWidth, root.clientHeight) + 4) / INVERT_BASE,
      }
      last.clear() // sizes changed: rewrite everything on the next render
      // The bitmaps scale about the H's centre, like the H itself.
      const origin = `${size.margin + size.hW / 2}px ${size.margin + size.hH / 2}px`
      paintGlyph(glyph, H_INK, 0)
      glyph.style.transformOrigin = origin
      TRAIL.forEach(({ blur }, i) => {
        paintGlyph(trail[i].gold, TRAIL_GOLD, blur)
        paintGlyph(trail[i].flip, TRAIL_GOLD_UNDER_FLIP, blur)
        trail[i].el.style.transformOrigin = origin
      })
      measureWorld(fontPx)
    }

    // "Hello"'s ink box, for its H's box at (x, y) and scale s.
    const helloBox = (x, y, s) => ({
      l: x,
      r: x + (size.hW + size.elloW) * s,
      t: y + (size.hH - size.inkWord.ascent) * s,
      b: y + (size.hH + size.inkWord.descent) * s,
    })

    // Lay the introduction out in world space (= the screen as "Hello" settles), and the camera framings.
    const measureWorld = (fontPx) => {
      const { cx, cy, hW, hH, elloW, font } = size
      const vw = root.clientWidth
      const vh = root.clientHeight
      const yb = cy + hH / 2 // the shared baseline
      const hello = { x: cx - elloW / 2 - hW / 2, y: cy - hH / 2 }
      const hb = helloBox(hello.x, hello.y, 1)
      const space = fontPx * WORD_SPACE
      const word = (el, text, x, fin) => {
        const inkW = inkOf(text, font)
        return {
          el, x, fin, w: el.offsetWidth,
          asc: inkW.ascent, desc: inkW.descent, t: yb - inkW.ascent, b: yb + inkW.descent,
        }
      }
      const imW = wordEls.im.offsetWidth
      // Final: "Faheem" alone on the baseline, from the row's left edge; "Hello I’m", small, above it —
      // knocked up there by Faheem's landing.
      const S = SMALL_HELLO
      const im = word(wordEls.im, 'I’m', hb.r + space, hb.l + (hW + elloW + space) * S)
      const fa = word(wordEls.fa, 'Faheem', im.x + imW + space, hb.l)
      // The row the view fits as "I’m" lands: "Hello I’m" ("Faheem" is drawn later, on the line below).
      const row = { l: hb.l, r: im.x + im.w, t: Math.min(hb.t, im.t, fa.t), b: Math.max(hb.b, im.b, fa.b) }
      const helloFin = { x: hb.l, y: fa.t - hH * LINE_GAP - (hH + Math.max(size.inkWord.descent, im.desc)) * S }
      const line1Base = helloFin.y + hH * S
      const hf = helloBox(helloFin.x, helloFin.y, S)
      const text = {
        l: hb.l,
        r: Math.max(fa.fin + fa.w, im.fin + im.w * S),
        t: Math.min(hf.t, line1Base - im.asc * S),
        b: fa.b,
      }
      // The figure stands on the bottom line, right of the name, its drawing as tall as the name block.
      // fig is the drawing's box (what the rig measures); frame is the element around it.
      const inkH = (text.b - text.t) * FIG_HEIGHT
      const frameH = inkH / (1 - FIG_INK.t - FIG_INK.b)
      const frameW = frameH * FIG_ASPECT
      const inkW = frameW * (1 - FIG_INK.l - FIG_INK.r)
      const figL = text.r + hH * FIG_GAP
      const fig = {
        l: figL, r: figL + inkW, t: text.b - inkH, b: text.b, w: inkW,
        frameX: figL - frameW * FIG_INK.l, frameY: text.b - inkH - frameH * FIG_INK.t,
      }
      figEl.style.width = `${frameW}px`
      const fin = { l: text.l, r: fig.r, t: Math.min(text.t, fig.t), b: text.b }

      // Frame a box in the space above the tools strip (never enlarging past full size).
      const loopTop = SHOW_STACK ? vh - Math.min(64, Math.max(24, vh * 0.06)) - 76 : vh * (1 - FIT_TOP)
      const area = { l: (vw * (1 - FIT_W)) / 2, r: (vw * (1 + FIT_W)) / 2, t: vh * FIT_TOP, b: loopTop - vh * 0.06 }
      const fit = (b) => ({
        k: Math.min(1, (area.r - area.l) / (b.r - b.l), (area.b - area.t) / (b.b - b.t)),
        x: (b.l + b.r) / 2,
        y: (b.t + b.b) / 2,
        sx: (area.l + area.r) / 2,
        sy: (area.t + area.b) / 2,
      })
      const c2 = fit(row)
      // A falling word (and its rig's overhang) starts fully above the screen.
      const rowH = (row.b - row.t) * c2.k
      const fall = ((row.t - c2.y) * c2.k + c2.sy + rowH * (1 + LOCAL_OVERHANG) + 40) / c2.k

      // The bendable lines' pieces: each a window onto the strip at its own offset, so that straight
      // they line up into one seamless line.
      const segW = Math.ceil(vw / SEGMENTS)
      for (const key of ['top', 'bottom']) {
        bendSegs[key].forEach((seg, i) => {
          seg.style.left = `${i * segW}px`
          seg.style.width = `${segW}px`
          seg.firstElementChild.style.left = `${-((i * segW) % RIG_PERIOD)}px`
        })
      }

      const c3 = fit(fin)
      // The spec sheets hang off the final rig box: one above its top line, one under its bottom.
      const finL = (fin.l - c3.x) * c3.k + c3.sx
      const finT = (fin.t - c3.y) * c3.k + c3.sy
      const finB = (fin.b - c3.y) * c3.k + c3.sy
      metaTopRef.current.style.transform = `translate(${finL}px, ${finT - META_GAP}px) translateY(-100%)`
      metaBottomRef.current.style.transform = `translate(${finL}px, ${finB + META_GAP}px)`
      // The figure falls from above the screen, in the final framing.
      const figFall = ((fig.frameY - c3.y) * c3.k + c3.sy + frameH * c3.k + inkH * c3.k * LOCAL_OVERHANG + 40) / c3.k

      world = {
        yb, line1Base, hello, helloFin, im, fa, row, space, fall, segW, fig, figFall,
        c0: { k: 1, x: cx, y: cy, sx: cx, sy: cy },
        c2,
        c3,
      }
    }

    // Lay everything out for the current state.
    const render = () => {
      if (!size) return
      const { cx, cy, hW, hH, elloW, elloPad, inkH, inkWord, margin, cover } = size
      const { draw, scale, spread } = state
      const reveal = spread
      const shift = -(elloW / 2) * spread // at 1, the whole word is centred
      const settled = spread >= 1 && state.invert >= 1

      // H: its box centred on the (shifted) centre, scaled from that centre. While moving, the bitmap
      // is shown; once settled, the real text takes over (crisp, selectable, and in the light colours).
      const hx = cx + shift - hW / 2
      const hy = cy - hH / 2
      put(glyph, 'transform', `translate(${hx - margin}px, ${hy - margin}px) scale(${scale})`)
      put(glyph, 'opacity', settled ? '0' : '1')
      if (settled && !p2.on) put(h, 'transform', `translate(${hx}px, ${hy}px)`)
      put(h, 'opacity', settled ? '1' : '0')

      // The trail: each copy shows where the H was `lag` seconds ago, fading in only as far as it has
      // fallen behind (so it's invisible when the H is still).
      const now = tl ? tl.time() : 0
      if (!history.length || now !== history.at(-1).t) {
        if (history.length && now < history.at(-1).t) history = [] // scrubbed back
        history.push({ t: now, x: hx, scale })
        while (history.length > 2 && history[1].t < now - 0.4) history.shift()
      }
      const behindH = spread > 0 // "ello" has started appearing
      const flipRadius = (state.invert * cover * INVERT_BASE) / 2
      TRAIL.forEach(({ lag, opacity }, i) => {
        const { el, gold, flip } = trail[i]
        const then = reduced || settled ? null : sampleAt(now - lag)
        if (!then) {
          put(el, 'opacity', '0')
          return
        }
        const behind = Math.abs(then.x - hx) + Math.abs(then.scale - scale) * hW
        put(el, 'transform', `translate(${then.x - margin}px, ${hy - margin}px) scale(${then.scale})`)
        put(el, 'opacity', String(Math.round(opacity * Math.min(behind / TRAIL_FULL_AT, 1) * 100) / 100))
        // On top while the H grows; behind it once "ello" appears — and, while the flip is live and
        // has reached it, showing its under-the-flip version so it still reads as gold.
        const underFlip = behindH && state.invert < 1 && Math.abs(then.x + hW / 2 - cx) < flipRadius
        put(el, 'zIndex', behindH ? 'auto' : '4')
        put(gold, 'opacity', underFlip ? '0' : '1')
        put(flip, 'opacity', underFlip ? '1' : '0')
      })

      // The colour flip: the circle grows; once it covers everything, the real colours swap in
      // underneath (crisp text) and the circle hides.
      put(invert, 'transform', `scale(${state.invert * cover})`)
      if (root.classList.contains('is-light') !== state.invert >= 1) root.classList.toggle('is-light')

      // The flip back to dark as the laptop lands: likewise, the real colours swap in once covered.
      if (darkAim) put(darken, 'transform', `translate(${darkAim.x}px, ${darkAim.y}px) scale(${p2.dark * darkAim.k})`)
      if (root.classList.contains('is-dark') !== p2.dark >= 1) {
        root.classList.toggle('is-dark')
        if (p2.dark >= 1) requestAnimationFrame(() => root.classList.toggle('is-white', root.classList.contains('is-dark')))
        else root.classList.remove('is-white')
      }

      // "ello": uncovered left to right by a sliding window — the box slides left by the hidden
      // amount while the text inside slides right by the same, so the text stays put and the
      // window's right edge (exactly where the rig's right line is) sweeps across like a cursor.
      const hiddenW = (1 - reveal) * elloW
      if (!p2.on) put(ello, 'transform', `translate(${hx + hW - hiddenW}px, ${hy - elloPad}px)`)
      put(elloInner, 'transform', `translateX(${hiddenW}px)`)

      // The box hugs what's visible. Vertically it follows the real ink: the H's at first, easing to
      // the whole word's as "ello" is uncovered. Measured from the H's centre, scaled with it.
      const ascent = inkH.ascent + (inkWord.ascent - inkH.ascent) * reveal
      const descent = inkH.descent + (inkWord.descent - inkH.descent) * reveal
      const boxLeft = cx + shift - (hW * scale) / 2
      const boxRight = cx + shift + (hW * scale) / 2 + reveal * elloW
      const boxTop = cy + scale * (hH / 2 - ascent)
      const boxBottom = cy + scale * (hH / 2 + descent)

      let box = { l: boxLeft, r: boxRight, t: boxTop, b: boxBottom } // on screen
      let impacts = [] // the landing sags: { c: centre x, a: depth px, sig: width px }
      if (p2.on && world) ({ box, impacts } = renderIntro())

      // Lines: centred on the box edges, drawn out from the centre by unmasking (only while drawing).
      put(top, 'transform', `translateY(${box.t - LINE_HALF}px)`)
      put(bottom, 'transform', `translateY(${box.b - LINE_HALF}px)`)
      put(left, 'transform', `translateX(${box.l - LINE_HALF}px)`)
      put(right, 'transform', `translateX(${box.r - LINE_HALF}px)`)
      const hidden = Math.round((1 - draw) * 5000) / 100
      for (const line of [top, bottom]) put(line, 'clipPath', hidden ? `inset(0 ${hidden}% 0 ${hidden}%)` : 'none')
      for (const line of [left, right]) put(line, 'clipPath', hidden ? `inset(${hidden}% 0 ${hidden}% 0)` : 'none')
      // Solid along the box, fading out from its corners to the screen's edges.
      const fade = (dir, a, b) => `linear-gradient(${dir}, transparent, #000 ${Math.round(a)}px, #000 ${Math.round(b)}px, transparent)`
      const fadeX = fade('to right', box.l, box.r)
      const fadeY = fade('to bottom', box.t, box.b)
      for (const el of [top, bottom, bend.top, bend.bottom]) put(el, 'maskImage', fadeX)
      for (const el of [left, right]) put(el, 'maskImage', fadeY)
      // Its corners' crosses.
      ;[[box.l, box.t], [box.r, box.t], [box.l, box.b], [box.r, box.b]].forEach(([x, y], i) =>
        put(crosses[i], 'transform', `translate(${Math.round(x)}px, ${Math.round(y)}px)`),
      )

      // While a landing sags the top/bottom lines, their bendable copies stand in: each piece follows
      // the curve (moved to the chord between its ends and turned to its slope).
      const bending = impacts.some((i) => Math.abs(i.a) > 0.05)
      for (const [key, line, y, flex] of [['top', top, box.t, TOP_FLEX], ['bottom', bottom, box.b, 1]]) {
        put(line, 'visibility', bending ? 'hidden' : 'visible')
        showStrips(bend[key], bending)
        if (!bending) continue
        put(bend[key], 'transform', `translateY(${y - LINE_HALF}px)`)
        const depth = (x) => flex * impacts.reduce((sum, i) => sum + i.a * Math.exp(-(((x - i.c) / i.sig) ** 2)), 0)
        const segW = world.segW
        bendSegs[key].forEach((seg, i) => {
          const ya = depth(i * segW)
          const yz = depth((i + 1) * segW)
          put(seg, 'transform', `translateY(${((ya + yz) / 2).toFixed(2)}px) rotate(${Math.atan2(yz - ya, segW).toFixed(4)}rad)`)
        })
      }
      // Width above the top line, by the right edge; height beside the left line, centred.
      putText(labelW, `${Math.round(box.r - box.l)}px`)
      put(labelW, 'transform', `translate(${box.r}px, ${box.t}px) translate(-100%, calc(-100% - ${LABEL_GAP}px))`)
      putText(labelH, `${Math.round(box.b - box.t)}px`)
      put(labelH, 'transform', `translate(${box.l}px, ${(box.t + box.b) / 2}px) translate(calc(-100% - ${LABEL_GAP}px), -50%)`)
    }

    // A landing thing's own rig (lb: its box on screen): a box, the lines running past it and fading
    // out; its top and bottom meet the main rig's as it lands, then it fades into it.
    const drawLocalRig = (key, lb, shown, merge) => {
      // Lengths rounded to whole px and fades to 0.1%, so they're only rewritten when the view
      // actually rescales them (a size or mask change re-lays out / repaints the line).
      const over = Math.round(LOCAL_OVERHANG * Math.min(lb.b - lb.t, 400))
      const lenH = Math.round(lb.r - lb.l) + over * 2
      const lenV = Math.round(lb.b - lb.t) + over * 2
      const pH = Math.round((over / lenH) * 1000) / 10
      const pV = Math.round((over / lenV) * 1000) / 10
      const fadeH = `linear-gradient(to right, transparent, #000 ${pH}%, #000 ${100 - pH}%, transparent)`
      const fadeV = `linear-gradient(to bottom, transparent, #000 ${pV}%, #000 ${100 - pV}%, transparent)`
      const L = locals[key]
      for (const side of SIDES) {
        const el = L[side]
        showStrips(el, shown)
        if (!shown) continue
        const op = side === 'left' ? 1 - Math.min(1, merge * 3) : 1 - merge
        put(el, 'opacity', String(Math.round(op * 100) / 100))
        if (side === 'top' || side === 'bottom') {
          put(el, 'width', `${lenH}px`)
          put(el, 'maskImage', fadeH)
          put(el, 'transform', `translate(${lb.l - over}px, ${(side === 'top' ? lb.t : lb.b) - LINE_HALF}px)`)
        } else {
          put(el, 'height', `${lenV}px`)
          put(el, 'maskImage', fadeV)
          put(el, 'transform', `translate(${(side === 'left' ? lb.l : lb.r) - LINE_HALF}px, ${lb.t - over}px)`)
        }
      }
    }

    // The introduction, from p2: places the words and their rigs; returns the main box on screen.
    const renderIntro = () => {
      const { hW, hH, elloPad } = size
      const W = world
      const f = p2.final
      const c = mixCam(mixCam(W.c0, W.c2, p2.room), W.c3, p2.place) // the view settles with Faheem
      const sx = (x) => (x - c.x) * c.k + c.sx
      const sy = (y) => (y - c.y) * c.k + c.sy

      // "Hello": from its place in the row to the top-left, shrinking ("I’m" rides with it).
      const up = f
      const s = mix(1, SMALL_HELLO, up)
      const hx = mix(W.hello.x, W.helloFin.x, up)
      const hy = mix(W.hello.y, W.helloFin.y, up)
      put(h, 'transformOrigin', '0 0')
      put(h, 'transform', `translate(${sx(hx)}px, ${sy(hy)}px) scale(${s * c.k})`)
      put(ello, 'transformOrigin', '0 0')
      put(ello, 'transform', `translate(${sx(hx + hW * s)}px, ${sy(hy - elloPad * s)}px) scale(${s * c.k})`)
      const u = helloBox(hx, hy, s) // the main box, in world space: Hello plus whatever has merged

      const rowH = (W.row.b - W.row.t) * c.k
      const impacts = []
      for (const key of WORDS) {
        const wd = W[key]
        const isIm = key === 'im'
        // Each falls onto the line, and rides it down as it sags.
        const drop = isIm ? p2.dropIm : p2.dropFa
        const sag = (isIm ? p2.sagIm : p2.sagFa) * SAG_DEPTH * rowH // px on screen
        const merge = isIm ? p2.mergeIm : p2.mergeFa
        const x = isIm ? mix(wd.x, wd.fin, up) : wd.fin
        // "I’m" rides up with "Hello", shrinking with it; "Faheem" keeps the baseline at full size.
        const ws = isIm ? mix(1, SMALL_HELLO, up) : 1
        const base = isIm ? mix(W.yb, W.line1Base, up) : W.yb
        const fallen = -W.fall * (1 - drop)
        impacts.push({ c: sx(x + (wd.w * ws) / 2), a: sag, sig: SAG_SPREAD * wd.w * c.k })
        put(wd.el, 'opacity', drop > 0 ? '1' : '0')
        put(wd.el, 'transform', `translate(${sx(x)}px, ${sy(base - hH * ws + fallen) + sag}px) scale(${c.k * ws})`)

        // Its own rig: a box a little wider than the word, the lines running past it and fading out.
        // Its top and bottom meet the main rig's exactly as it lands; then it fades into it.
        const lb = {
          l: sx(x - W.space * 0.4),
          r: sx(x + wd.w + W.space * 0.4),
          t: sy(W.row.t + fallen) + sag,
          b: sy(W.row.b + fallen) + sag,
        }
        drawLocalRig(key, lb, isIm && drop > 0 && merge < 1, merge) // "Faheem" grows the main rig instead

        // As it merges, the main box grows to take it in.
        if (merge > 0) {
          u.l = Math.min(u.l, mix(u.l, x, merge))
          u.r = Math.max(u.r, mix(u.r, x + wd.w * ws, merge))
          u.t = Math.min(u.t, mix(u.t, base - wd.asc * ws, merge))
          u.b = Math.max(u.b, mix(u.b, base + wd.desc * ws, merge))
        }
      }

      // The figure: falls into its place beside the name, lands on the bottom line, merges in.
      const F = W.fig
      const figDrop = p2.dropFig
      const figSag = p2.sagFig * SAG_DEPTH * rowH
      const figFallen = -W.figFall * (1 - figDrop)
      impacts.push({ c: sx(F.l + F.w / 2), a: figSag, sig: SAG_SPREAD * F.w * 0.8 * c.k })
      put(figEl, 'opacity', figDrop > 0 ? '1' : '0')
      // Its shadow gathers on the floor only in the last moments of the fall.
      put(shadowEl, 'opacity', String(Math.round(figDrop ** 8 * 100) / 100))
      put(figEl, 'transform', `translate(${sx(F.frameX)}px, ${sy(F.frameY + figFallen) + figSag}px) scale(${c.k})`)
      figHome = { x: sx(F.frameX), y: sy(F.frameY), k: c.k }
      // The darkening is aimed at the laptop as it starts (and again if scrubbed back before it).
      if (p2.dark <= 0) darkAim = null
      else if (!darkAim) aimDark()
      drawLocalRig(
        'fig',
        { l: sx(F.l), r: sx(F.r), t: sy(F.t + figFallen) + figSag, b: sy(F.b + figFallen) + figSag },
        figDrop > 0 && p2.mergeFig < 1,
        p2.mergeFig,
      )
      if (p2.mergeFig > 0) {
        const m = p2.mergeFig
        u.r = Math.max(u.r, mix(u.r, F.r, m))
        u.t = Math.min(u.t, mix(u.t, F.t, m))
      }

      return {
        box: { l: sx(u.l), r: sx(u.r), t: sy(u.t), b: sy(u.b) },
        impacts,
      }
    }

    let tl = null
    let tl2 = null
    const ratchet = reduced ? { setCues() {}, update() {}, thud() {}, close() {} } : createRatchet()
    let cancelled = false

    // The tools strip takes the knock: a short shake, mostly downward.
    const shake = (k) => {
      const el = stackRef.current
      if (!el) return
      gsap.to(el, {
        keyframes: { x: [0, -5 * k, 4 * k, -2 * k, k, 0], y: [0, 5 * k, -2 * k, k, 0, 0], easeEach: 'sine.inOut' },
        duration: 0.5,
        ease: 'none',
        overwrite: true,
      })
    }

    // A landing: the line dips under the word, rebounds a touch past straight, and settles. Without
    // the rebound it just dips and eases back.
    const sagAt = (t2, key, at, depth, rebound = 0.22) => {
      t2.to(p2, { [key]: depth, duration: 0.08, ease: 'power2.out' }, at)
      if (rebound) {
        t2.to(p2, { [key]: -rebound * depth, duration: 0.22, ease: 'sine.inOut' }, at + 0.08)
        t2.to(p2, { [key]: 0, duration: 0.32, ease: 'sine.inOut' }, at + 0.3)
      } else {
        t2.to(p2, { [key]: 0, duration: 0.5, ease: 'sine.inOut' }, at + 0.08)
      }
    }

    // The darkening's centre: the laptop as it lands; its scale, enough to reach every corner.
    const aimDark = () => {
      if (!figHome) return
      const rw = root.clientWidth
      const rh = root.clientHeight
      const x = figHome.x + (figEl.offsetWidth * figHome.k) / 2
      const y = figHome.y + figEl.offsetHeight * figHome.k * 0.6
      const far = Math.hypot(Math.max(x, rw - x), Math.max(y, rh - y))
      darkAim = { x, y, k: ((far + 8) * 2) / INVERT_BASE }
    }

    const startIntro = () => {
      if (reduced) {
        Object.assign(p2, {
          on: true, room: 1, final: 1, dropIm: 1, mergeIm: 1, mergeFa: 1, place: 1, dropFig: 1, mergeFig: 1, dropFa: 1, dark: 1,
        })
        render()
        introDone()
        lapApi.current?.live()
        return
      }
      if (tl2) return // already started (the hero timeline can be scrubbed past its cue again)
      tl2 = gsap.timeline({
        onStart: () => {
          p2.on = true
          // The words are scaled on the GPU while they move (no repaint per frame)…
          for (const el of [h, ello, wordEls.im, wordEls.fa]) put(el, 'willChange', 'transform')
        },
        onUpdate: render,
        onComplete: () => {
          // …and once still, released, so the text re-renders crisply at its final size.
          for (const el of [h, ello, wordEls.im, wordEls.fa]) put(el, 'willChange', 'auto')
          render()
          introDone()
        },
      })
      tl2.to(p2, { room: 1, duration: ROOM, ease: 'power3.inOut' }, 0)

      const landIm = DROP_AT + DROP
      tl2.to(p2, { dropIm: 1, duration: DROP, ease: 'power2.in' }, DROP_AT)
      sagAt(tl2, 'sagIm', landIm, 1)
      tl2.to(p2, { mergeIm: 1, duration: MERGE, ease: 'expo.out' }, landIm)
      tl2.call(shake, [1], landIm)
      tl2.call(() => ratchet.thud('im'), null, landIm)

      // "Hello I’m" rises to the top-left, and "Faheem" drops in beneath it.
      const riseAt = landIm + RISE_AT
      tl2.to(p2, { final: 1, duration: RISE, ease: 'power3.inOut' }, riseAt)
      tl2.to(p2, { place: 1, duration: RISE, ease: 'power3.inOut' }, riseAt)
      const buildAt = riseAt + BUILD_AT
      tl2.to(p2, { mergeFa: 1, duration: BUILD_MERGE, ease: 'power2.inOut' }, buildAt) // the line to land on
      const landFa = riseAt + FA_AT + DROP
      tl2.to(p2, { dropFa: 1, duration: DROP, ease: 'power2.in' }, landFa - DROP)
      sagAt(tl2, 'sagFa', landFa, FA_HIT)
      tl2.call(shake, [FA_HIT], landFa)
      tl2.call(() => ratchet.thud('fa'), null, landFa)

      // The figure: the last landing, a beat after "Faheem".
      const landFig = landFa + BEAT
      tl2.to(p2, { dropFig: 1, duration: DROP, ease: 'power2.in' }, landFig - DROP)
      sagAt(tl2, 'sagFig', landFig, 1.1)
      tl2.to(p2, { mergeFig: 1, duration: MERGE, ease: 'expo.out' }, landFig)
      tl2.call(shake, [1.1], landFig)
      tl2.call(() => ratchet.thud('fig'), null, landFig)
      tl2.call(() => lapApi.current?.live(), null, landFig + MERGE)

      // As it lands, the page goes dark again, spreading out from the laptop.
      tl2.to(p2, { dark: 1, duration: DARKEN / 1000, ease: INVERT_EASE }, landFig + DARKEN_AT)
      if (import.meta.env.DEV) window.__introTimeline = tl2
    }

    const finalState = () => {
      state.draw = 1
      state.scale = 1
      state.spread = 1
      state.invert = 1
    }

    // The ratchet: a click each time the box opens by another notch. The box's size is a known
    // function of the timeline (the eases below), so the moments it crosses each notch are worked out
    // up front; the sound then follows the timeline's clock frame by frame (ratchetSound.js).
    const ratchetCues = () => {
      const { hW, elloW, inkH, inkWord } = size
      const growAt = LINES_IN / 1000
      const spreadAt = growAt + GROW / 1000
      const end = spreadAt + SPREAD / 1000
      const growE = gsap.parseEase(GROW_EASE)
      const spreadE = gsap.parseEase(SPREAD_EASE)
      // How far the box has opened: its width + height, as render() draws them.
      const opened = (t) => {
        const sc = growE(clamp01((t - growAt) / (GROW / 1000)))
        const rv = spreadE(clamp01((t - spreadAt) / (SPREAD / 1000)))
        const asc = inkH.ascent + (inkWord.ascent - inkH.ascent) * rv
        const desc = inkH.descent + (inkWord.descent - inkH.descent) * rv
        return hW * sc + rv * elloW + sc * (asc + desc)
      }
      const total = opened(end)
      const notch = total / RATCHET_NOTCHES
      const cues = []
      let passed = 0
      let lastAt = -Infinity
      for (let t = growAt; t <= end; t += 0.001) {
        const n = Math.floor(opened(t) / notch)
        if (n > passed) {
          passed = n
          // Faster than a ratchet can click (the first instant of the growth): skip the notch.
          if (t - lastAt >= RATCHET_MIN_GAP && n < RATCHET_NOTCHES) {
            cues.push({ t, ...ratchetVoice(n / RATCHET_NOTCHES) })
            lastAt = t
          }
        }
      }
      cues.push({ t: end, ...ratchetLock() }) // "Hello" lands: the pawl locks
      return cues
    }

    const start = () => {
      measure()
      if (reduced) {
        finalState()
        gsap.set([labelW, labelH, ...crosses], { opacity: 1 })
        render()
        setSettled(true)
        startIntro()
        return
      }
      render()

      ratchet.setCues(ratchetCues())
      tl = gsap.timeline({
        onUpdate: () => {
          render()
          ratchet.update(tl.time())
        },
        onComplete: () => {
          history = []
          render() // settled: real text in, bitmaps and trail out
          // Done with for good: drop their layers (the H bitmap, six trail canvases, the flip circle).
          for (const el of [glyph, invert, ...trail.map((c) => c.el)]) el.style.display = 'none'
          setSettled(true)
        },
      })

      // 1. The crossing lines draw out from the centre.
      tl.to(state, { draw: 1, duration: LINES_IN / 1000, ease: 'power3.out' }, 0)

      // 2. The H grows; the box splits open with it.
      tl.to(state, { scale: 1, duration: GROW / 1000, ease: GROW_EASE }, LINES_IN / 1000)
      tl.to([labelW, labelH, ...crosses], { opacity: 1, duration: 0.3, ease: 'power1.out' }, LINES_IN / 1000)

      // 3. The rig glides left while "ello" is uncovered.
      const spreadAt = (LINES_IN + GROW) / 1000
      tl.to(state, { spread: 1, duration: SPREAD / 1000, ease: SPREAD_EASE }, spreadAt)

      // 4. As the H lands and "ello" is about to enter, the colours flip (spreading from the centre).
      tl.to(state, { invert: 1, duration: INVERT / 1000, ease: INVERT_EASE }, spreadAt)

      // 5. The introduction starts the moment "Hello" lands (the flip finishes under its first beat).
      tl.call(startIntro, null, spreadAt + SPREAD / 1000)

      // Dev only: lets the timeline be paused and scrubbed from the console while tuning.
      if (import.meta.env.DEV) window.__heroTimeline = tl
    }

    // On resize, re-measure (and redraw the bitmaps); the state is progress (0 → 1), so render()
    // re-derives every distance.
    const onResize = () => {
      if (!size) return
      measure()
      render()
    }

    // Measure only once the real font is in (sizes and bitmaps depend on it). Until `play`, sit at
    // the start: lines undrawn, nothing visible — the loader is still on top.
    document.fonts.load('700 1em Manrope').then(() => {
      if (cancelled) return
      if (play) start()
      else {
        measure()
        render()
      }
    })

    window.addEventListener('resize', onResize)
    return () => {
      cancelled = true
      tl?.kill()
      tl2?.kill()
      ratchet.close()
      window.removeEventListener('resize', onResize)
    }
  }, [play])

  // The laptop: its lid on the landing, and the dive into its screen as the page scrolls.
  useEffect(() => {
    const root = rootRef.current
    const figEl = figRef.current
    const lapSvg = lapSvgRef.current
    const diveSvg = diveRef.current
    const scene = sceneRef.current
    const shadow = shadowRef.current
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const still = createLaptop(lapSvg)
    const moving = createLaptop(diveSvg)
    // The word on the dive's screen (see SCREEN_WORD): laid out in the screen's own units, mapped onto
    // its face each frame.
    const NS = 'http://www.w3.org/2000/svg'
    const screenWord = document.createElementNS(NS, 'g')
    const screenText = document.createElementNS(NS, 'text')
    screenWord.setAttribute('class', 'hero__screen-word')
    screenText.setAttribute('x', String(W / 2))
    screenText.setAttribute('y', String(-(SCREEN.v0 + SCREEN.v1) / 2))
    screenText.setAttribute('font-size', String((SCREEN.u1 - SCREEN.u0) * SCREEN_WORD_SIZE))
    screenText.textContent = SCREEN_WORD
    screenWord.append(screenText)
    const clamp01 = (v) => Math.min(1, Math.max(0, v))
    const part = (p, [a, b]) => clamp01((p - a) / (b - a))
    const ease = (v) => (v < 0.5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2) // cubic in-out
    const mix = (a, b, t) => a + (b - a) * t

    // ── The lid on the landing: a spring (Hairline's), aimed by the pointer or the tour ──
    const sp = { x: LID_REST, v: 0, t: LID_REST }
    const drawStill = () => still.draw({ ...REST_VIEW, lid: sp.x })
    drawStill()
    let raf = 0
    let last = 0
    let live = false // landed
    let pointing = false
    let diving = false
    let tourAt = 0
    let tourTimer = 0
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const n = Math.max(1, Math.ceil(dt * 240))
      const h = dt / n
      for (let i = 0; i < n; i++) {
        sp.v += (-100 * (sp.x - sp.t) - 18 * sp.v) * h
        sp.x += sp.v * h
      }
      const resting = Math.abs(sp.x - sp.t) < 0.05 && Math.abs(sp.v) < 0.5
      if (resting) {
        sp.x = sp.t
        sp.v = 0
      }
      drawStill()
      raf = resting ? 0 : requestAnimationFrame(step)
    }
    const aim = (target) => {
      sp.t = target
      if (diving) return
      if (reduced) {
        sp.x = target
        drawStill()
        return
      }
      if (!raf) {
        last = performance.now()
        raf = requestAnimationFrame(step)
      }
    }
    const tour = () => {
      clearTimeout(tourTimer)
      if (!live || pointing || diving || reduced) return
      const y = TOUR[tourAt++ % TOUR.length]
      aim(y === null ? LID_REST : lidForPointer(y, LID_MAX))
      tourTimer = setTimeout(tour, y === null ? 1800 : 2100)
    }
    const onMove = (e) => {
      if (!live || diving) return
      pointing = true
      clearTimeout(tourTimer)
      const r = lapSvg.getBoundingClientRect()
      aim(lidForPointer(((e.clientY - r.top) / r.height) * BOX.h, LID_MAX))
    }
    const onLeave = () => {
      if (!pointing) return
      pointing = false
      aim(LID_REST)
      clearTimeout(tourTimer)
      tourTimer = setTimeout(tour, 1200)
    }
    figEl.addEventListener('pointermove', onMove)
    figEl.addEventListener('pointerleave', onLeave)
    lapApi.current = {
      live() {
        live = true
        tour()
      },
    }

    // ── The dive ──
    let geo = null // sizes and framings, per viewport
    let lidFrom = LID_REST // where the lid was when the dive began
    const measure = () => {
      const rr = root.getBoundingClientRect()
      const vw = rr.width
      const vh = rr.height
      // The landing's view, in screen px (the still figure's box: Hairline's 400 × 320 view).
      const fr = lapSvg.getBoundingClientRect()
      const u = fr.width / BOX.w
      const rest = { az: 45, k: 0.5, S: REST_VIEW.S * u, ox: fr.left - rr.left + REST_VIEW.ox * u, oy: fr.top - rr.top + REST_VIEW.oy * u }
      // Facing us: about 0.42 of the width (and room for the open lid); then the screen fills the height.
      const Smid = Math.min((vw * 0.42) / W, (vh * 0.5) / 132)
      // The screen covers the viewport: whichever of its sides needs more.
      const Send = Math.max((vh * 1.03) / (SCREEN.v1 - SCREEN.v0), (vw * 1.03) / (SCREEN.u1 - SCREEN.u0))
      geo = { vw, vh, rest, Smid, Send }
    }

    const renderDive = (p) => {
      if (p <= 0.0005) {
        if (!diving) return
        diving = false
        diveSvg.style.display = 'none'
        lapSvg.style.visibility = ''
        scene.style.opacity = ''
        shadow.style.opacity = '1'
        sp.x = lidFrom
        sp.v = 0
        drawStill()
        tour()
        return
      }
      if (!diving) {
        diving = true
        lidFrom = sp.x
        clearTimeout(tourTimer)
        cancelAnimationFrame(raf)
        raf = 0
        diveSvg.style.display = 'block'
        lapSvg.style.visibility = 'hidden'
      }
      if (!geo) measure()
      const { vw, vh, rest, Smid, Send } = geo
      const away = ease(part(p, DIVE.away))
      scene.style.opacity = String(Math.round((1 - away) * 1000) / 1000)
      shadow.style.opacity = String(Math.round((1 - away) * 1000) / 1000)

      const come = ease(part(p, DIVE.come))
      const turn = ease(part(p, DIVE.turn))
      const lift = ease(part(p, DIVE.lift))
      const into = ease(part(p, DIVE.into))
      const lid = lift > 0 ? mix(0, LID_FACE, lift) : mix(lidFrom, 0, ease(part(p, DIVE.shut)))
      // The turn swings past facing us, then settles back square (two eased legs).
      const t1 = turn / SWING.at
      const az =
        turn < SWING.at ? mix(45, SWING.past, ease(t1)) : mix(SWING.past, 0, ease((turn - SWING.at) / (1 - SWING.at)))
      const bump = Math.sin(Math.PI * turn) // 0 → 1 → 0 over the turn
      const k = mix(0.5, K_FACE, turn) + SWING.tip * bump // tips forward to show its top mid-swing
      const roll = SWING.bank * Math.sin(Math.PI * Math.min(1, turn * 1.15)) // banks into the swing

      // It comes forward about the middle of its base, from where it stood to just below the middle.
      const pivot = [W / 2, D / 2, 0]
      const from = projector(rest)(...pivot)
      let S = mix(rest.S, Smid, come) * (1 + SWING.swell * Math.sin(Math.PI * come)) // swells as it passes
      const rel = projector({ az, k, S })(...pivot)
      let ox = mix(from[0], vw / 2, come) - rel[0]
      let oy = mix(from[1], vh * 0.62, come) - vh * SWING.arc * Math.sin(Math.PI * come) - rel[1] // arcs up
      if (into > 0) {
        // Then into the screen: its middle comes to the viewport's as the view closes in on it. The lid
        // may still be opening, so the middle is taken on the lid as it stands (square by the end).
        const centre = onScreen(lid, W / 2, (SCREEN.v0 + SCREEN.v1) / 2)
        const at = projector({ az, k, S, ox, oy })(...centre)
        const S2 = S * (Send / S) ** into
        const rel2 = projector({ az, k, S: S2 })(...centre)
        ox = mix(at[0], vw / 2, into) - rel2[0]
        oy = mix(at[1], vh / 2, into) - rel2[1]
        S = S2
      }
      moving.draw({ lid, az, k, S, ox, oy })
      // The screen's word: the screen's (u, -v) onto its face as it stands (the camera is a parallel
      // projection, so the map is affine), drawn over the figure.
      const shown = ease(part(lift, SCREEN_WORD_IN)) * (1 - ease(part(into, SCREEN_WORD_OUT)))
      if (shown > 0.001) {
        const P = projector({ az, k, S, ox, oy })
        const o = P(...onScreen(lid, 0, 0))
        const eu = P(...onScreen(lid, 1, 0))
        const ev = P(...onScreen(lid, 0, 1))
        const m = [eu[0] - o[0], eu[1] - o[1], o[0] - ev[0], o[1] - ev[1], o[0], o[1]]
        screenWord.setAttribute('transform', `matrix(${m.map((n) => Math.round(n * 1000) / 1000).join(' ')})`)
        screenWord.style.opacity = String(Math.round(shown * 1000) / 1000)
        if (screenWord.parentNode !== diveSvg || diveSvg.lastChild !== screenWord) diveSvg.append(screenWord)
      } else if (screenWord.parentNode) {
        screenWord.remove()
      }
      // The bank: the drawing turned about its middle (gone by the time the lid opens).
      const mid = projector({ az, k, S, ox, oy })(W / 2, D / 2, 0)
      diveSvg.style.transformOrigin = `${Math.round(mid[0])}px ${Math.round(mid[1])}px`
      diveSvg.style.transform = Math.abs(roll) > 0.01 ? `rotate(${roll.toFixed(2)}deg)` : ''
    }

    const stage = root.closest('.stage')
    // The last of the dive, on its own (see LID_OPEN). Every forward pass of the open lid plays all
    // of it, the same way, however the scroll got there (a slow scroll, a hard flick, End, a link
    // that jumps past it): the scroll is held at the open lid, the swoosh starts, and the view goes
    // through the screen on the swoosh's own clock, so picture and sound can't drift apart. Then
    // the scroll moves on into About and is let go (About holds it again for its switch).
    const swoosh = reduced ? null : createSwoosh()
    let auto = null
    let lastP = 0
    const holdAt = () => stage.offsetTop + window.innerHeight * HERO_RUN * LID_OPEN
    const endDive = () => {
      gsap.ticker.remove(autoTick)
      auto = null
      stageState.diving = false
    }
    let clock = null
    let wall = 0
    const autoTick = () => {
      // The audio clock; if it ever stalls, the page's own clock finishes the dive anyway.
      const stalled = (performance.now() - wall) / 1000 > DIVE_AUTO + 0.5
      const k = stalled ? 1 : Math.min(1, Math.max(0, clock()) / DIVE_AUTO)
      renderDive(LID_OPEN + (1 - LID_OPEN) * k)
      if (k < 1) return
      endDive()
      lastP = 1 // (so landing in About isn't read as another pass of the lid)
      onHoldRef.current?.(false, stage.offsetTop + window.innerHeight * HERO_RUN + 2)
    }
    const autoDive = () => {
      auto = true
      stageState.diving = true // About keeps out of it till it's done
      onHoldRef.current?.(true, holdAt())
      clock = swoosh.play()
      wall = performance.now()
      renderDive(LID_OPEN)
      gsap.ticker.add(autoTick)
    }
    const trigger = stage
      ? ScrollTrigger.create({
          trigger: stage,
          start: 'top top',
          end: () => `+=${window.innerHeight * HERO_RUN}`, // the hero's share of the stage
          onUpdate: (self) => {
            const p = self.progress
            const prev = lastP
            lastP = p
            if (auto) return
            if (!reduced && prev < LID_OPEN && p >= LID_OPEN) autoDive()
            else renderDive(p)
          },
          onRefresh: (self) => {
            geo = null
            if (!auto) renderDive(self.progress)
          },
        })
      : null
    const onResize = () => {
      geo = null
    }
    window.addEventListener('resize', onResize)

    return () => {
      trigger?.kill()
      if (auto) {
        endDive()
        onHoldRef.current?.(false)
      }
      swoosh?.close()
      cancelAnimationFrame(raf)
      clearTimeout(tourTimer)
      figEl.removeEventListener('pointermove', onMove)
      figEl.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('resize', onResize)
      lapSvg.replaceChildren()
      diveSvg.replaceChildren()
      lapApi.current = null
    }
  }, [])

  // The spec sheets glitch now and then: every few seconds a short run of one tag scrambles into
  // symbols, then decodes back, left to right. Monospace, so nothing shifts. Only once they're shown.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const sheets = [metaTopRef.current, metaBottomRef.current].filter(Boolean)
    const lines = sheets.flatMap((el) => [...el.querySelectorAll('.hero__meta-line')])
    if (!lines.length) return
    const rand = (a, b) => a + Math.random() * (b - a)
    const pick = (list) => list[Math.floor(Math.random() * list.length)]
    let timer = 0
    const active = new Map() // text node → { original, ticker }

    const restore = (node) => {
      const a = active.get(node)
      if (!a) return
      clearInterval(a.ticker)
      node.data = a.original
      active.delete(node)
    }
    const scramble = (node) => {
      const original = node.data
      const len = Math.min(original.length, Math.round(rand(SCRAMBLE_RUN[0], SCRAMBLE_RUN[1])))
      const from = Math.floor(Math.random() * (original.length - len + 1))
      const ticks = SCRAMBLE_TICKS
      let tick = 0
      const ticker = setInterval(() => {
        tick++
        if (tick >= ticks) return restore(node)
        // Characters settle back left to right over the glitch's second half.
        const settled = Math.max(0, Math.floor(((tick - ticks / 2) / (ticks / 2)) * len))
        let out = original.slice(0, from)
        for (let i = 0; i < len; i++) {
          out += i < settled ? original[from + i] : SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
        }
        node.data = out + original.slice(from + len)
      }, SCRAMBLE_STEP)
      active.set(node, { original, ticker })
    }
    const glitch = () => {
      const free = lines.filter((l) => l.closest('.hero__meta.is-on') && !active.has(l.firstChild))
      if (free.length && !document.hidden) {
        const first = pick(free)
        scramble(first.firstChild)
        const rest = free.filter((l) => l !== first)
        if (rest.length && Math.random() < SCRAMBLE_PAIR) scramble(pick(rest).firstChild)
      }
      timer = setTimeout(glitch, rand(SCRAMBLE_EVERY[0], SCRAMBLE_EVERY[1]))
    }
    timer = setTimeout(glitch, rand(SCRAMBLE_EVERY[0], SCRAMBLE_EVERY[1]))
    return () => {
      clearTimeout(timer)
      for (const node of [...active.keys()]) restore(node)
    }
  }, [])

  // A spec sheet: groups of tags, each line wiping in after the last.
  const metaSheet = (groups, ref, side) => {
    const before = (g) => groups.slice(0, g).flat().length // lines in the groups above
    return (
      <div ref={ref} className={`hero__meta hero__meta--${side}`} aria-hidden="true">
        {groups.map((lines, g) => (
          <div key={g} className="hero__meta-group">
            {lines.map((text, i) => (
              <span key={text} className="hero__meta-line" style={{ '--i': before(g) + i }}>
                {text}
              </span>
            ))}
          </div>
        ))}
      </div>
    )
  }

  // A line: a window onto a strip with a hairline through it (see Hero.css).
  const track = (
    <div className="rig__track">
      {Array.from({ length: RUNS }, (_, run) => (
        <div key={run} className="rig__unit" />
      ))}
    </div>
  )
  // A word's own rig line (short, faded at the ends; sized and placed by renderIntro).
  const localLine = (word, side) => {
    const dir = side === 'top' || side === 'bottom' ? 'h' : 'v'
    return (
      <div
        key={`${word}-${side}`}
        ref={(el) => (localRefs.current[word][side] = el)}
        className={`rig__line rig__line--${dir} rig__line--${side} rig__local`}
        aria-hidden="true"
      >
        {dir === 'v' ? <div className="rig__rotor">{track}</div> : track}
      </div>
    )
  }
  // The top/bottom line again, in short pieces that can follow a curve (shown only while bending).
  const bendLine = (key) => (
    <div
      ref={(el) => (bendRefs.current[key] = el)}
      className={`rig__line rig__line--h rig__line--${key} rig__bend`}
      aria-hidden="true"
    >
      {Array.from({ length: SEGMENTS }, (_, i) => (
        <div key={i} className="rig__seg">
          <div className="rig__track">
            {Array.from({ length: SEG_RUNS }, (_, run) => (
              <div key={run} className="rig__unit" />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
  const line = (key, dir) => (
    <div
      ref={(el) => (lineRefs.current[key] = el)}
      className={`rig__line rig__line--${dir} rig__line--${key}`}
      style={{ clipPath: 'inset(50%)' }}
      aria-hidden="true"
    >
      {dir === 'v' ? <div className="rig__rotor">{track}</div> : track}
    </div>
  )

  return (
    <section ref={rootRef} className="hero" aria-label="Introduction">
      <div ref={sceneRef} className="hero__scene">
      {metaSheet(META_TOP, metaTopRef, 'top')}
      {metaSheet(META_BOTTOM, metaBottomRef, 'bottom')}
      {line('top', 'h')}
      {line('bottom', 'h')}
      {line('left', 'v')}
      {line('right', 'v')}
      {bendLine('top')}
      {bendLine('bottom')}
      {[...WORDS, 'fig'].map((word) => SIDES.map((side) => localLine(word, side)))}
      <span ref={labelWRef} className="rig__label" style={{ opacity: 0 }} aria-hidden="true" />
      <span ref={labelHRef} className="rig__label" style={{ opacity: 0 }} aria-hidden="true" />
      {[0, 1, 2, 3].map((i) => (
        <span key={i} ref={(el) => (crossRefs.current[i] = el)} className="rig__cross" style={{ opacity: 0 }} aria-hidden="true" />
      ))}
      {/* The H's gold trail: pre-rendered copies (gold + under-the-flip), moved by render(). */}
      {TRAIL.map((_, i) => (
        <div
          key={i}
          ref={(el) => {
            if (el) trailRefs.current[i] = { el, gold: el.children[0], flip: el.children[1] }
          }}
          className="hero__trail"
          aria-hidden="true"
        >
          <canvas />
          <canvas style={{ opacity: 0 }} />
        </div>
      ))}
      {/* The moving H while it animates (a bitmap); the real text H below takes over when it settles. */}
      <canvas ref={glyphRef} className="hero__glyph" aria-hidden="true" />
      {/* Split into "H" + "ello" for the animation; read as one word. */}
      <h1 className="hero__title" aria-label="Hello, I’m Faheem">
        <span ref={hRef} className="hero__h" style={{ opacity: 0 }} aria-hidden="true">
          H
        </span>
        <span ref={elloRef} className="hero__ello" aria-hidden="true">
          <span ref={elloInnerRef} className="hero__ello-inner">
            ello
          </span>
        </span>
        <span ref={imRef} className="hero__word" aria-hidden="true">
          I’m
        </span>
        <span ref={faRef} className="hero__word" aria-hidden="true">
          {FA_TEXT}
        </span>
      </h1>
      <div ref={invertRef} className="hero__invert" aria-hidden="true" />
      {/* Mounted once "Hello" has settled, so the strip's own entrance plays then. */}
      {SHOW_STACK && settled && (
        <div ref={stackRef} className="hero__stack">
          <LogoLoop
            logos={STACK}
            speed={40}
            logoHeight={30}
            gap={56}
            labels="hover"
            hoverSpeed={0}
            draggable={false}
            fadeOut
            fadeOutWidth={0.18}
            ariaLabel="Tools I work with"
          />
        </div>
      )}
      </div>
      {/* The figure that lands beside the name (a Hairline line drawing; it answers the pointer). */}
      <div ref={figRef} className="hero__figure">
        <div ref={shadowRef} className="hero__figure-shadow" aria-hidden="true" />
        <svg
          ref={lapSvgRef}
          className="laptop-svg"
          viewBox={`0 0 ${BOX.w} ${BOX.h}`}
          role="img"
          aria-label="A laptop, its lid following the pointer"
        />
      </div>
      {/* The flip back to dark as the laptop lands (over the laptop too: its lines come out light). */}
      <div ref={darkenRef} className="hero__darken" aria-hidden="true" />
      {/* The laptop through the dive, drawn in screen pixels. */}
      <svg ref={diveRef} className="laptop-svg hero__dive" aria-hidden="true" />
    </section>
  )
}
