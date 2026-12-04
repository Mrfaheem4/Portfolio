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
const REST_AFTER_DROP = 300 // a beat once the droplet has settled, before the exit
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
const WEIGHT = 300 // Light, the resting weight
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

// Moments after 100, in loader time relative to 100.
const AT_IMPACT = SWELL + COLLAPSE
const AT_LANDING = AT_IMPACT + DROP * DROP_LANDS_AT
const AT_EXIT = AT_IMPACT + DROP + REST_AFTER_DROP

const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3)
const clamp01 = (x) => Math.min(Math.max(x, 0), 1)
const sec = (ms) => ms / 1000
// When the natural curve crosses a given progress (inverse of easeOutCubic over DURATION).
const crossesAt = (p) => DURATION * (1 - Math.cbrt(1 - p))

function whenAssetsReady() {
  const fonts = document.fonts
    ? Promise.all([document.fonts.load('300 1em "Cabinet Grotesk"'), document.fonts.ready])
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

  useEffect(() => {
    const root = rootRef.current
    const ring = ringRef.current
    const arc = arcRef.current
    const num = countRef.current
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

      // Keeps running through the exit fade; stops when the loader unmounts.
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
      </div>
    </div>
  )
}
