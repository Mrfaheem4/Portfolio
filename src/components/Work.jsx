import { useCallback, useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import CardSwap, { Card } from './CardSwap.jsx'
import ProjectArt from './ProjectArt.jsx'
import { PROJECTS } from '../data/projects.js'
import { createRatchet } from '../lib/ratchetSound.js'
import { OUTRO_RUN } from '../lib/stage.js'
import './Work.css'

/*
 * Work: the projects, one at a time, on the scroll. The section is pinned while the page scrolls
 * through it, each project taking an equal share (PER_PROJECT): scrolling down sends the front card
 * off and brings the next forward, scrolling up brings the last one back. On the right the stack of
 * cards (CardSwap), one each: its screenshot, or a drawing of it where there's none (ProjectArt);
 * on the left the front card's project: its name, what it is in two or three lines, and where it
 * lives. Clicking the front card's picture goes there too (the pointer becomes a "Visit?" box over
 * it). Each change gives the ratchet's faint click (as About's frame gives when it resizes).
 */

const TICK = { rate: 1.04, volume: 0.06 }
const PER_PROJECT = 70 // svh of scroll for each project
const STEP_GAP = 140 // ms: a fast scroll past several projects moves the stack one at a time, this apart
// After the last project: a stretch (× the view) where Work's text and cards fade out and leave the
// grid as it is, for the Toolkit to take over (Toolkit.jsx, pulled up over this).
export const WORK_EXIT = 0.7
const EXIT_DONE = 0.12 // …faded out this far (× the view) before the Toolkit takes over

export default function Work() {
  const [at, setAt] = useState(0)
  const [entries, setEntries] = useState(0) // times the section has come into play; 0: not yet
  const sectionRef = useRef(null)
  const swapRef = useRef(null)
  const cursorRef = useRef(null)
  const pulseRef = useRef(null)
  const ratchetRef = useRef(null)
  const frontRef = useRef(0) // the stack's front card, as the stack last said

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const ratchet = createRatchet()
    ratchetRef.current = ratchet
    return () => {
      ratchet.close()
      ratchetRef.current = null
    }
  }, [])

  // The scroll picks the project; the stack is stepped towards it, one card at a time.
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger)
    const n = PROJECTS.length
    let want = 0
    let timer = 0
    const step = () => {
      timer = 0
      const front = frontRef.current
      if (front === want || !swapRef.current) return
      if (want > front) swapRef.current.next()
      else swapRef.current.prev()
      timer = window.setTimeout(step, STEP_GAP)
    }
    const trigger = ScrollTrigger.create({
      trigger: sectionRef.current,
      // Work waits over the stage while About turns into a card (lib/aboutOutro.js): its own scroll
      // starts once that's done.
      start: () => `top+=${window.innerHeight * OUTRO_RUN} top`,
      end: () => `bottom-=${window.innerHeight * WORK_EXIT} bottom`,
      onToggle: (self) => {
        if (self.isActive) setEntries((e) => e + 1)
      },
      onUpdate: (self) => {
        const next = Math.min(n - 1, Math.floor(self.progress * n))
        if (next === want) return
        want = next
        if (!timer) step()
      },
    })
    // The way out: the text and the cards fade (one value, --exit, as the heading and the project
    // are remounted as they change); the grid stays.
    const pin = sectionRef.current.querySelector('.work__pin')
    const exit = ScrollTrigger.create({
      trigger: sectionRef.current,
      start: () => `bottom-=${window.innerHeight * WORK_EXIT} bottom`,
      end: () => `bottom-=${window.innerHeight * EXIT_DONE} bottom`,
      onUpdate: (self) => {
        const v = 1 - self.progress
        pin.style.setProperty('--exit', String(Math.round(v * 1000) / 1000))
        pin.classList.toggle('is-gone', v < 0.02)
      },
      onLeave: () => {
        pin.style.setProperty('--exit', '0')
        pin.classList.add('is-gone')
      },
      onLeaveBack: () => {
        pin.style.removeProperty('--exit')
        pin.classList.remove('is-gone')
      },
    })
    return () => {
      trigger.kill()
      exit.kill()
      clearTimeout(timer)
    }
  }, [])

  const onChange = useCallback((index) => {
    frontRef.current = index
    setAt(index)
    ratchetRef.current?.click(TICK)
    // The grid pulses: its blue glow washes over the whole view once and fades.
    const pulse = pulseRef.current
    if (pulse && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pulse.animate([{ opacity: 0 }, { opacity: 1, offset: 0.18 }, { opacity: 0 }], {
        duration: 1100,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      })
    }
  }, [])

  // The grid glows round the pointer (not on touch).
  const onPinMove = (e) => {
    if (e.pointerType === 'touch') return
    const pin = e.currentTarget
    const box = pin.getBoundingClientRect()
    pin.style.setProperty('--gx', `${e.clientX - box.left}px`)
    pin.style.setProperty('--gy', `${e.clientY - box.top}px`)
    pin.classList.add('is-lit')
  }
  const onPinLeave = (e) => e.currentTarget.classList.remove('is-lit')

  // The front card's picture goes to the project.
  const onCardClick = useCallback((index) => {
    const { href } = PROJECTS[index].link
    if (index !== frontRef.current || !href) return
    window.open(href, '_blank', 'noopener')
  }, [])

  // The "Visit?" pointer: follows the pointer exactly; shown over the front card's picture.
  const onDeckMove = (e) => {
    const el = cursorRef.current
    if (!el || e.pointerType === 'touch') return
    el.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`
    const card = e.target.closest?.('[data-swap-index]')
    const on = Boolean(
      card?.hasAttribute('data-front') &&
        PROJECTS[Number(card.dataset.swapIndex)]?.link.href &&
        e.target.closest('.work__card-media'),
    )
    el.classList.toggle('is-on', on)
  }
  const onDeckLeave = () => cursorRef.current?.classList.remove('is-on')

  const project = PROJECTS[at]

  return (
    <section
      ref={sectionRef}
      className="work is-outro"
      aria-label="Work"
      style={{
        // Pulled up over the stage's last screen and the way out of About (Work waits there,
        // see-through, while About turns into a card: lib/aboutOutro.js).
        marginTop: `-${(1 + OUTRO_RUN) * 100}svh`,
        height: `calc(${(1 + OUTRO_RUN + WORK_EXIT) * 100}svh + ${(PROJECTS.length - 1) * PER_PROJECT}svh)`,
      }}
    >
      {/* Where the nav's "Work" goes: past the way in, at the first project. */}
      <span id="work" className="work__mark" style={{ top: `${OUTRO_RUN * 100}svh` }} aria-hidden="true" />
      <div className="work__pin" onPointerMove={onPinMove} onPointerLeave={onPinLeave}>
        <div className="work__glow" aria-hidden="true" />
        <div ref={pulseRef} className="work__pulse" aria-hidden="true" />
        {/* The heading plays the front project's effect; remounted to play afresh on each change
            (and on coming back into the section). */}
        <h2 key={`${at}-${entries}`} className={`work__title${entries ? ` is-${project.fx}` : ''}`}>
          <span className="work__head" aria-label="Work">
            <span className="work__word" aria-hidden="true">
              {'Work'.split('').map((ch, i) => (
                <span key={i} className="work__ch" style={{ '--i': i }}>
                  {ch}
                </span>
              ))}
            </span>
            <span className="work__fx" aria-hidden="true">
              <i className="work__fx-line" />
              <i className="work__fx-line" />
              <i className="work__fx-line" />
              <i className="work__fx-pen" />
              <svg className="work__fx-under" viewBox="0 0 100 12" preserveAspectRatio="none">
                <path d="M2 8C18 3 30 10 46 6S78 2 98 7" pathLength="1" />
              </svg>
              <svg className="work__fx-halo" viewBox="0 0 100 24">
                <ellipse cx="50" cy="12" rx="44" ry="8" />
              </svg>
              <svg className="work__fx-corners" viewBox="0 0 100 100" preserveAspectRatio="none">
                <path d="M78 0H100V22M22 100H0V78" />
              </svg>
              <span className="work__fx-urdu" lang="ur" dir="rtl">
                کام
              </span>
            </span>
          </span>
        </h2>
        <div className="work__body">
          {/* Remounted per project, so its parts rise in afresh. */}
          <div key={at} className="work__copy" aria-live="polite">
            <h3 className="work__name" style={{ '--i': 0 }}>
              {project.name}
            </h3>
            <p className="work__tag" style={{ '--i': 1 }}>
              {project.tag}
            </p>
            <div className="work__lines" style={{ '--i': 2 }}>
              {project.lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
            {project.link.href ? (
              <a className="work__link" style={{ '--i': 3 }} href={project.link.href} target="_blank" rel="noreferrer">
                <span className="work__link-text">{project.link.label}</span>
                <span className="work__link-icon" aria-hidden="true">
                  <svg viewBox="0 0 16 16">
                    <path d="M4.5 11.5L11.5 4.5M5.5 4.5H11.5V10.5" />
                  </svg>
                </span>
              </a>
            ) : (
              // Nowhere to go yet (a private repo): the same pill, quiet, with a lock in the disc.
              <p className="work__link is-none" style={{ '--i': 3 }}>
                <span className="work__link-text">{project.link.label}</span>
                <span className="work__link-icon" aria-hidden="true">
                  <svg viewBox="0 0 16 16">
                    <path d="M4.5 7.5H11.5V12.5H4.5ZM6 7.5V5.5A2 2 0 0 1 10 5.5V7.5" />
                  </svg>
                </span>
              </p>
            )}
          </div>
          <div className="work__deck" onPointerMove={onDeckMove} onPointerLeave={onDeckLeave}>
            <CardSwap
              ref={swapRef}
              width={720}
              height={436}
              cardDistance={84}
              verticalDistance={70}
              depth={120}
              skewAmount={4}
              visibleCards={4}
              autoplay={false}
              draggable={false}
              clickToFront={false}
              keyboard={false}
              parallax={0}
              bounce={0.25}
              cardRadius={8}
              theme="site"
              onChange={onChange}
              onCardClick={onCardClick}
            >
              {PROJECTS.map((p) => (
                <Card key={p.name}>
                  <div className="work__card">
                    <p className="work__card-name">{p.name}</p>
                    <div className="work__card-media">
                      {p.image ? (
                        <>
                          {/* the screenshot whole, on a blurred, dimmed copy of itself filling the rest */}
                          <img className="work__card-fill" src={p.image} alt="" aria-hidden="true" draggable={false} />
                          <img className="work__card-shot" src={p.image} alt={`${p.name}, screenshot`} draggable={false} />
                        </>
                      ) : (
                        <ProjectArt name={p.art} />
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </CardSwap>
          </div>
        </div>
      </div>
      <div ref={cursorRef} className="work__cursor" aria-hidden="true">
        <span>Visit?</span>
      </div>
    </section>
  )
}
