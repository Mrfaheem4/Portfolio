import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { TOOL_GROUPS } from '../data/tools.js'
import { createRatchet } from '../lib/ratchetSound.js'
import './Toolkit.css'

/*
 * Toolkit: what I use. It takes over from Work on the same grid (pulled up over Work's way out, so
 * the two views are one picture at the swap; it's not drawn until then). Then, played on its own
 * clock once the scroll is in (and back, the same way, on the way out above):
 *
 *   1. "Toolkit" comes in, front and centre, on Work's navy grid.
 *   2. It turns, half a turn about its upright, like a sign: a short wind back, then round, past
 *      and settling (a click). At edge-on, with nothing of it showing, everything flips: the sheet
 *      goes warm white, its lines black, its glow a deep blood red; and the sign's back face reads
 *      "Tool" with "kit" in a script.
 *   3. The word rises to be the heading, and the sheet is drawn: each group's dimension line, its
 *      label, then its tools dropping into place.
 *
 * Each tool's logo is quiet (in the sheet's ink) until pointed at (or tapped): then in its own
 * colours, with a note under its group of what it's for and where it's used.
 */

const RUN = 1.3 // × the view: how long the sheet stays pinned
const PLAY_AT = 0.08 // × the view past the takeover: the turn plays
const REVERSE_SPEED = 2.6 // going back up: the same play, backwards, this much faster
const CLICK = { rate: 0.86, volume: 0.09 }

export default function Toolkit() {
  const rootRef = useRef(null)
  const [active, setActive] = useState(null) // the tool pointed at: its key

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger)
    const root = rootRef.current
    const pin = root.querySelector('.tk__pin')
    const title = root.querySelector('.tk__title')
    const rise = root.querySelector('.tk__rise')
    const sign = root.querySelector('.tk__sign')
    const slot = root.querySelector('.tk__slot')
    const groups = [...root.querySelectorAll('.tk__group')]
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ratchet = reduced ? null : createRatchet()
    const html = document.documentElement

    // The flip: the sheet and the nav go light at the turn's edge-on (and back, going back).
    let light = false
    let surfaceBefore
    const setLight = (on) => {
      if (on === light) return
      light = on
      root.classList.toggle('is-light', on)
      if (on) {
        surfaceBefore = html.dataset.surface
        html.dataset.surface = 'light'
      } else if (surfaceBefore) html.dataset.surface = surfaceBefore
      else delete html.dataset.surface
    }

    // The heading's place: from the middle of the view to the slot at the top (measured).
    const toSlot = () => {
      const p = pin.getBoundingClientRect()
      const s = slot.getBoundingClientRect()
      const k = parseFloat(getComputedStyle(slot).fontSize) / parseFloat(getComputedStyle(title).fontSize)
      return { x: s.left + s.width / 2 - (p.left + p.width / 2), y: s.top + s.height / 2 - (p.top + p.height / 2), k }
    }
    let geo = toSlot()

    // On a short screen (a phone on its side) the sheet is shrunk just enough to fit under the
    // heading; never enlarged.
    const sheet = root.querySelector('.tk__sheet')
    const fit = () => {
      sheet.style.setProperty('--fit', '1')
      const room = pin.clientHeight - sheet.offsetTop - parseFloat(getComputedStyle(pin).paddingBottom)
      const k = Math.min(1, room / sheet.offsetHeight)
      sheet.style.setProperty('--fit', String(Math.max(0.2, Math.floor(k * 1000) / 1000)))
    }
    fit()
    document.fonts?.ready.then(fit)

    const turn = { a: 0 }
    let lastA = 0
    const drawTurn = () => {
      const a = turn.a
      sign.style.transform = `rotateY(${a.toFixed(2)}deg)`
      setLight(a >= 90)
      if (lastA < 180 && a >= 180) ratchet?.click(CLICK) // the click: as it swings home
      lastA = a
    }

    // The front face, drawn like a plotter would: the word's outline left to right, the dimension
    // line ruled out from its middle as its width (the word's real width, px) counts up, the tags
    // typed in.
    const outline = root.querySelector('.tk__outline')
    const rule = root.querySelector('.tk__dim-rule')
    const width = root.querySelector('.tk__dim-n')
    const tags = root.querySelectorAll('.tk__tag')
    const w = { v: 0 }
    const wordW = () => Math.round(outline.getBoundingClientRect().width)
    // (with room either side: the tight tracking lets the last letter overhang the box)
    const hidden = 'inset(-20% 100% -20% -8%)'
    const shown = 'inset(-20% -8% -20% -8%)'

    gsap.set(title, { xPercent: -50, yPercent: -50 })
    // The sign's angle is drawn on every render of the play (not only while the turn's own tweens
    // run), so however far one frame (or a seek) jumps, the sign and the sheet's colour agree.
    const tl = gsap.timeline({ paused: true, onUpdate: () => drawTurn() })
    tl.set(rise, { autoAlpha: 1 }, 0)
      .fromTo(outline, { clipPath: hidden }, { clipPath: shown, duration: 0.9, ease: 'power3.inOut' }, 0)
      .fromTo(rule, { scaleX: 0 }, { scaleX: 1, duration: 0.75, ease: 'expo.out' }, 0.35)
      .fromTo(
        w,
        { v: 0 },
        {
          v: () => wordW(),
          duration: 0.75,
          ease: 'power2.out',
          onUpdate: () => {
            width.textContent = String(Math.round(w.v))
          },
        },
        0.35,
      )
      .fromTo(tags, { clipPath: hidden }, { clipPath: shown, duration: 0.45, ease: 'steps(8)', stagger: 0.12 }, 0.6)
      // a beat to read it, a short wind back, then the half turn: past, and back to rest
      .to(turn, { a: -12, duration: 0.18, ease: 'sine.inOut' }, 1.75)
      .to(turn, { a: 180, duration: 0.7, ease: 'back.out(1.2)' }, '>')
      // up to be the heading
      .to(
        title,
        { x: () => geo.x, y: () => geo.y, scale: () => geo.k, duration: 0.85, ease: 'expo.inOut' },
        '>-0.05',
      )
      .addLabel('sheet', '<0.4')
    groups.forEach((g, i) => {
      const at = `sheet+=${i * 0.12}`
      tl.fromTo(g.querySelector('.tk__line'), { scaleX: 0 }, { scaleX: 1, duration: 0.7, ease: 'expo.out' }, at)
        .fromTo(g.querySelectorAll('.tk__tick'), { scaleY: 0 }, { scaleY: 1, duration: 0.3, ease: 'power2.out', stagger: 0.25 }, at)
        .fromTo(g.querySelector('.tk__label'), { autoAlpha: 0, x: -6 }, { autoAlpha: 1, x: 0, duration: 0.45, ease: 'power3.out' }, `${at}+0.1`)
        .fromTo(
          g.querySelectorAll('.tk__tile'),
          { autoAlpha: 0, y: -14 },
          { autoAlpha: 1, y: 0, duration: 0.55, ease: 'back.out(1.6)', stagger: 0.045 },
          `${at}+0.22`,
        )
    })

    if (import.meta.env.DEV) window.__toolkitTimeline = tl

    const trigger = ScrollTrigger.create({
      trigger: root,
      start: () => `top+=${window.innerHeight * PLAY_AT} top`,
      onEnter: () => (reduced ? tl.progress(1) : tl.timeScale(1).play()),
      onLeaveBack: () => (reduced ? tl.progress(0) : tl.timeScale(REVERSE_SPEED).reverse()),
      onRefresh: () => {
        // A new size: the heading's place again (kept where the play has got to).
        const p = tl.progress()
        fit()
        geo = toSlot()
        tl.invalidate().progress(p)
        if (light) html.dataset.surface = 'light'
      },
    })
    // Not drawn until it's the view: from the moment Work's view lets go (the two are one picture).
    // Going back up, it stays until its play has run back to the start (navy again, nothing on it:
    // Work's picture), so a quick scroll up never cuts the sheet away mid-turn.
    let above = true
    const hideIfDone = () => {
      if (above && tl.progress() === 0) root.classList.remove('is-here')
    }
    tl.eventCallback('onReverseComplete', hideIfDone)
    const here = ScrollTrigger.create({
      trigger: root,
      start: 'top top',
      onEnter: () => {
        above = false
        root.classList.add('is-here')
      },
      onLeaveBack: () => {
        above = true
        hideIfDone()
      },
    })

    return () => {
      trigger.kill()
      here.kill()
      tl.kill()
      ratchet?.close()
      setLight(false)
    }
  }, [])

  // The grid glows round the pointer (not on touch), as Work's, in the sheet's colour.
  const onPinMove = (e) => {
    if (e.pointerType === 'touch') return
    const pin = e.currentTarget
    const box = pin.getBoundingClientRect()
    pin.style.setProperty('--gx', `${e.clientX - box.left}px`)
    pin.style.setProperty('--gy', `${e.clientY - box.top}px`)
    pin.classList.add('is-lit')
  }
  const onPinLeave = (e) => e.currentTarget.classList.remove('is-lit')

  return (
    <section ref={rootRef} className="tk" aria-label="Toolkit" style={{ height: `${(1 + RUN) * 100}svh` }}>
      <div className="tk__pin" onPointerMove={onPinMove} onPointerLeave={onPinLeave}>
        <div className="tk__glow" aria-hidden="true" />
        {/* The front's outline: the word's edge grown by a hairline, less the word itself. */}
        <svg className="tk__defs" width="0" height="0" aria-hidden="true" focusable="false">
          <filter id="tk-outline" x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
            <feMorphology in="SourceAlpha" operator="dilate" radius="1.2" result="grown" />
            <feComposite in="grown" in2="SourceAlpha" operator="out" result="ring" />
            <feFlood floodColor="#f3f1ec" floodOpacity="0.88" />
            <feComposite in2="ring" operator="in" />
          </filter>
        </svg>
        {/* The heading's place once the sheet is drawn (measured; never seen). */}
        <p className="tk__slot tk__face" aria-hidden="true">
          Tool<span className="tk__kit">kit</span>
        </p>
        <h2 className="tk__title">
          <span className="tk__rise">
            <span className="tk__sign">
              {/* The front: the word as a drawing, outlined, with its dimension and its tags. */}
              <span className="tk__face tk__face--front">
                <span className="tk__dim-top" aria-hidden="true">
                  <i className="tk__dim-rule" />
                  <b className="tk__dim-w">
                    W <span className="tk__dim-n">0</span>
                  </b>
                </span>
                <span className="tk__outline">Toolkit</span>
                <span className="tk__tag tk__tag--l" aria-hidden="true">
                  Fig. toolkit_final_2
                </span>
                <span className="tk__tag tk__tag--r" aria-hidden="true">
                  Cabinet Grotesk / Bold
                </span>
              </span>
              <span className="tk__face tk__face--back" aria-hidden="true">
                Tool<span className="tk__kit">kit</span>
              </span>
            </span>
          </span>
        </h2>
        <div className="tk__sheet" onPointerLeave={() => setActive(null)}>
          {TOOL_GROUPS.map((group, gi) => {
            const on = group.tools.find((t) => t.key === active)
            return (
              <div key={group.name} className="tk__group">
                <div className="tk__dim">
                  <i className="tk__tick" />
                  <span className="tk__label">{group.name}</span>
                  <i className="tk__line" />
                  <i className="tk__tick" />
                </div>
                <ul className="tk__tiles">
                  {group.tools.map((t) => (
                    <li key={t.key}>
                      <button
                        type="button"
                        className={`tk__tile${active === t.key ? ' is-on' : ''}`}
                        onPointerEnter={(e) => e.pointerType !== 'touch' && setActive(t.key)}
                        onClick={() => setActive((a) => (a === t.key ? null : t.key))}
                        onFocus={() => setActive(t.key)}
                        aria-describedby={active === t.key ? `tk-note-${gi}` : undefined}
                      >
                        <img src={t.src} alt="" draggable={false} />
                        <span>{t.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p id={`tk-note-${gi}`} className="tk__note" aria-live="polite">
                  {on && (
                    <span key={on.key} className="tk__note-text">
                      {on.name} — {on.use}
                      {on.in.length > 0 && <em> · used in {on.in.join(', ')}</em>}
                    </span>
                  )}
                </p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
