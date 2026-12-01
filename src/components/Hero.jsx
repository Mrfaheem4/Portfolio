import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import WaveHand from './WaveHand.jsx'
import './Hero.css'

/*
 * Landing hero: "Hello" inside a measurement rig. Spec: docs/decision.md → Components → Hero.
 *
 * Four dashed lines span the screen. They start as one horizontal and one vertical line crossing at
 * the centre, then split apart as the H grows from nothing — always hugging its box, with live pixel
 * labels for width and height. Once the H is full height, the whole rig glides left while the right
 * line sweeps on like a cursor, uncovering "ello" in reading order; the box widens with it and
 * "Hello" lands centred.
 *
 * Everything is derived from three numbers per frame — H scale, rig shift, ello reveal — so the
 * lines, labels and letters can't disagree. Lines and letters move by transform only.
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
// The waving hand sits on the box's top-right corner, like the reference: about a third of the
// cap height, its lower-left tucked just outside the corner, resting across the top line.
const HAND_SIZE = 0.38 // height, × cap height
const HAND_GAP = 0.06 // × its size: gap right of the right line
const HAND_RISE = 0.72 // × its size: how much of it sits above the top line
const HAND_EDGE = 12 // px it keeps clear of the screen's right edge…
const HAND_SWING_ROOM = 0.2 // …plus this × its size, so it stays on screen at the wave's peak tilt

export default function Hero({ play = true }) {
  const rootRef = useRef(null)
  const hRef = useRef(null)
  const elloRef = useRef(null)
  const elloInnerRef = useRef(null)
  const lineRefs = useRef({})
  const labelWRef = useRef(null)
  const labelHRef = useRef(null)
  const handRef = useRef(null)

  useEffect(() => {
    const root = rootRef.current
    const h = hRef.current
    const ello = elloRef.current
    const elloInner = elloInnerRef.current
    const { top, bottom, left, right } = lineRefs.current
    const labelW = labelWRef.current
    const labelH = labelHRef.current
    const hand = handRef.current
    // The drawing's width ÷ height, from its viewBox.
    const handBox = hand.firstElementChild.viewBox.baseVal
    const handAspect = handBox && handBox.height ? handBox.width / handBox.height : 1
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // The values everything is derived from, all 0 → 1: line draw-in, H scale, and the spread (rig
    // glides left + "ello" uncovered). Distances come from the current measurements each frame, so a
    // resize mid-way (or after) still lands centred.
    const state = { draw: 0, scale: 0, spread: 0 }
    let size = null // measured at full size (see measure)

    // Ink extents above/below the baseline, measured from the real glyphs: the l's rise above the
    // H's cap height and the round letters (e, o) dip just below the baseline, so a cap-height box
    // would let them poke through the lines.
    const ink = document.createElement('canvas').getContext('2d')
    const inkOf = (text, font) => {
      ink.font = font
      const m = ink.measureText(text)
      return { ascent: m.actualBoundingBoxAscent, descent: m.actualBoundingBoxDescent }
    }

    const measure = () => {
      gsap.set(h, { clearProps: 'transform' })
      const hRect = h.getBoundingClientRect()
      const elloRect = elloInner.getBoundingClientRect()
      const style = getComputedStyle(h)
      const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      size = {
        cx: root.clientWidth / 2,
        cy: root.clientHeight / 2,
        hW: hRect.width,
        hH: hRect.height, // trimmed to cap height: the element's bottom is the baseline
        elloW: elloRect.width,
        inkH: inkOf('H', font),
        inkWord: inkOf('Hello', font),
      }
    }

    // Lay everything out for the current state.
    const render = () => {
      if (!size) return
      const { cx, cy, hW, hH, elloW, inkH, inkWord } = size
      const { draw, scale, spread } = state
      const reveal = spread
      const shift = -(elloW / 2) * spread // at 1, the whole word is centred

      // H: its box centred on the (shifted) centre, scaled from that centre.
      const hx = cx + shift - hW / 2
      const hy = cy - hH / 2
      h.style.transform = `translate(${hx}px, ${hy}px) scale(${scale})`

      // "ello": sits right after the H and is uncovered left to right, in reading order. The reveal
      // edge is exactly where the rig's right line is, so the line sweeps across like a cursor.
      ello.style.transform = `translate(${hx + hW}px, ${hy}px)`
      ello.style.clipPath = `inset(-50% ${(1 - reveal) * elloW}px -50% 0)`

      // The box hugs what's visible. Vertically it follows the real ink: the H's at first, easing to
      // the whole word's (the l's tops, the round letters' bottoms) as "ello" is uncovered. Measured
      // from the H's centre, scaled with it; the baseline is hH/2 below that centre.
      const ascent = inkH.ascent + (inkWord.ascent - inkH.ascent) * reveal
      const descent = inkH.descent + (inkWord.descent - inkH.descent) * reveal
      const boxLeft = cx + shift - (hW * scale) / 2
      const boxRight = cx + shift + (hW * scale) / 2 + reveal * elloW
      const boxTop = cy + scale * (hH / 2 - ascent)
      const boxBottom = cy + scale * (hH / 2 + descent)

      // Lines: centred on the box edges (translate), drawn out from the centre by unmasking — not by
      // scaling, which would squash the tokens.
      const hidden = (1 - draw) * 50
      top.style.transform = `translateY(${boxTop - LINE_HALF}px)`
      bottom.style.transform = `translateY(${boxBottom - LINE_HALF}px)`
      left.style.transform = `translateX(${boxLeft - LINE_HALF}px)`
      right.style.transform = `translateX(${boxRight - LINE_HALF}px)`
      for (const line of [top, bottom]) line.style.clipPath = `inset(0 ${hidden}% 0 ${hidden}%)`
      for (const line of [left, right]) line.style.clipPath = `inset(${hidden}% 0 ${hidden}% 0)`

      // Width above the top line, by the right edge; height beside the left line, centred.
      labelW.textContent = `${Math.round(boxRight - boxLeft)}px`
      labelW.style.transform = `translate(${boxRight}px, ${boxTop}px) translate(-100%, calc(-100% - ${LABEL_GAP}px))`
      labelH.textContent = `${Math.round(boxBottom - boxTop)}px`
      labelH.style.transform = `translate(${boxLeft}px, ${(boxTop + boxBottom) / 2}px) translate(calc(-100% - ${LABEL_GAP}px), -50%)`

      // The hand rides the box's top-right corner — but never past the screen's right edge.
      const handSize = hH * HAND_SIZE
      const handX = Math.min(
        boxRight + handSize * HAND_GAP,
        cx * 2 - handSize * handAspect - HAND_EDGE - handSize * HAND_SWING_ROOM,
      )
      hand.style.setProperty('--hand-size', `${handSize}px`)
      hand.style.transform = `translate(${handX}px, ${boxTop - handSize * HAND_RISE}px)`
      // On once "Hello" has fully landed (and off again if the timeline is scrubbed back).
      hand.classList.toggle('is-on', spread >= 0.999)
    }

    let tl = null
    let cancelled = false

    const finalState = () => {
      state.draw = 1
      state.scale = 1
      state.spread = 1
    }

    const start = () => {
      measure()
      if (reduced) {
        finalState()
        gsap.set([labelW, labelH], { opacity: 1 })
        render()
        return
      }
      render()

      tl = gsap.timeline({ onUpdate: render })

      // 1. The crossing lines draw out from the centre.
      tl.to(state, { draw: 1, duration: LINES_IN / 1000, ease: 'power3.out' }, 0)

      // 2. The H grows; the box splits open with it.
      tl.to(state, { scale: 1, duration: GROW / 1000, ease: GROW_EASE }, LINES_IN / 1000)
      tl.to([labelW, labelH], { opacity: 1, duration: 0.3, ease: 'power1.out' }, LINES_IN / 1000)

      // 3. The rig glides left while "ello" slides out from behind the H.
      const spreadAt = (LINES_IN + GROW) / 1000
      tl.to(state, { spread: 1, duration: SPREAD / 1000, ease: SPREAD_EASE }, spreadAt)

      // Dev only: lets the timeline be paused and scrubbed from the console while tuning.
      if (import.meta.env.DEV) window.__heroTimeline = tl
    }

    // On resize, re-measure; the state is progress (0 → 1), so render() re-derives every distance.
    const onResize = () => {
      if (!size) return
      measure()
      render()
    }

    // Measure only once the real font is in (sizes depend on it). Until `play`, sit at the start:
    // lines undrawn, nothing visible — the loader is still on top.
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
      window.removeEventListener('resize', onResize)
    }
  }, [play])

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
    <section ref={rootRef} className="hero" aria-label="Hello">
      <div className="hero__dots" aria-hidden="true" />
      {line('top', 'h')}
      {line('bottom', 'h')}
      {line('left', 'v')}
      {line('right', 'v')}
      <span ref={labelWRef} className="rig__label" style={{ opacity: 0 }} aria-hidden="true" />
      <span ref={labelHRef} className="rig__label" style={{ opacity: 0 }} aria-hidden="true" />
      {/* Split into "H" + "ello" for the animation; read as one word. */}
      <h1 className="hero__title" aria-label="Hello">
        <span ref={hRef} className="hero__h" style={{ transform: 'scale(0)' }} aria-hidden="true">
          H
        </span>
        <span ref={elloRef} className="hero__ello" aria-hidden="true">
          <span ref={elloInnerRef} className="hero__ello-inner">
            ello
          </span>
        </span>
      </h1>
      <div ref={handRef} className="hero__hand">
        <WaveHand />
      </div>
    </section>
  )
}
