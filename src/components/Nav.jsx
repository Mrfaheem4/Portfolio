import { useCallback, useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import './Nav.css'

/*
 * The site's navigation: one Menu button, top right, that opens the whole page's map.
 *
 * It isn't drawn at all until the landing's introduction has finished (`show`). The button carries
 * the Workflow's ball: opening, that ball grows into an ink circle that covers the screen (the same
 * ink the page ends on), and the sections come up letter by letter, in the order they come down the
 * page. A small ball rides a faint line beside them (the Workflow's line and ball, small), resting
 * on the section you're in and following the pointer. Picking one: the words go, the page behind
 * dims right down and jumps there, and the menu shrinks back into the button. Escape, the button or
 * a click outside closes it; closing is the same play backwards, so it can be caught halfway.
 *
 * It's a panel, not the whole screen: off-white (the Toolkit's paper), standing out from the page
 * under it, which dims.
 */

const SECTIONS = [
  { key: 'home', label: 'Home', tag: 'HELLO_WORLD' },
  { key: 'about', label: 'About', tag: 'WHO_I_AM' },
  { key: 'work', label: 'Work', tag: 'SELECTED_PROJECTS' },
  { key: 'toolkit', label: 'Toolkit', tag: 'WHAT_I_USE' },
  { key: 'workflow', label: 'Workflow', tag: 'HOW_I_WORK' },
  { key: 'contact', label: 'Contact', tag: 'SAY_HELLO' },
]
const EMAIL = 'mrfaheem010@gmail.com'
const GITHUB = 'Mrfaheem4'

const COVER = 0.62 // s: the circle growing over the screen
const DOT = 10 // px: the button's ball
const SETTLE = 320 // ms under the dimmed page after a jump, before it comes back
const DIM = 0.55 // the page behind, while the menu is open (and 1 while it jumps)

export default function Nav({ show, onGo, onOpen, locate }) {
  const rootRef = useRef(null)
  const btnRef = useRef(null)
  const tlRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0) // the item the little ball rests on
  const openRef = useRef(false)

  // The play: built once; opened forwards, closed backwards.
  useEffect(() => {
    const root = rootRef.current
    const cover = root.querySelector('.mn__cover')
    const menu = root.querySelector('.mn')
    const panel = root.querySelector('.mn__panel')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const tl = gsap.timeline({
      paused: true,
      onReverseComplete: () => {
        panel.style.visibility = 'hidden'
        root.classList.remove('is-open')
      },
    })
    // from the button's ball, out past the panel's farthest corner (in the panel's own px)
    const from = () => {
      const r = root.querySelector('.nav__dot').getBoundingClientRect()
      const p = panel.getBoundingClientRect()
      const x = r.left + r.width / 2 - p.left
      const y = r.top + r.height / 2 - p.top
      const far = Math.hypot(Math.max(x, p.width - x), Math.max(y, p.height - y))
      return { x, y, far }
    }
    if (reduced) {
      tl.fromTo(panel, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2, ease: 'none' })
      tl.addLabel('covered')
    } else {
      tl.set(panel, { visibility: 'visible' })
        .fromTo(
          cover,
          { clipPath: () => `circle(${DOT / 2}px at ${from().x}px ${from().y}px)` },
          {
            clipPath: () => `circle(${from().far + 2}px at ${from().x}px ${from().y}px)`,
            duration: COVER,
            ease: 'power4.inOut',
          },
        )
        .addLabel('covered', COVER * 0.62)
        .fromTo(
          menu.querySelectorAll('.mn__ch'),
          { yPercent: 70, scale: 0.4, rotation: -12, autoAlpha: 0 },
          { yPercent: 0, scale: 1, rotation: 0, autoAlpha: 1, duration: 0.5, ease: 'back.out(2)', stagger: 0.012 },
          'covered',
        )
        .fromTo(
          menu.querySelectorAll('.mn__tag, .mn__foot > *'),
          { clipPath: 'inset(0 100% 0 0)', autoAlpha: 0 },
          { clipPath: 'inset(0 0% 0 0)', autoAlpha: 1, duration: 0.45, ease: 'power2.inOut', stagger: 0.03 },
          'covered+=0.2',
        )
        .fromTo(
          menu.querySelectorAll('.mn__rail, .mn__ball'),
          { autoAlpha: 0 },
          { autoAlpha: 1, duration: 0.4, ease: 'power2.out' },
          'covered+=0.15',
        )
    }
    tlRef.current = tl
    return () => {
      tl.kill()
      tlRef.current = null
    }
  }, [])

  const setOpenTo = useCallback(
    (v) => {
      const tl = tlRef.current
      if (!tl || v === openRef.current) return
      openRef.current = v
      setOpen(v)
      onOpen?.(v)
      const scrim = rootRef.current.querySelector('.mn__scrim')
      gsap.to(scrim, {
        autoAlpha: v ? DIM : 0,
        duration: v ? 0.45 : 0.35,
        ease: v ? 'power2.out' : 'power2.inOut',
        overwrite: true,
      })
      if (v) {
        const k = Math.max(
          0,
          SECTIONS.findIndex((s) => s.key === locate?.()),
        )
        setAt(k)
        rootRef.current.classList.add('is-open')
        // (opening from shut: measured afresh, the button and the screen may have moved since)
        if (tl.time() === 0) tl.invalidate()
        tl.timeScale(1).play()
      } else tl.timeScale(1.5).reverse()
    },
    [onOpen, locate],
  )

  // a section picked: the words go, the page jumps there under the cover, the cover goes back
  const go = (key) => (e) => {
    e.preventDefault()
    const tl = tlRef.current
    if (!tl || !openRef.current) return
    openRef.current = false
    setOpen(false)
    const scrim = rootRef.current.querySelector('.mn__scrim')
    const finish = () => {
      onGo?.(key)
      // a moment for the page to draw itself at its new place (and its own short plays there to
      // settle), then bring it back and put the menu away
      setTimeout(() => {
        onOpen?.(false)
        tl.timeScale(1.4).reverse()
        gsap.to(scrim, { autoAlpha: 0, duration: 0.45, ease: 'power2.inOut', overwrite: true })
      }, SETTLE)
    }
    // the words go as the page behind dims right down; then it jumps
    let left = 2
    const both = () => --left === 0 && finish()
    gsap.to(scrim, { autoAlpha: 1, duration: 0.3, ease: 'power2.in', overwrite: true, onComplete: both })
    if (tl.time() > tl.labels.covered) tl.tweenTo('covered', { duration: 0.3, ease: 'power2.in', onComplete: both })
    else both()
  }

  // Escape closes; focus to the first section on open, back to the button on close
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') setOpenTo(false)
    }
    window.addEventListener('keydown', onKey)
    rootRef.current.querySelector('.mn__link')?.focus({ preventScroll: true })
    const btn = btnRef.current
    return () => {
      window.removeEventListener('keydown', onKey)
      btn?.focus({ preventScroll: true })
    }
  }, [open, setOpenTo])

  return (
    <header ref={rootRef} className={`nav${show ? ' is-on' : ''}`} inert={!show}>
      {/* The home link (the character logo) goes here. */}
      <span className="nav__logo" />
      <button
        ref={btnRef}
        type="button"
        className="nav__menu"
        aria-expanded={open}
        aria-controls="menu"
        onClick={() => setOpenTo(!openRef.current)}
      >
        <span className="nav__dot" aria-hidden="true" />
        <span className="nav__words" aria-hidden="true">
          <span>Menu</span>
          <span>Close</span>
        </span>
        <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
      </button>

      <div className="mn" id="menu" inert={!open}>
        <div className="mn__scrim" onClick={() => setOpenTo(false)} />
        <div className="mn__panel">
          <div className="mn__cover" />
          <nav className="mn__body" aria-label="Main">
            <div className="mn__list" style={{ '--at': at }}>
              <span className="mn__rail" aria-hidden="true" />
              <span className="mn__ball" aria-hidden="true" />
              <ul>
                {SECTIONS.map((s, i) => (
                  <li key={s.key} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)}>
                    <a
                      className={`mn__link${i === at ? ' is-at' : ''}`}
                      href={`#${s.key}`}
                      onClick={go(s.key)}
                      aria-label={s.label}
                    >
                      <span className="mn__word" aria-hidden="true">
                        {[...s.label].map((ch, j) => (
                          <span key={j} className="mn__ch">
                            {ch}
                          </span>
                        ))}
                      </span>
                      <span className="mn__tag" aria-hidden="true">
                        {s.tag}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mn__foot">
              <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
              <a href={`https://github.com/${GITHUB}`} target="_blank" rel="noreferrer">
                github.com/{GITHUB}
              </a>
            </div>
          </nav>
        </div>
      </div>
    </header>
  )
}
