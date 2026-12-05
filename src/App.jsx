import { useCallback, useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import Loader from './components/Loader.jsx'
import Hero from './components/Hero.jsx'
import Nav from './components/Nav.jsx'
import About from './components/About.jsx'
import Work from './components/Work.jsx'
import Toolkit from './components/Toolkit.jsx'
import { HERO_RUN, ABOUT_RUN, OUTRO_RUN } from './lib/stage.js'
import { createAboutOutro } from './lib/aboutOutro.js'

const SEEN_KEY = 'loader-seen'

// The loader shows once per session. Add ?loader to the URL to force it while reviewing.
function shouldShowLoader() {
  if (new URLSearchParams(window.location.search).has('loader')) return true
  try {
    return sessionStorage.getItem(SEEN_KEY) !== '1'
  } catch {
    return true
  }
}

function markSeen() {
  try {
    sessionStorage.setItem(SEEN_KEY, '1')
  } catch {
    /* storage blocked — fine, it just shows again */
  }
}

export default function App() {
  const [loading, setLoading] = useState(shouldShowLoader)
  const [run, setRun] = useState(0) // bumps to replay (dev only)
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
  const holdScroll = useCallback((on, y) => {
    const lenis = lenisRef.current
    if (!lenis) return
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
    if (!lenis || holds.current || lenis.isStopped) return
    const far = Math.abs(y - lenis.scroll) / window.innerHeight
    lenis.scrollTo(y, { duration: Math.min(0.9, 0.45 + far * 0.6), easing: (t) => 1 - (1 - t) ** 3 })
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
    })
  }, [])

  const handleDone = useCallback(() => {
    markSeen()
    setLoading(false)
  }, [])

  return (
    <>
      {loading && <Loader key={`loader-${run}`} onDone={handleDone} />}

      <Nav show={navOn} />

      <main>
        {/* Sits underneath the loader from the start (same background as the loader's end), and
            starts its intro the moment the loader has gone. */}
        {/* The stage: pinned while the page scrolls through it. The laptop carries the view into
            its screen, and About takes over there (#about, at its first line). */}
        <div ref={stageRef} className="stage" style={{ height: `${(1 + HERO_RUN + ABOUT_RUN + OUTRO_RUN) * 100}svh` }}>
          <div ref={stagePinRef} className="stage__pin">
            <Hero key={`hero-${run}`} play={!loading} onIntroDone={handleIntroDone} onHold={holdScroll} />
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
      </main>

      {import.meta.env.DEV && !loading && (
        <div className="fixed bottom-4 right-4 z-50 flex gap-2 text-xs">
          <button
            type="button"
            onClick={() => {
              setNavOn(false)
              setRun((r) => r + 1)
            }}
            className="cursor-pointer rounded-full bg-black/80 px-3 py-1.5 text-white/80 hover:text-white"
          >
            Replay hero
          </button>
          <button
            type="button"
            onClick={() => {
              setNavOn(false)
              setRun((r) => r + 1)
              setLoading(true)
            }}
            className="cursor-pointer rounded-full bg-black/80 px-3 py-1.5 text-white/80 hover:text-white"
          >
            Replay loader
          </button>
        </div>
      )}
    </>
  )
}
