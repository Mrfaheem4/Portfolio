import { useCallback, useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import Begin from './components/Begin.jsx'
import Loader from './components/Loader.jsx'
import Hero from './components/Hero.jsx'
import Nav from './components/Nav.jsx'
import About from './components/About.jsx'
import Work from './components/Work.jsx'
import Toolkit from './components/Toolkit.jsx'
import Workflow from './components/Workflow.jsx'
import Contact from './components/Contact.jsx'
import { HERO_RUN, ABOUT_RUN, OUTRO_RUN } from './lib/stage.js'
import { createAboutOutro } from './lib/aboutOutro.js'
import { preloadSite } from './lib/preload.js'

export default function App() {
  // The loader on every load: it waits for the page's files (lib/preload.js), never less than its own
  // run (Loader.jsx).
  const [loading, setLoading] = useState(true)
  // Before it, "Begin": the visitor's first click, so the browser lets the page be heard from the start.
  const [begun, setBegun] = useState(false)
  const handleBegin = useCallback(() => setBegun(true), [])
  // the page's files start arriving at once, behind "Begin" (the loader then mostly just counts)
  useEffect(() => {
    preloadSite()
  }, [])
  const [navOn, setNavOn] = useState(false) // the nav comes in once the landing's introduction is done
  const handleIntroDone = useCallback(() => setNavOn(true), [])

  // Smooth scrolling (Lenis), on GSAP's clock so the scroll-driven dive reads the same position.
  const lenisRef = useRef(null)
  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
    window.scrollTo(0, 0)
    gsap.registerPlugin(ScrollTrigger)
    const lenis = new Lenis({ anchors: true })
    lenisRef.current = lenis
    lenis.on('scroll', ScrollTrigger.update)
    const tick = (time) => lenis.raf(time * 1000)
    gsap.ticker.add(tick)
    return () => {
      gsap.ticker.remove(tick)
      lenis.destroy()
      lenisRef.current = null
    }
  }, [])
  // The page holds still until the landing's introduction is done (and goes back up for a replay).
  useEffect(() => {
    const lenis = lenisRef.current
    if (!lenis) return
    if (navOn) {
      lenis.start()
    } else {
      lenis.scrollTo(0, { immediate: true, force: true })
      lenis.stop()
    }
  }, [navOn])

  // Holds on the scroll: the hero's dive into the laptop holds it while it plays, About while its
  // dark switch plays. Each hold is taken and given back (on: true / false); the page scrolls again
  // once none is left. y, if given, moves the scroll there first.
  const navOnRef = useRef(navOn)
  useEffect(() => {
    navOnRef.current = navOn
  }, [navOn])
  const holds = useRef(0)
  const jumping = useRef(false) // a jump from the menu: no hold or settle may pull the page back
  const jumpTimer = useRef(0)
  const holdScroll = useCallback((on, y) => {
    const lenis = lenisRef.current
    if (!lenis) return
    if (jumping.current && on) return
    if (on) {
      holds.current += 1
      lenis.stop()
    }
    if (y != null) lenis.scrollTo(y, { immediate: true, force: true })
    if (!on) {
      holds.current = Math.max(0, holds.current - 1)
      if (!holds.current && navOnRef.current) lenis.start()
    }
  }, [])

  // About settling onto a line: a short glide there, unless a hold has the scroll. Any new scroll
  // input takes over from it.
  const settleScroll = useCallback((y) => {
    const lenis = lenisRef.current
    if (!lenis || holds.current || lenis.isStopped || jumping.current) return
    const far = Math.abs(y - lenis.scroll) / window.innerHeight
    lenis.scrollTo(y, { duration: Math.min(0.9, 0.45 + far * 0.6), easing: (t) => 1 - (1 - t) ** 3 })
  }, [])

  // The menu (Nav.jsx): the page holds still while it's open; picking a section jumps there at once
  // (under the menu's cover, so nothing is seen flying past).
  const where = useCallback((key) => {
    const lenis = lenisRef.current
    const y0 = lenis ? lenis.scroll : window.scrollY
    const top = (sel) => {
      const el = document.querySelector(sel)
      return el ? el.getBoundingClientRect().top + y0 : null
    }
    const vh = window.innerHeight
    const max = document.documentElement.scrollHeight - vh
    const at = {
      home: 0,
      about: top('#about'),
      work: top('#work'),
      toolkit: (top('.tk') ?? 0) + vh * 0.1, // just past where its turn plays (Toolkit's PLAY_AT)
      workflow: (top('.wf') ?? 0) + vh, // where its ink starts: its title, the ink filling the view
      contact: max, // the very end: the ball landed
    }[key]
    return Math.max(0, Math.min(max, at ?? 0))
  }, [])
  const goTo = useCallback(
    (key) => {
      const lenis = lenisRef.current
      if (!lenis) return
      jumping.current = true
      lenis.scrollTo(where(key), { immediate: true, force: true })
      ScrollTrigger.update()
      // (long enough to outlast the sections' settle-onto-a-stop timers, which the jump set off)
      clearTimeout(jumpTimer.current)
      jumpTimer.current = setTimeout(() => {
        jumping.current = false
      }, 900)
    },
    [where],
  )
  // which section the page is at: the last whose place is above the middle of the view
  const locate = useCallback(() => {
    const y = (lenisRef.current?.scroll ?? window.scrollY) + window.innerHeight * 0.5
    const keys = ['home', 'about', 'work', 'toolkit', 'workflow', 'contact']
    let k = 'home'
    keys.forEach((key) => {
      if (where(key) <= y) k = key
    })
    if (lenisRef.current && lenisRef.current.scroll >= where('contact') - 2) k = 'contact'
    return k
  }, [where])
  const menuOpen = useCallback((on) => {
    const lenis = lenisRef.current
    if (!lenis) return
    if (on) lenis.stop()
    else if (!holds.current && navOnRef.current) lenis.start()
  }, [])

  // About → Work: About turns out to be a card, and slips behind Work's (lib/aboutOutro.js).
  const stageRef = useRef(null)
  const stagePinRef = useRef(null)
  const backdropRef = useRef(null)
  const outroCardRef = useRef(null)
  const outroDimRef = useRef(null)
  useEffect(() => {
    const pin = stagePinRef.current
    return createAboutOutro({
      stage: stageRef.current,
      pin,
      about: pin.querySelector('.about'),
      backdrop: backdropRef.current,
      card: outroCardRef.current,
      dim: outroDimRef.current,
      work: document.querySelector('.work'),
      hold: holdScroll,
    })
  }, [holdScroll])

  const handleDone = useCallback(() => {
    setLoading(false)
  }, [])

  return (
    <>
      {!begun && <Begin onBegin={handleBegin} />}
      {begun && loading && <Loader onDone={handleDone} />}

      <Nav show={navOn} onGo={goTo} onOpen={menuOpen} locate={locate} />

      <main>
        {/* Sits underneath the loader from the start (same background as the loader's end), and
            starts its intro the moment the loader has gone. */}
        {/* The stage: pinned while the page scrolls through it. The laptop carries the view into
            its screen, and About takes over there (#about, at its first line). */}
        <div ref={stageRef} className="stage" style={{ height: `${(1 + HERO_RUN + ABOUT_RUN + OUTRO_RUN) * 100}svh` }}>
          <div ref={stagePinRef} className="stage__pin">
            <Hero play={!loading} onIntroDone={handleIntroDone} onHold={holdScroll} />
            {/* For the way out to Work: Work's background, and the card About turns out to be. */}
            <div ref={backdropRef} className="work-backdrop" aria-hidden="true" />
            <div ref={outroCardRef} className="outro-card" aria-hidden="true">
              <span className="outro-card__name">About</span>
            </div>
            <About onHold={holdScroll} onSettle={settleScroll} />
            <div ref={outroDimRef} className="outro-card__dim" aria-hidden="true" />
          </div>
          <span
            id="about"
            className="stage__mark"
            style={{ top: `${(HERO_RUN + ABOUT_RUN * 0.12) * 100}svh` }}
            aria-hidden="true"
          />
        </div>
        <Work />
        <Toolkit onSettle={settleScroll} />
        <Workflow onSettle={settleScroll}>
          <Contact />
        </Workflow>
      </main>
    </>
  )
}
