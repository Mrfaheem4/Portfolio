import { useEffect, useRef } from 'react'
import { createLoaderSound } from '../lib/loaderSound.js'
import './Loader.css'

/*
 * Loader v1. Spec: docs/decision.md → Components → Loader.
 *
 * Progress follows an ease-out cubic curve over ~3.2s, but it's tied to real
 * loading (fonts + page load):
 *   - ready early  → the curve just runs to 100
 *   - ready late   → the curve stops at 90 and creeps toward 99; once ready, it finishes in a short ease
 *   - never ready  → it's forced to finish at 4.5s
 * The ring and the counter read the same value every frame, so they can't drift.
 *
 * At 100: the ring swells to 104% (digits go bold, ring goes thin) and eases back to rest.
 * Then it collapses on itself into a small solid blob that lands like a droplet (squash, hop, settle), then the exit.
 */

const DURATION = 3200 // natural run time of the curve
const MAX = 4500 // hard ceiling, finish no matter what
const HOLD = 0.9 // where the curve waits if assets aren't ready
const CREEP_TO = 0.99 // how far it inches while waiting
const FINISH = 600 // ease from wherever it's waiting to 100 once ready
const SWELL = 900 // at 100 the ring grows slightly, then returns to its size — once, no overshoot
const COLLAPSE = 420 // ring pulls in on itself until it's a solid blob — starts the moment the swell ends
const DROP = 520 // the blob lands like a droplet: squash, hop, settle
const REST_AFTER_DROP = 300 // a beat once the droplet has settled
const EXIT = 400 // placeholder exit (the real exit is still to be decided)
const TICK_LOOKAHEAD = 100 // ms: schedule a dial tick this far ahead (more than output latency + a frame)
const DOT_PX = 28 // diameter of the blob the ring collapses into
const HOP_PX = 30 // how high the droplet rebounds

// Standard cubic curves (easings.net) for the physical part: gravity accelerates, rebound decelerates.
const EASE_IN_CUBIC = 'cubic-bezier(0.32, 0, 0.67, 0)'
const EASE_OUT_CUBIC = 'cubic-bezier(0.33, 1, 0.68, 1)'

// Droplet: every frame uses the same transform list so it interpolates cleanly.
// Origin is the blob's bottom edge (the "ground"), set before this plays.
const DROP_LANDS_AT = 0.72 // offset in the droplet where it comes back down (the second click)
const dropKeyframes = (hop) => [
  { transform: 'translateY(0) scale(1, 1)', easing: EASE_OUT_CUBIC },
  { transform: 'translateY(0) scale(1.45, 0.62)', offset: 0.14, easing: EASE_OUT_CUBIC }, // impact squash
  { transform: `translateY(${-hop}px) scale(0.94, 1.08)`, offset: 0.45, easing: EASE_IN_CUBIC }, // apex, stretched
  { transform: 'translateY(0) scale(1.18, 0.86)', offset: DROP_LANDS_AT, easing: EASE_OUT_CUBIC }, // lands, smaller squash
  { transform: 'translateY(0) scale(0.97, 1.03)', offset: 0.86, easing: EASE_OUT_CUBIC },
  { transform: 'translateY(0) scale(1, 1)' },
]

// Completion swell: one smooth breath out and back, no overshoot. Everything in it shares one shape:
// out to the peak with a strong ease-out (responds immediately), back with ease-in-out (settles gently).
//   - ring scale 100% → 104% → 100% (transform: compositor)
//   - digits Light → Bold → Light     (font-weight: repaints, but one short element, once)
//   - ring stroke 12px → 6px → 12px   (the weight shifts from the ring to the number, then back)
const SCALE_PEAK = 'scale(1.04)'
const WEIGHT = 300 // Manrope Light, the resting weight
const WEIGHT_PEAK = 700
const STROKE_PEAK = 6 // px at the peak (resting is --stroke-px, 12)
const swell = (prop, rest, peak) => [
  { [prop]: rest, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
  { [prop]: peak, offset: 0.4, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' },
  { [prop]: rest },
]
const RADIUS = 60 // leaves room for the 12px stroke inside the 128 viewBox at the smallest (240px) ring

const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3)
const clamp01 = (x) => Math.min(Math.max(x, 0), 1)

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

  useEffect(() => {
    const root = rootRef.current
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let raf = 0
    let timers = []
    let cancelled = false
    let readyAt = null // ms since start
    const start = performance.now()

    const later = (fn, ms) => timers.push(setTimeout(fn, ms))

    const exit = (ms) => {
      root.style.setProperty('--exit-ms', `${ms}ms`)
      root.dataset.state = 'exit'
      later(() => onDone?.(), ms)
    }

    whenAssetsReady().then(() => {
      if (!cancelled && readyAt === null) readyAt = performance.now() - start
    })

    // Reduced motion: no ring animation, no counting — a full static ring, then a short fade.
    if (reduced) {
      root.dataset.state = 'static'
      const check = () => {
        const t = performance.now() - start
        if (readyAt !== null || t >= MAX) exit(250)
        else raf = requestAnimationFrame(check)
      }
      raf = requestAnimationFrame(check)
      return () => {
        cancelled = true
        cancelAnimationFrame(raf)
        timers.forEach(clearTimeout)
      }
    }

    // Created up front so the files are decoding while the counter starts.
    const sound = createLoaderSound()

    let shown = 0 // last progress we painted
    let held = false // true once the curve has been capped while waiting for assets
    let finishFrom = null // { t, p } once we switch to the finishing ease
    let lastCount = -1

    const paint = (p) => {
      shown = p
      arcRef.current.style.strokeDashoffset = String(1 - p)
      // At 100, drop the dash entirely: the dash's two butt ends leave an anti-aliased seam at 12 o'clock.
      if (p >= 1) arcRef.current.style.strokeDasharray = 'none'
      const n = p >= 1 ? 100 : Math.floor(p * 100)
      if (n !== lastCount) {
        countRef.current.textContent = String(n)
        lastCount = n
      }
    }

    // After the swell: the ring collapses into a solid blob, which lands like a droplet, then the exit.
    const collapse = () => {
      const ring = ringRef.current
      const arc = arcRef.current
      const num = countRef.current

      // A circle of radius rc with stroke width 2·rc is a solid disc of radius 2·rc.
      // So the blob is: r = outer/2 (viewBox units), stroke = outer (screen px, since --stroke-px is px).
      const pxPerUnit = ring.offsetWidth / 128
      const outerPx = DOT_PX / 2
      const rEnd = outerPx / 2 / pxPerUnit
      const strokeNow = getComputedStyle(arc).getPropertyValue('--stroke-px').trim()

      const pull = { duration: COLLAPSE, easing: EASE_IN_CUBIC, fill: 'forwards' }
      arc.animate(
        [
          { r: RADIUS, '--stroke-px': strokeNow },
          { r: rEnd, '--stroke-px': String(outerPx) },
        ],
        pull,
      )
      num.animate(
        [
          { opacity: 1, transform: 'scale(1)' },
          { opacity: 0, transform: 'scale(0.6)' },
        ],
        { ...pull, duration: COLLAPSE / 2 },
      )

      // Impact → droplet, squashing against the blob's bottom edge. Started now with a delay (not a
      // timer) so it begins on the exact frame the collapse ends.
      ring.style.transformOrigin = `50% calc(50% + ${outerPx}px)`
      const dropping = ring.animate(dropKeyframes(HOP_PX), { duration: DROP, delay: COLLAPSE })

      // Pin every part of this to one explicit start time, so the animations and the sound share a
      // clock (no waiting on `ready`, which never resolves in a background tab).
      const t0 = document.timeline.currentTime
      ;[...arc.getAnimations(), ...num.getAnimations(), dropping].forEach((a) => {
        if (a.playState === 'running' || a.pending) a.startTime = t0
      })

      // Click 1 on impact (collapse ends), click 2 when the droplet comes back down.
      const impactIn = t0 + COLLAPSE - performance.now()
      sound.clicks(impactIn, impactIn + DROP * DROP_LANDS_AT)

      later(() => exit(EXIT), COLLAPSE + DROP + REST_AFTER_DROP)
    }

    // Dial ticks on every 10 (10, 20 … 100). While the counter rides the natural curve, each crossing
    // time is known in advance, so the tick is scheduled on the audio clock slightly ahead and lands
    // exactly. If the curve is being held for slow assets (or finishing from a hold), the crossing
    // isn't predictable, so the tick plays the moment the number gets there.
    let nextTen = 1
    const dialTicks = (p) => {
      while (nextTen <= 10) {
        const target = nextTen / 10
        // Up to HOLD the curve is never capped; 100 is only certain once assets are ready and unheld.
        const predictable = !finishFrom && !held && (target <= HOLD || readyAt !== null)
        if (predictable) {
          const at = DURATION * (1 - Math.cbrt(1 - target)) // inverse of easeOutCubic
          const inMs = at - (performance.now() - start)
          if (inMs > TICK_LOOKAHEAD) return
          sound.tick(inMs, { final: nextTen === 10 })
        } else {
          if (p < target) return
          sound.tick(0, { final: nextTen === 10 })
        }
        nextTen++
      }
    }

    const tick = () => {
      const t = performance.now() - start
      if (t >= MAX && readyAt === null) readyAt = t

      const curve = easeOutCubic(clamp01(t / DURATION))
      let p

      if (finishFrom) {
        p = finishFrom.p + (1 - finishFrom.p) * easeOutCubic(clamp01((t - finishFrom.t) / FINISH))
      } else if (readyAt !== null) {
        // Ready. If we were being held back, ease from here to 100; otherwise keep riding the curve.
        if (held) {
          finishFrom = { t, p: shown }
          p = shown
        } else {
          p = curve
        }
      } else {
        // Not ready yet: follow the curve up to HOLD, then creep slowly toward CREEP_TO.
        const creep = HOLD + (CREEP_TO - HOLD) * clamp01((t - DURATION * 0.5) / (MAX - DURATION * 0.5))
        p = Math.min(curve, Math.max(creep, shown))
        if (p < curve) held = true
      }

      paint(p)
      dialTicks(p)

      if (p >= 1) {
        // 100 → swell (grows; digits bold, ring thin — then all back to rest) → collapse → droplet → exit
        const stroke = getComputedStyle(arcRef.current).getPropertyValue('--stroke-px').trim()
        ringRef.current.animate(swell('transform', 'scale(1)', SCALE_PEAK), { duration: SWELL })
        countRef.current.animate(swell('fontWeight', WEIGHT, WEIGHT_PEAK), { duration: SWELL })
        arcRef.current.animate(swell('--stroke-px', stroke, String(STROKE_PEAK)), { duration: SWELL })
        later(collapse, SWELL)
        return
      }
      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      timers.forEach(clearTimeout)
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
        {/* 128-unit viewBox; CSS scales stroke-width so it renders at 8 screen px at any ring size. */}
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
