import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import LogoLoop from './LogoLoop.jsx'
import { createRatchet, ratchetVoice, ratchetLock, RATCHET_NOTCHES, RATCHET_MIN_GAP } from '../lib/ratchetSound.js'
import { Laptop } from '@lucasmarkes/hairline/react'
import { UPM, CAP_HEIGHT, GLYPHS } from './faheemOutline.js'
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
 * its rig merges into the Hello rig. "Hello I’m" then rises into the top-left, small, and "Faheem" is
 * drawn on the big line below it, CAD-style (outlines, anchor points, dimensions), then filled; one
 * rig around both.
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
// Tokens carried along the lines, between the dashes.
const TOKENS = ['X', '</>', 'O', '<br/>']
// Enough pattern runs (480px each) to cover a 4K-wide screen plus one run of travel.
const RUNS = 10

// Colour flip as "ello" is about to enter: the inversion spreads from the centre over this long.
const INVERT = 700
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
const BUILD_AT = 0.3 // after the rise starts, "Faheem" starts being drawn beneath it
const BUILD_MERGE = 0.8 // the main rig grows to take in "Faheem" as it's drawn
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
// The spec sheets above and below the name: short engineering tags, in groups (blank line between).
const META_TOP = [['01', 'SOFTWARE_ENGINEER', 'FULL_STACK', 'TYPE_SAFE'], ['CLEAN_ARCHITECTURE']]
const META_BOTTOM = [['SCALABLE_SYSTEMS', 'INTERFACE_ENGINEERING', 'PERFORMANCE_FIRST'], ['BUILD', 'TEST', 'DEPLOY', '02']]
const META_GAP = 22 // px between a sheet and the rig's line
// "Faheem" is drawn as a vector under construction (outlines + anchor points, like a pen-tool shape).
const FA_TEXT = 'Faheem'
// It doesn't fall: it's drawn in place under "Hello I’m". First its outline, anchors and dimensions
// (going in), then it fills as the dimensions draw back (coming out), letter by letter, left to right.
const HOLLOW = 1.0 // s: going in, first letter to last
const HOLD = 0.35 // s: held hollow, fully dimensioned
const FILL = 1.1 // s: coming back out
const FILL_EACH = 0.45 // of each phase: one letter's own part (the rest is the stagger)
const CONSTRUCT = HOLLOW + HOLD + FILL // s: the whole drawing
// Its drawing carries dimensions, like a CAD sheet (in font units, so they scale with the word;
// the numbers are kept at a fixed size on screen).
const X_HEIGHT = -Math.min(...GLYPHS.m.anchors.map(([, y]) => y)) // the top of the m
const DIM_BELOW = 300 // the letters' widths: this far under the baseline
const DIM_SIDE = 260 // the heights: this far out from the word
const TICK = 55 // half the length of a dimension's end slash
const DIM_TEXT = 10 // px on screen
const SVG_NS = 'http://www.w3.org/2000/svg'
const clamp01 = (v) => Math.min(1, Math.max(0, v))
const seg = (v, a, b) => clamp01((v - a) / (b - a)) // v's progress through [a, b]
const ease = (v) => v * v * (3 - 2 * v) // smoothstep: eases in and out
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

export default function Hero({ play = true, onIntroDone }) {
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
  const invertRef = useRef(null)
  const trailRefs = useRef([])
  const imRef = useRef(null)
  const faRef = useRef(null)
  const constructRef = useRef(null)
  const localRefs = useRef({ im: {}, fa: {}, fig: {} }) // each word's own rig: { top, bottom, left, right }
  const bendRefs = useRef({}) // the bendable copies of the top/bottom lines
  const stackRef = useRef(null)
  const figRef = useRef(null)
  const shadowRef = useRef(null)
  const gridRef = useRef(null)
  const metaTopRef = useRef(null)
  const metaBottomRef = useRef(null)
  const glowRef = useRef(null)
  const [figLive, setFigLive] = useState(false) // landed: the figure walks through its motion on its own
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
    const invert = invertRef.current
    const trail = trailRefs.current // [{ el, gold, flip }]
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const wordEls = { im: imRef.current, fa: faRef.current }
    const construct = constructRef.current
    const letterEls = [...construct.querySelectorAll('.construct__letter')].map((g) => ({
      g,
      fill: g.querySelector('.construct__fill'),
      frame: g.querySelector('.construct__frame'),
      dims: g.querySelector('.construct__dims'),
      anchor: g.querySelector('.construct__anchor'),
      anchorIn: g.querySelector('.construct__anchor-in'),
    }))
    const figEl = figRef.current
    const shadowEl = shadowRef.current
    // Once the landing is complete: the dot floor comes up, and the nav comes in.
    const introDone = () => {
      gridRef.current?.classList.add('is-on')
      metaTopRef.current?.classList.add('is-on')
      metaBottomRef.current?.classList.add('is-on')
      onIntroDoneRef.current?.()
    }
    const locals = localRefs.current
    const bend = bendRefs.current
    const bendSegs = { top: [...bend.top.children], bottom: [...bend.bottom.children] }

    // The introduction's values: the pull-back, each word's fall / landing sag / merge, and the final
    // layout. Sags go 0 → 1 → a little negative → 0.
    const p2 = { on: false, room: 0, final: 0, dropIm: 0, sagIm: 0, mergeIm: 0, mergeFa: 0, place: 0, dropFig: 0, sagFig: 0, mergeFig: 0, hollowFa: 0, fillFa: 0 }
    let world = null // the introduction's layout (see measureWorld)

    // Lines that only exist while needed (display: none otherwise — no layer, no running animation).
    // When one appears, its dash animation is set to the main lines' moment, so the dashes line up.
    const mainDash = () => top.querySelector('.rig__track')?.getAnimations()[0]
    const showStrips = (container, on) => {
      if (on === (container.style.display === 'block')) return
      container.style.display = on ? 'block' : 'none'
      if (!on) return
      const ref = mainDash()
      if (!ref) return
      for (const track of container.querySelectorAll('.rig__track')) {
        const anim = track.getAnimations()[0]
        if (anim) anim.currentTime = ref.currentTime
      }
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
      placeConstruct()
    }

    // The outlines sit exactly on the real letters: each at its letter's x (kerning and tracking as
    // the browser set them), on the baseline (the word's box is trimmed to cap height: its bottom).
    const placeConstruct = () => {
      const el = wordEls.fa
      const text = el.firstChild
      const box = el.getBoundingClientRect()
      const unscale = el.offsetWidth / box.width
      const fs = parseFloat(getComputedStyle(el).fontSize)
      size.faFont = fs
      const range = document.createRange()
      const px = fs / UPM
      const xs = letterEls.map((_, i) => {
        range.setStart(text, i)
        range.setEnd(text, i + 1)
        return (range.getBoundingClientRect().left - box.left) * unscale
      })
      xs.push((range.getBoundingClientRect().right - box.left) * unscale) // the last letter's end
      letterEls.forEach(({ g, dims }, i) => {
        g.setAttribute('transform', `translate(${xs[i]} ${el.offsetHeight}) scale(${px})`)
        const w = (xs[i + 1] - xs[i]) / px // the letter's width, in font units
        const parts = [dimension(0, DIM_BELOW, w, DIM_BELOW, 0, (w * px).toFixed(1), 'h')]
        // The word's heights, off the last letter (the left side is the rig's own height label's):
        // x-height, then cap height further out.
        if (i === letterEls.length - 1) {
          parts.push(dimension(w + DIM_SIDE, 0, w + DIM_SIDE, -X_HEIGHT, w, `X ${(X_HEIGHT * px).toFixed(1)}`, 'v'))
          parts.push(dimension(w + DIM_SIDE * 2.6, 0, w + DIM_SIDE * 2.6, -CAP_HEIGHT, w, `CAP ${(CAP_HEIGHT * px).toFixed(1)}`, 'v'))
        }
        dims.replaceChildren(...parts.flat())
      })
    }

    // A dimension, as on a technical drawing: extension lines out from the letter, the dimension
    // line between them with a slash at each end, and its measurement (from (x1,y1) to (x2,y2);
    // 'h' runs under the letter from its baseline, 'v' beside it from edge x0).
    const dimension = (x1, y1, x2, y2, x0, label, dir) => {
      const line = (ax, ay, bx, by, cls) => {
        const l = document.createElementNS(SVG_NS, 'line')
        l.setAttribute('x1', ax)
        l.setAttribute('y1', ay)
        l.setAttribute('x2', bx)
        l.setAttribute('y2', by)
        l.setAttribute('class', cls)
        return l
      }
      const out = []
      if (dir === 'h') {
        out.push(line(x1, 60, x1, y1 + 60, 'construct__ext is-down'), line(x2, 60, x2, y2 + 60, 'construct__ext is-down'))
      } else {
        const gap = Math.sign(x1 - x0) * 60
        const way = x1 < x0 ? 'is-left' : 'is-right'
        out.push(
          line(x0 + gap, y1, x1 + gap, y1, `construct__ext ${way}`),
          line(x0 + gap, y2, x2 + gap, y2, `construct__ext ${way}`),
        )
      }
      out.push(line(x1, y1, x2, y2, `construct__dim construct__run ${dir === 'h' ? 'is-h' : 'is-v'}`))
      for (const [x, y] of [[x1, y1], [x2, y2]]) {
        out.push(line(x - TICK, y + TICK, x + TICK, y - TICK, 'construct__dim construct__tick'))
      }
      const t = document.createElementNS(SVG_NS, 'text')
      t.setAttribute('class', 'construct__num')
      t.textContent = label
      if (dir === 'h') {
        t.setAttribute('x', (x1 + x2) / 2)
        t.setAttribute('y', y1 + 40)
        t.setAttribute('dominant-baseline', 'hanging')
      } else {
        const tx = x1 + Math.sign(x1 - x0) * 70
        const ty = (y1 + y2) / 2
        t.setAttribute('transform', `translate(${tx} ${ty}) rotate(-90)`)
        t.setAttribute('dominant-baseline', x1 < x0 ? 'auto' : 'hanging')
      }
      t.setAttribute('text-anchor', 'middle')
      out.push(t)
      return out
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

    // "Faheem" under construction: drawn as outlines, anchors and dimensions, then each letter fills
    // in (left to right) and its frame lets go; done, the real text takes over (crisp).
    let constructUnit = 0
    const renderConstruct = (hollow, fill, k) => {
      const done = hollow <= 0 || fill >= 1 // only while it's under construction
      put(construct, 'display', done ? 'none' : 'block')
      put(wordEls.fa, 'color', done ? '' : 'transparent')
      if (done) return
      // Font units per screen px, for the numbers' size (rounded: rewritten only when it changes).
      const unit = Math.round((UPM / size.faFont / k) * 100) / 100
      if (unit !== constructUnit) {
        constructUnit = unit
        construct.style.setProperty('--dim-text', `${unit * DIM_TEXT}px`)
      }
      const n = letterEls.length
      const r2 = (v) => String(Math.round(v * 100) / 100)
      letterEls.forEach(({ fill: f, frame, dims, anchor, anchorIn }, i) => {
        const start = (i / Math.max(1, n - 1)) * (1 - FILL_EACH)
        const h = clamp01((hollow - start) / FILL_EACH) // this letter going in
        const o = clamp01((fill - start) / FILL_EACH) // …and coming back out
        // The ink pours in once the drawing is done.
        put(f, 'opacity', r2(ease(o)))
        // The outline and its anchors are drawn first; they let go once the ink is in.
        const a = ease(seg(h, 0.1, 0.6)) * (1 - ease(seg(o, 0.5, 1)))
        put(frame, 'opacity', r2(a))
        put(anchor, 'strokeWidth', `${r2(6 * a)}px`) // the boxes grow from nothing
        put(anchorIn, 'strokeWidth', `${r2(3.5 * a)}px`)
        // The dimensions stretch out to their points once the outline is up, and draw back first.
        const d = o > 0 ? 1 - ease(seg(o, 0, 0.6)) : ease(seg(h, 0.35, 1))
        const v = [seg(d, 0, 0.45), seg(d, 0.2, 0.75), seg(d, 0.55, 0.85), seg(d, 0.6, 1)].map((x) => r2(ease(x)))
        const key = v.join()
        if (dims.dataset.k !== key) {
          dims.dataset.k = key
          dims.style.setProperty('--ext', v[0]) // extension lines out from the letter
          dims.style.setProperty('--run', v[1]) // the dimension line, from its middle to both ends
          dims.style.setProperty('--tick', v[2]) // the end slashes
          dims.style.setProperty('--num', v[3]) // the measurement
          dims.style.display = d > 0 ? '' : 'none'
        }
      })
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
        // "I’m" falls onto the line; "Faheem" doesn't move: it's drawn where it ends up.
        const drop = isIm ? p2.dropIm : p2.hollowFa > 0 ? 1 : 0
        const sag = isIm ? p2.sagIm * SAG_DEPTH * rowH : 0 // px on screen; the word rides the line down
        const merge = isIm ? p2.mergeIm : p2.mergeFa
        const x = isIm ? mix(wd.x, wd.fin, up) : wd.fin
        // "I’m" rides up with "Hello", shrinking with it; "Faheem" keeps the baseline at full size.
        const ws = isIm ? mix(1, SMALL_HELLO, up) : 1
        const base = isIm ? mix(W.yb, W.line1Base, up) : W.yb
        const fallen = isIm ? -W.fall * (1 - drop) : 0
        impacts.push({ c: sx(x + (wd.w * ws) / 2), a: sag, sig: SAG_SPREAD * wd.w * c.k })


        put(wd.el, 'opacity', drop > 0 ? '1' : '0')
        if (key === 'fa') renderConstruct(p2.hollowFa, p2.fillFa, c.k)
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

    const startIntro = () => {
      if (reduced) {
        Object.assign(p2, {
          on: true, room: 1, final: 1, dropIm: 1, mergeIm: 1, mergeFa: 1, place: 1, dropFig: 1, mergeFig: 1, hollowFa: 1, fillFa: 1,
        })
        render()
        introDone()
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

      // "Hello I’m" rises to the top-left, and "Faheem" is drawn beneath it.
      const riseAt = landIm + RISE_AT
      tl2.to(p2, { final: 1, duration: RISE, ease: 'power3.inOut' }, riseAt)
      tl2.to(p2, { place: 1, duration: RISE, ease: 'power3.inOut' }, riseAt)
      const buildAt = riseAt + BUILD_AT
      tl2.to(p2, { hollowFa: 1, duration: HOLLOW, ease: 'none' }, buildAt)
      tl2.to(p2, { mergeFa: 1, duration: BUILD_MERGE, ease: 'power2.inOut' }, buildAt)
      tl2.to(p2, { fillFa: 1, duration: FILL, ease: 'none' }, buildAt + HOLLOW + HOLD)

      // The figure: the last landing, once "Faheem" is whole.
      const landFig = buildAt + CONSTRUCT
      tl2.to(p2, { dropFig: 1, duration: DROP, ease: 'power2.in' }, landFig - DROP)
      sagAt(tl2, 'sagFig', landFig, 1.1)
      tl2.to(p2, { mergeFig: 1, duration: MERGE, ease: 'expo.out' }, landFig)
      tl2.call(shake, [1.1], landFig)
      tl2.call(() => ratchet.thud('fig'), null, landFig)
      tl2.call(() => setFigLive(true), null, landFig + MERGE)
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
        gsap.set([labelW, labelH], { opacity: 1 })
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
      tl.to([labelW, labelH], { opacity: 1, duration: 0.3, ease: 'power1.out' }, LINES_IN / 1000)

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

  // The dot floor's focus: a soft patch of darker dots that drifts after the pointer (eased, so it
  // trails a little behind it rather than sticking to it). Fine pointers only; it rests when still.
  useEffect(() => {
    const glow = glowRef.current
    if (!glow || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let x = 0
    let y = 0
    let tx = 0
    let ty = 0
    let raf = 0
    let seen = false
    const step = () => {
      x += (tx - x) * 0.12
      y += (ty - y) * 0.12
      const done = Math.abs(tx - x) < 0.3 && Math.abs(ty - y) < 0.3
      if (done) {
        x = tx
        y = ty
      }
      glow.style.transform = `translate(${x}px, ${y}px)`
      raf = done ? 0 : requestAnimationFrame(step)
    }
    const onMove = (e) => {
      const r = glow.parentElement.getBoundingClientRect()
      tx = e.clientX - r.left
      ty = e.clientY - r.top
      if (!seen || reduced) {
        seen = true
        x = tx
        y = ty
        glow.classList.add('is-on')
      }
      if (!raf) raf = requestAnimationFrame(step)
    }
    const onLeave = () => glow.classList.remove('is-on')
    const onEnter = () => seen && glow.classList.add('is-on')
    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    document.documentElement.addEventListener('pointerenter', onEnter)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      document.documentElement.removeEventListener('pointerenter', onEnter)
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

  // A line: a window onto a strip of dashes + tokens that slides along it (see Hero.css).
  const track = (
    <div className="rig__track">
      {Array.from({ length: RUNS }, (_, run) => (
        <div key={run} className="rig__unit">
          {TOKENS.map((token) => (
            <span key={token} className="rig__token">
              {token}
            </span>
          ))}
        </div>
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
              <div key={run} className="rig__unit">
                {TOKENS.map((token) => (
                  <span key={token} className="rig__token">
                    {token}
                  </span>
                ))}
              </div>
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
      {/* The floor: a faint isometric dot grid (the laptop's angles), darker around the pointer. */}
      <div ref={gridRef} className="hero__grid" aria-hidden="true">
        <div ref={glowRef} className="hero__grid-glow" />
      </div>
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
          <svg ref={constructRef} className="construct" aria-hidden="true">
            {[...FA_TEXT].map((ch, i) => {
              const { d, anchors } = GLYPHS[ch]
              const dots = anchors.map(([x, y]) => `M${x} ${y}h0`).join('')
              return (
                <g key={i} className="construct__letter">
                  <path className="construct__fill" d={d} />
                  <g className="construct__frame">
                    <path className="construct__outline" d={d} />
                    <path className="construct__anchor" d={dots} />
                    <path className="construct__anchor-in" d={dots} />
                  </g>
                  <g className="construct__dims" />
                </g>
              )
            })}
          </svg>
        </span>
      </h1>
      {/* The figure that lands beside the name (a Hairline line drawing; it answers the pointer). */}
      <div ref={figRef} className="hero__figure">
        <div ref={shadowRef} className="hero__figure-shadow" aria-hidden="true" />
        <Laptop theme="light" intensity={0.6} play={figLive} label="A laptop, its lid following the pointer" />
      </div>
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
    </section>
  )
}
