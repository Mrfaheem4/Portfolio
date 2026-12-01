import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { CustomEase } from 'gsap/CustomEase'
import { createLoaderClock } from '../lib/loaderClock.js'
import { createLoaderSound } from '../lib/loaderSound.js'
import './Loader.css'

gsap.registerPlugin(CustomEase)

/*
 * Loader v1. Spec: docs/decision.md → Components → Loader.
 *
 * One master clock (loaderClock.js) drives everything: the counter, the ring, the swell, the
 * collapse, the droplet and every sound. If the page lags, the clock pauses instead of jumping, and
 * the sound follows it (loaderSound.js), so picture and sound stay locked together.
 *
 * Progress follows an ease-out cubic curve over ~3.2s, but it's tied to real
 * loading (fonts + page load):
 *   - ready early  → the curve just runs to 100
 *   - ready late   → the curve stops at 90 and creeps toward 99; once ready, it finishes in a short ease
 *   - never ready  → it's forced to finish at 4.5s
 *
 * A dial tick plays on every 10. At 100: the ring swells to 104% (digits go bold, ring goes thin)
 * and eases back. Then it collapses on itself into a small solid blob (click), which lands like a
 * droplet (click), then the exit.
 */

const DURATION = 3200 // natural run time of the curve
const MAX = 4500 // hard ceiling, finish no matter what
const HOLD = 0.9 // where the curve waits if assets aren't ready
const CREEP_TO = 0.99 // how far it inches while waiting
const FINISH = 600 // ease from wherever it's waiting to 100 once ready
const SWELL = 900 // at 100 the ring grows slightly, then returns to its size — once, no overshoot
const COLLAPSE = 520 // ring pulls in on itself until it's a solid blob — starts the moment the swell ends
const DROP = 520 // the blob lands like a droplet: squash, hop, settle
const REST_AFTER_DROP = 120 // a short beat once the droplet has settled, before it splits
const EXIT = 400 // placeholder exit (the real exit is still to be decided)
const DOT_PX = 28 // diameter of the blob the ring collapses into
const HOP_PX = 30 // how high the droplet rebounds
const RADIUS = 60 // leaves room for the 12px stroke inside the 128 viewBox at the smallest (240px) ring

// Completion swell: one smooth breath out and back, no overshoot. Everything in it shares one shape:
// out to the peak (40%) with a strong ease-out, back with an ease-in-out.
//   - ring scale 100% → 104% → 100%
//   - digits Light → Bold → Light (the weight shifts from the ring to the number, then back)
//   - ring stroke 12px → 6px → 12px
const SWELL_PEAK_AT = 0.4
CustomEase.create('swellOut', '0.23, 1, 0.32, 1')
CustomEase.create('swellBack', '0.77, 0, 0.175, 1')
const SCALE_PEAK = 1.04
const WEIGHT = 300 // Manrope Light, the resting weight
const WEIGHT_PEAK = 700
const STROKE_PEAK = 6 // px at the peak (resting is --stroke-px, 12)

// Collapse curve: quadratic ease-in. Still accelerates into the impact like gravity, but its last
// frames move about half as far as a cubic would — big per-frame jumps on a thin bright ring are
// what read as a "trail" of rings.
const COLLAPSE_EASE = 'power1.in'
// Motion blur that follows the ring's speed: px of blur per px moved in a frame, and a ceiling.
// Fills the gaps between frames while it's fast; zero when slow or still.
const BLUR_PER_PX = 0.22
const BLUR_MAX = 3.5

// Droplet (GSAP keyframes; durations are fractions of DROP). power2 = cubic.
// Squashes against the blob's bottom edge (the "ground").
const DROP_LANDS_AT = 0.72 // where in the droplet it comes back down (the second click)
const dropKeyframes = (hop) => [
  { scaleX: 1.45, scaleY: 0.62, y: 0, duration: 0.14, ease: 'power2.out' }, // impact squash
  { scaleX: 0.94, scaleY: 1.08, y: -hop, duration: 0.31, ease: 'power2.out' }, // apex, stretched
  { scaleX: 1.18, scaleY: 0.86, y: 0, duration: 0.27, ease: 'power2.in' }, // lands (at 0.72), smaller squash
  { scaleX: 0.97, scaleY: 1.03, y: 0, duration: 0.14, ease: 'power2.out' },
  { scaleX: 1, scaleY: 1, y: 0, duration: 0.14, ease: 'power2.out' },
]

// Split → orbit → Welcome. The settled blob pulls apart into five gooey blobs that move out to an
// orbit, grow, and keep circling slowly around "Welcome".
const BLOBS = 5
const SPLIT = 1100 // the pull-apart, from one blob to five in orbit
const SPLIT_OFFSETS = [0, 55, 20, 85, 40] // ms, per blob: non-uniform so the tear reads as fluid, not mechanical
const SPLIT_EASE = 'power3.inOut' // slow start (necks stretch), quick separation, soft arrival
const ORBIT_RADIUS = 0.43 // × ring size: distance of each blob from the centre (clear of the words)
const BLOB_END_RADIUS = 0.12 // × ring size: each blob's final radius (48px on a 400px ring)
const ORBIT_DEG_PER_S = 30 // one turn every 12s: calm
// During the split the colours turn: background to light, blobs and words to dark (see .loader__invert).
const INVERT_EASE = 'power2.inOut'
const INVERT_SPAN = 0.8 // × SPLIT: the inversion has covered the screen before the blobs arrive
const DOTS_IN = 600 // the dot grid fades in as the inversion finishes spreading
// Goo: blur (viewBox units, 100 = ring size). Small at rest so the hand-off blob keeps its exact size,
// larger mid-split so the necks between blobs stretch further before they snap.
const GOO_BLUR_REST = 1.4
const GOO_BLUR_SPLIT = 2.6
// Words in the centre, one after another. Each rises from just below while coming into focus out of a
// blur, holds, then lifts away blurring as the next one rises in (they overlap, like a crossfade).
// The last one stays.
const WORDS = ['Greetings', 'Welcome']
const WORD_FIRST_AT = 0.45 // × SPLIT: the first word starts as the blobs clear the centre
const WORD_IN = 750
const WORD_HOLD = 700
const WORD_OUT = 550
const WORD_OVERLAP = 300 // the next word starts rising this long before the previous has fully left
const WORD_RISE = 0.45 // em: how far below a word starts
const WORD_LIFT = 0.3 // em: how far up a word drifts as it leaves
const WORD_BLUR_IN = 12 // px
const WORD_BLUR_OUT = 8 // px
const FINAL_HOLD = 1200 // the last word + orbit, before the exit

// Moments after 100, in loader time relative to 100.
const AT_IMPACT = SWELL + COLLAPSE
const AT_LANDING = AT_IMPACT + DROP * DROP_LANDS_AT
const AT_SPLIT = AT_IMPACT + DROP + REST_AFTER_DROP
const WORD_STARTS = WORDS.map((_, i) => AT_SPLIT + SPLIT * WORD_FIRST_AT + i * (WORD_IN + WORD_HOLD + WORD_OUT - WORD_OVERLAP))
const AT_EXIT = WORD_STARTS.at(-1) + WORD_IN + FINAL_HOLD

const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3)
const clamp01 = (x) => Math.min(Math.max(x, 0), 1)
const sec = (ms) => ms / 1000
// When the natural curve crosses a given progress (inverse of easeOutCubic over DURATION).
const crossesAt = (p) => DURATION * (1 - Math.cbrt(1 - p))

function whenAssetsReady() {
  const fonts = document.fonts
    ? Promise.all([document.fonts.load('300 1em Manrope'), document.fonts.ready])
    : Promise.resolve()
  const load =
    document.readyState === 'complete'
      ? Promise.resolve()
      : new Promise((resolve) => window.addEventListener('load', resolve, { once: true }))
  return Promise.all([fonts, load])
}

export default function Loader({ onDone }) {
  const rootRef = useRef(null)
  const ringRef = useRef(null)
  const arcRef = useRef(null)
  const countRef = useRef(null)
  const orbitRef = useRef(null)
  const gooBlurRef = useRef(null)
  const welcomeRef = useRef(null)
  const invertRef = useRef(null)
  const dotsRef = useRef(null)

  useEffect(() => {
    const root = rootRef.current
    const ring = ringRef.current
    const arc = arcRef.current
    const num = countRef.current
    const orbit = orbitRef.current
    const gooBlur = gooBlurRef.current
    const welcome = welcomeRef.current
    const invert = invertRef.current
    const dots = dotsRef.current
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let raf = 0
    let timers = []
    let cancelled = false
    let assetsReady = false

    const later = (fn, ms) => timers.push(setTimeout(fn, ms))

    const exit = (ms) => {
      root.style.setProperty('--exit-ms', `${ms}ms`)
      root.dataset.state = 'exit'
      later(() => onDone?.(), ms)
    }

    whenAssetsReady().then(() => {
      if (!cancelled) assetsReady = true
    })

    // Reduced motion: no ring animation, no counting, no sound — a full static ring, then a short fade.
    if (reduced) {
      root.dataset.state = 'static'
      const start = performance.now()
      const check = () => {
        if (assetsReady || performance.now() - start >= MAX) exit(250)
        else raf = requestAnimationFrame(check)
      }
      raf = requestAnimationFrame(check)
      return () => {
        cancelled = true
        cancelAnimationFrame(raf)
        timers.forEach(clearTimeout)
      }
    }

    const clock = createLoaderClock()
    // Created up front so the files are decoding while the counter starts.
    const sound = createLoaderSound()

    // ── Counting ────────────────────────────────────────────────────────────────────────────────
    let readyAt = null // loader time assets became ready (or MAX forced it)
    let shown = 0 // last progress painted
    let held = false // true once the curve has been capped while waiting for assets
    let finishFrom = null // { t, p } once finishing from a hold
    let doneAt = null // loader time the counter reaches 100, once it's known
    let lastCount = -1

    // Ticks 10…90 always cross on the natural curve (the curve is never capped below HOLD), so their
    // moments are known now. 100 is cued once its moment is known (see below).
    for (let k = 1; k <= 9; k++) sound.cue(crossesAt(k / 10), 'tick')

    const progressAt = (t) => {
      if (finishFrom) return finishFrom.p + (1 - finishFrom.p) * easeOutCubic(clamp01((t - finishFrom.t) / FINISH))
      const curve = easeOutCubic(clamp01(t / DURATION))
      if (readyAt !== null) {
        // Ready. If we were being held back, ease from here to 100; otherwise keep riding the curve.
        if (held) {
          finishFrom = { t, p: shown }
          return shown
        }
        return curve
      }
      // Not ready yet: follow the curve up to HOLD, then creep slowly toward CREEP_TO.
      const creep = HOLD + (CREEP_TO - HOLD) * clamp01((t - DURATION * 0.5) / (MAX - DURATION * 0.5))
      const p = Math.min(curve, Math.max(creep, shown))
      if (p < curve) held = true
      return p
    }

    const paint = (p) => {
      shown = p
      arc.style.strokeDashoffset = String(1 - p)
      // At 100, drop the dash entirely: the dash's two butt ends leave an anti-aliased seam at 12 o'clock.
      if (p >= 1) arc.style.strokeDasharray = 'none'
      const n = p >= 1 ? 100 : Math.floor(p * 100)
      if (n !== lastCount) {
        num.textContent = String(n)
        lastCount = n
      }
    }

    // ── After 100: one GSAP timeline (swell → collapse → droplet), scrubbed by the clock ──────────
    let tl = null
    let t100 = null
    let exited = false

    const buildTimeline = () => {
      // A circle of radius rc with stroke width 2·rc is a solid disc of radius 2·rc.
      // So the blob is: r = outer/2 (viewBox units), stroke = outer (screen px, since --stroke-px is px).
      const pxPerUnit = ring.offsetWidth / 128
      const outerPx = DOT_PX / 2
      const rEnd = outerPx / 2 / pxPerUnit
      const stroke = parseFloat(getComputedStyle(arc).getPropertyValue('--stroke-px'))
      const svg = arc.ownerSVGElement

      // The entrance keyframe's fill would otherwise sit on top of the transforms below.
      ring.style.animation = 'none'

      const out = sec(SWELL * SWELL_PEAK_AT)
      const back = sec(SWELL * (1 - SWELL_PEAK_AT))
      const breath = (peak, rest) => [
        { ...peak, duration: out, ease: 'swellOut' },
        { ...rest, duration: back, ease: 'swellBack' },
      ]

      const t = gsap.timeline({ paused: true })

      // Swell
      t.set(ring, { transformOrigin: '50% 50%' }, 0)
      t.to(ring, { keyframes: breath({ scale: SCALE_PEAK }, { scale: 1 }) }, 0)
      t.to(num, { keyframes: breath({ fontWeight: WEIGHT_PEAK }, { fontWeight: WEIGHT }) }, 0)
      t.to(arc, { keyframes: breath({ '--stroke-px': STROKE_PEAK }, { '--stroke-px': stroke }) }, 0)

      // Collapse: radius in, stroke thickens until the hole closes into a solid blob.
      let lastRadiusPx = RADIUS * pxPerUnit
      t.fromTo(
        arc,
        { attr: { r: RADIUS }, '--stroke-px': stroke },
        {
          attr: { r: rEnd },
          '--stroke-px': outerPx,
          duration: sec(COLLAPSE),
          ease: COLLAPSE_EASE,
          immediateRender: false,
          onUpdate() {
            // Motion blur from this frame's travel, so fast frames smear instead of strobing.
            const radiusPx = Number(arc.getAttribute('r')) * pxPerUnit
            const blur = Math.min(Math.abs(lastRadiusPx - radiusPx) * BLUR_PER_PX, BLUR_MAX)
            lastRadiusPx = radiusPx
            svg.style.filter = blur > 0.2 ? `blur(${blur.toFixed(2)}px)` : ''
          },
          onComplete() {
            svg.style.filter = ''
          },
        },
        sec(SWELL),
      )
      // The number is pulled in with it, gone by halfway.
      t.to(num, { opacity: 0, scale: 0.6, duration: sec(COLLAPSE / 2), ease: COLLAPSE_EASE }, sec(SWELL))

      // Impact → droplet, squashing against the blob's bottom edge.
      t.set(ring, { transformOrigin: `50% ${50 + (outerPx / ring.offsetHeight) * 100}%` }, sec(AT_IMPACT))
      t.to(
        ring,
        { keyframes: dropKeyframes(HOP_PX).map((k) => ({ ...k, duration: sec(k.duration * DROP) })) },
        sec(AT_IMPACT),
      )

      // Split → orbit. The goo layer's viewBox is 100 units across the ring box.
      const unitPx = ring.offsetWidth / 100
      const blobR = outerPx / unitPx // the settled blob's radius (its disc radius is outerPx)
      const reach = ORBIT_RADIUS * 100
      const circles = [...orbit.querySelectorAll('circle')]

      // Hand-off: five blobs stacked exactly on the settled one read as that one blob.
      t.set(circles, { attr: { cx: 50, cy: 50, r: blobR } }, sec(AT_SPLIT))
      t.set(orbit, { visibility: 'visible', rotation: 0, transformOrigin: '50% 50%' }, sec(AT_SPLIT))
      t.set(arc, { opacity: 0 }, sec(AT_SPLIT))

      // Pull apart: each blob heads to its slot on the orbit (first one at 12 o'clock) and grows.
      // Slightly different start times, same arrival — the tear looks liquid, the landing looks composed.
      circles.forEach((c, i) => {
        const angle = -Math.PI / 2 + (i * 2 * Math.PI) / BLOBS
        const offset = SPLIT_OFFSETS[i % SPLIT_OFFSETS.length]
        t.to(
          c,
          {
            attr: { cx: 50 + reach * Math.cos(angle), cy: 50 + reach * Math.sin(angle), r: BLOB_END_RADIUS * 100 },
            duration: sec(SPLIT - offset),
            ease: SPLIT_EASE,
          },
          sec(AT_SPLIT + offset),
        )
      })
      // Colours turn as the blobs move: the inversion spreads as a circle from where the drop landed,
      // out past the corners of the screen. It outruns the blobs, so they're inside it (fully dark)
      // almost from the start — one gesture with the split.
      // A real circle scaled up from nothing (GPU-only, no per-frame repaint), sized to just cover
      // the screen's corners at full scale.
      const corner = Math.hypot(root.clientWidth, root.clientHeight) / 2
      invert.style.setProperty('--invert-size', `${Math.ceil(corner * 2) + 2}px`)
      t.fromTo(
        invert,
        { scale: 0 },
        { scale: 1, duration: sec(SPLIT * INVERT_SPAN), ease: INVERT_EASE, immediateRender: false },
        sec(AT_SPLIT),
      )
      // The dots fade in (opacity, GPU-only) as the inversion finishes spreading.
      t.to(dots, { opacity: 1, duration: sec(DOTS_IN), ease: 'power1.out' }, sec(AT_SPLIT + SPLIT * INVERT_SPAN * 0.6))

      // More goo while they're close (longer necks), back to rest once they've separated.
      t.to(gooBlur, { attr: { stdDeviation: GOO_BLUR_SPLIT }, duration: sec(SPLIT * 0.4), ease: 'sine.inOut' }, sec(AT_SPLIT))
      t.to(
        gooBlur,
        { attr: { stdDeviation: GOO_BLUR_REST }, duration: sec(SPLIT * 0.6), ease: 'sine.inOut' },
        sec(AT_SPLIT + SPLIT * 0.4),
      )

      // Orbit: spins up while splitting (quadratic, so it reaches cruising speed exactly as they
      // arrive), then turns at a constant, calm speed until the loader leaves.
      const spinUp = (ORBIT_DEG_PER_S * sec(SPLIT)) / 2
      t.to(orbit, { rotation: spinUp, duration: sec(SPLIT), ease: 'power1.in' }, sec(AT_SPLIT))
      const cruise = AT_EXIT - (AT_SPLIT + SPLIT) + EXIT
      t.to(
        orbit,
        { rotation: spinUp + ORBIT_DEG_PER_S * sec(cruise), duration: sec(cruise), ease: 'none' },
        sec(AT_SPLIT + SPLIT),
      )

      // Words: rise from beneath out of a blur, hold, lift away blurring as the next rises in.
      // While still, a word carries no filter and no 3D transform: either would turn it into a
      // flattened image with cruder edge smoothing (and 3D can leave it on a fractional pixel).
      const em = parseFloat(getComputedStyle(welcome).fontSize)
      const words = [...welcome.children]
      const still = { filter: 'none', y: 0 }
      words.forEach((word, i) => {
        const at = WORD_STARTS[i]
        t.fromTo(
          word,
          { opacity: 0, y: WORD_RISE * em, filter: `blur(${WORD_BLUR_IN}px)` },
          {
            opacity: 1,
            y: 0,
            filter: 'blur(0px)',
            duration: sec(WORD_IN),
            ease: 'power3.out',
            force3D: false,
            immediateRender: false,
          },
          sec(at),
        )
        t.set(word, still, sec(at + WORD_IN))
        if (i === words.length - 1) return // the last word stays
        t.fromTo(
          word,
          { filter: 'blur(0px)' },
          {
            opacity: 0,
            y: -WORD_LIFT * em,
            filter: `blur(${WORD_BLUR_OUT}px)`,
            duration: sec(WORD_OUT),
            ease: 'power2.in',
            force3D: false,
            immediateRender: false,
          },
          sec(at + WORD_IN + WORD_HOLD),
        )
      })
      return t
    }

    // ── The frame loop: clock → reconcile sound → draw → schedule sound ─────────────────────────
    const frame = (now) => {
      // 1. Advance the clock. On a stall it pauses instead of jumping.
      const step = clock.frame(now)
      let time = step.time

      // 2. After a stall, pull back sounds that haven't started. If one already started during the
      //    freeze, jump the picture to its moment so they meet again on this frame.
      const heard = sound.reconcile({ time, stalled: step.stalled })
      if (heard !== null) time = clock.catchUp(heard)

      // 3. Draw this moment.
      if (t100 === null) {
        if (readyAt === null && (assetsReady || time >= MAX)) readyAt = time
        const p = progressAt(time)

        // The moment of 100 becomes known: on the natural curve once assets are ready and it was
        // never held, or at the end of the finishing ease after a hold.
        if (doneAt === null) {
          if (finishFrom) doneAt = finishFrom.t + FINISH
          else if (readyAt !== null && !held) doneAt = DURATION
          if (doneAt !== null) {
            sound.cue(doneAt, 'tickFinal')
            sound.cue(doneAt + AT_IMPACT, 'click1')
            sound.cue(doneAt + AT_LANDING, 'click2')
          }
        }

        paint(p)
        if (p >= 1) {
          t100 = doneAt ?? time
          tl = buildTimeline()
        }
      }

      if (tl) {
        tl.time(sec(Math.max(0, time - t100)))
        if (!exited && time - t100 >= AT_EXIT) {
          exited = true
          exit(EXIT)
        }
      }

      // 4. Hand sounds due in the next ~1.5 frames to the audio hardware, timed to this frame.
      sound.schedule({ time, now, displayMs: step.frameMs })

      // Keeps running through the exit fade (the orbit keeps turning); stops when the loader unmounts.
      raf = requestAnimationFrame(frame)
    }

    raf = requestAnimationFrame(frame)

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      timers.forEach(clearTimeout)
      tl?.kill()
      // Safe: unmount comes after the exit, by which point click 2's tail has finished.
      sound.close()
    }
  }, [onDone])

  return (
    <div ref={rootRef} className="loader" data-state="run" aria-busy="true">
      <span className="loader__sr" role="status">
        Loading
      </span>
      <div ref={ringRef} className="loader__ring" aria-hidden="true">
        {/* 128-unit viewBox; CSS scales stroke-width so it renders at --stroke-px screen px at any ring size. */}
        <svg viewBox="0 0 128 128">
          {/* pathLength=1 so dashoffset maps straight to progress (1 → empty, 0 → full) */}
          <circle ref={arcRef} className="loader__arc" cx="64" cy="64" r={RADIUS} pathLength="1" />
        </svg>
        <span className="loader__count">
          <span ref={countRef} className="loader__num">
            0
          </span>
        </span>
        <div ref={orbitRef} className="loader__orbit">
          {/* 100-unit viewBox over the ring box; the centre (50, 50) is where the blob lands. The filter
              area is fitted to the blobs (orbit 43 + radius 12, plus ~3× the blur): the blur is
              recomputed every frame while they move, so every unit of area costs. */}
          <svg className="loader__goo" viewBox="0 0 100 100">
            <defs>
              <filter id="loader-goo" filterUnits="userSpaceOnUse" x="-14" y="-14" width="128" height="128">
                <feGaussianBlur ref={gooBlurRef} in="SourceGraphic" stdDeviation={GOO_BLUR_REST} />
                {/* Alpha × 6 − 2.4: the edge sits at ~40% coverage (overlapping blurs pass it → liquid
                    necks), with a gentle ramp so the edge is soft (~2–3px) rather than cut. */}
                <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 6 -2.4" />
              </filter>
            </defs>
            <g filter="url(#loader-goo)">
              {Array.from({ length: BLOBS }, (_, i) => (
                <circle key={i} cx="50" cy="50" r="0" />
              ))}
            </g>
          </svg>
        </div>
      </div>
      <div ref={welcomeRef} className="loader__welcome" aria-hidden="true">
        {WORDS.map((word) => (
          <span key={word}>{word}</span>
        ))}
      </div>
      <div ref={invertRef} className="loader__invert" />
      <div ref={dotsRef} className="loader__dots" />
    </div>
  )
}
