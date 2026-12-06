import { useEffect, useRef, useState } from 'react'
import { primeLoaderSound } from '../lib/loaderSound.js'
import './Begin.css'

/*
 * Before anything: the loader's ink and one button, "Begin". The click is the visitor's first
 * gesture on the page, which is what the browser waits for before letting it make a sound, so the
 * loader's ticks and everything after are heard from the very start. The button goes (a short fade
 * down), and the loader takes over on the same ink.
 */

const OUT = 260 // ms: the button going, before the loader starts

export default function Begin({ onBegin }) {
  const btnRef = useRef(null)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    btnRef.current?.focus({ preventScroll: true }) // (Enter or Space begins too)
  }, [])

  const begin = () => {
    if (leaving) return
    primeLoaderSound() // (inside the click: the browser lets it play)
    setLeaving(true)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setTimeout(onBegin, reduced ? 0 : OUT)
  }

  return (
    <div className={`begin${leaving ? ' is-leaving' : ''}`}>
      <button ref={btnRef} type="button" className="begin__btn" onClick={begin}>
        <span className="begin__dot" aria-hidden="true" />
        <span className="begin__word">Begin</span>
      </button>
    </div>
  )
}
