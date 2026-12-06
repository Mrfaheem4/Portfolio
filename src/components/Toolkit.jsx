import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { MorphSVGPlugin } from 'gsap/MorphSVGPlugin'
import { TOOL_GROUPS } from '../data/tools.js'
import { createRatchet } from '../lib/ratchetSound.js'
import './Toolkit.css'

/*
 * Toolkit: what I use. It takes over from Work on the same grid (pulled up over Work's way out, so
 * the two views are one picture at the swap; it's not drawn until then).
 *
 * Played on its own clock once the scroll is in (and back, the same way, on the way out above):
 *   1. "Toolkit", in white, rises from below to the centre, while two black panels close in from
 *      the sides over Work's grid and meet behind it.
 *   2. It turns, half a turn about its upright, like a sign, snappy, straight home (a click). At
 *      edge-on the panels become the page, warm white from here on, and the sign's back face reads
 *      "Tool" with "kit" in a script.
 *   3. The word rises to be the heading, and the stage comes in: one shape in a fine frame, the
 *      first group's name in it, its tools beside it.
 *
 * Then, with the scroll (and settling on each group, never between): the shape turns and morphs
 * into the next group's, in its colour, two copies of it (in the next groups' colours) following
 * behind, peeking out while it moves; the frame grows or shrinks to fit it; the name and the tools
 * change over.
 */

const PLAY_AT = 0.08 // × the view past the takeover: the turn plays
const SHAPES_AT = 0.7 // × the view past the takeover: the scroll starts turning the shapes
const STEP = 0.9 // × the view of scroll per group
// …the last step: the shape shrinks into the ball the Workflow rolls on with (Workflow.jsx)
const RUN = SHAPES_AT + STEP * TOOL_GROUPS.length + 0.35 // × the view: how long it stays pinned
const LEAVE = 0.35 // s: going back up to Work, the view fades out (the turn is not played backwards)
const CLICK = { rate: 0.86, volume: 0.09 }

// The shapes, one per group (in order), drawn round 0,0 in a 200-wide box; `w`/`h` their size.
const flower = (r, amp, bumps) => {
  const pts = []
  for (let i = 0; i < 144; i++) {
    const t = (i / 144) * Math.PI * 2
    const k = r + amp * Math.cos(bumps * t)
    pts.push(`${(k * Math.sin(t)).toFixed(2)},${(-k * Math.cos(t)).toFixed(2)}`)
  }
  return `M${pts.join('L')}Z`
}
// A soft plus: arms `a` wide either side of the middle, `l` long, round at their ends, the corners
// between them filleted (r).
const plus = (l, a, r) => {
  const e = l - a
  const f = a + r
  return [
    `M${-a},${-e}A${a},${a} 0 0 1 ${a},${-e}L${a},${-f}A${r},${r} 0 0 0 ${f},${-a}`,
    `L${e},${-a}A${a},${a} 0 0 1 ${e},${a}L${f},${a}A${r},${r} 0 0 0 ${a},${f}`,
    `L${a},${e}A${a},${a} 0 0 1 ${-a},${e}L${-a},${f}A${r},${r} 0 0 0 ${-f},${a}`,
    `L${-e},${a}A${a},${a} 0 0 1 ${-e},${-a}L${-f},${-a}A${r},${r} 0 0 0 ${-a},${-f}Z`,
  ].join('')
}
const SHAPES = [
  { name: 'circle', w: 176, h: 176, d: 'M0,-88A88,88 0 1,1 0,88A88,88 0 1,1 0,-88Z' },
  {
    name: 'square',
    w: 150,
    h: 150,
    d: 'M-53,-75H53A22,22 0 0 1 75,-53V53A22,22 0 0 1 53,75H-53A22,22 0 0 1 -75,53V-53A22,22 0 0 1 -53,-75Z',
  },
  { name: 'plus', w: 176, h: 176, d: plus(88, 34, 14) },
  { name: 'flower', w: 180, h: 180, d: flower(82, 8, 10) },
]

// The shapes' colours, one per group: the shape in its group's, its two copies in the next two. The
// page's own palette, nothing brighter: the script's deep red, a warm grey, charcoal, and ink (the
// last group's, so the ball the Workflow takes on is ink: BALL_FILL). `ink`: the group's name,
// written on it.
export const BALL_FILL = '#0b0b0b'
const COLORS = [
  { fill: '#6e0b14', ink: '#f3efe7' }, // the deep red ("kit")
  { fill: '#a39e94', ink: '#0b0b0b' }, // warm grey
  { fill: '#3d3b37', ink: '#f3efe7' }, // charcoal
  { fill: BALL_FILL, ink: '#f3efe7' }, // ink
]
const colorOf = (i) => COLORS[((i % COLORS.length) + COLORS.length) % COLORS.length].fill

// Logos drawn in black: turned white on a tool's black tile (Toolkit.css), or they'd vanish there.
const DARK_LOGOS = new Set(['github', 'nextjs', 'vercel', 'threejs', 'tailwindcss', 'antigravity'])

const LAG = 0.17 // each copy behind the one before it (the shapes' play: seconds, as it were)
const MORPH = 0.6 // one shape's change
const CHANGE = MORPH + 2 * LAG + 0.02 // a group's change, the last copy home included
const SPAN = CHANGE + 0.4 // a group's stretch of the play: its change, then a hold on it
const changeAt = (i) => i * SPAN - CHANGE // when group i's change begins (it rests from i * SPAN)
const clamp01 = (v) => Math.min(1, Math.max(0, v))
// The ball: the shapes, round and small, this wide (px; Workflow.jsx's ball is the same).
export const BALL = 40
const BALL_AT = changeAt(SHAPES.length) // the way into the ball begins
const BALL_D = SHAPES[0].d

export default function Toolkit({ onSettle }) {
  const rootRef = useRef(null)

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger, MorphSVGPlugin)
    const root = rootRef.current
    const pin = root.querySelector('.tk__pin')
    const title = root.querySelector('.tk__title')
    const rise = root.querySelector('.tk__rise')
    const sign = root.querySelector('.tk__sign')
    const slot = root.querySelector('.tk__slot')
    const stage = root.querySelector('.tk__stage')
    const spin = root.querySelector('.tk__spin')
    const namesWrap = root.querySelector('.tk__names')
    const listsWrap = root.querySelector('.tk__lists')
    const html = document.documentElement
    // Each shape in its own drawing: the drawing turns (about its middle), the shape in it morphs.
    // The copies, nearest first: each follows the one before it by a beat.
    const layers = ['front', 'near', 'far'].map((k) => {
      const svg = root.querySelector(`.tk__shapes--${k}`)
      return { svg, path: svg.querySelector('path') }
    })
    const frame = root.querySelector('.tk__frame')
    const frameName = root.querySelector('.tk__frame-name')
    const frameSize = root.querySelector('.tk__frame-size')
    const names = [...root.querySelectorAll('.tk__name')]
    const lists = [...root.querySelectorAll('.tk__list')]
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ratchet = reduced ? null : createRatchet()

    // The flip: at the turn's edge-on the panels become the page, warm white, and the nav goes
    // light with it (and both back, going back).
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

    // The panels: the two halves of the view, closing in from its sides.
    const doors = root.querySelector('.tk__doors')
    const doorA = root.querySelector('.tk__door--a')
    const doorB = root.querySelector('.tk__door--b')

    // The heading's place: from the middle of the view to the slot at the top (measured).
    const toSlot = () => {
      const p = pin.getBoundingClientRect()
      const s = slot.getBoundingClientRect()
      const k = parseFloat(getComputedStyle(slot).fontSize) / parseFloat(getComputedStyle(title).fontSize)
      return { x: s.left + s.width / 2 - (p.left + p.width / 2), y: s.top + s.height / 2 - (p.top + p.height / 2), k }
    }
    let geo = toSlot()

    // The heading's way up: a share of it, so a new size only moves where it's going.
    const move = { p: 0 }
    const placeTitle = () => {
      const p = move.p
      gsap.set(title, { x: geo.x * p, y: geo.y * p, scale: 1 + (geo.k - 1) * p })
    }

    const turn = { a: 0 }
    let lastA = 0
    const drawTurn = () => {
      const a = turn.a
      sign.style.transform = `rotateY(${a.toFixed(2)}deg)`
      setLight(a >= 90)
      if (lastA < 180 && a >= 180) ratchet?.click(CLICK) // the click: as it lands
      lastA = a
      placeTitle()
    }

    // The frame round the shape: its size as a share of the stage (the shapes' box is 200 wide),
    // and the figure in its corner, in the shapes' own units.
    const box = { w: SHAPES[0].w, h: SHAPES[0].h }
    const drawFrame = () => {
      frame.style.setProperty('--fw', String(box.w / 200))
      frame.style.setProperty('--fh', String(box.h / 200))
      frameSize.textContent = `${Math.round(box.w)} × ${Math.round(box.h)}`
    }
    drawFrame()

    // Which group's name and tools show, and how far: worked out from where the shapes' play is,
    // nothing else, so however fast or back and forth the scroll goes, one group shows (or two,
    // crossing over), never a leftover. A group goes out as the next one's change begins, and comes
    // in partway through its own; the tools one after another, all in before it rests.
    const showing = (t, i, lag = 0) => {
      const inn = i === 0 ? 1 : clamp01((t - (changeAt(i) + 0.32) - lag) / 0.3)
      const out = i === SHAPES.length - 1 ? 1 : 1 - clamp01((t - changeAt(i + 1) - lag) / 0.22)
      return { a: Math.min(inn, out), dir: inn < 1 ? 1 : -1 }
    }
    const put = (el, a, dir, axis) => {
      el.style.opacity = a.toFixed(3)
      el.style.visibility = a > 0.001 ? 'visible' : 'hidden'
      el.style.transform = a >= 0.999 ? '' : `translate${axis}(${((1 - a) * 10 * dir).toFixed(2)}px)`
    }
    // The ball: each shape's own share of the way down to it (the copies a beat behind), and the
    // rest (the name, the tools, the frame, the heading) gone by the time it's round.
    let figW = 0
    const drawBall = (t) => {
      if (!figW) figW = root.querySelector('.tk__figure').offsetWidth || 1
      const end = BALL / (figW * 0.88)
      layers.forEach(({ svg }, c) => {
        const k = gsap.parseEase('power3.inOut')(clamp01((t - BALL_AT - c * LAG) / MORPH))
        gsap.set(svg, { scale: 1 + (end - 1) * k })
      })
    }
    const drawCopy = (t) => {
      const out = clamp01((t - BALL_AT) / 0.35)
      names.forEach((el, i) => {
        const { a, dir } = showing(t, i)
        put(el, a * (1 - out), dir, 'Y')
      })
      lists.forEach((ul, i) =>
        [...ul.children].forEach((li, j) => {
          const { a, dir } = showing(t, i, j * 0.03)
          put(li, a * (1 - clamp01((t - BALL_AT - j * 0.03) / 0.3)), dir, 'X')
        }),
      )
      stage.style.setProperty('--out', out.toFixed(3))
      title.style.opacity = out > 0 ? (1 - out).toFixed(3) : ''
      drawBall(t)
      let k = 0 // the frame's name: the group whose change is past its middle
      while (k < SHAPES.length - 1 && t >= changeAt(k + 1) + MORPH / 2) k++
      if (frameName.textContent !== SHAPES[k].name) frameName.textContent = SHAPES[k].name
    }
    drawCopy(0)

    // The shapes' first colours: the shape the first group's, the copies the next two.
    layers.forEach(({ path }, c) => gsap.set(path, { fill: colorOf(c) }))

    gsap.set(title, { xPercent: -50, yPercent: -50 })
    // The sign's angle is drawn on every render of the play (not only while the turn's own tweens
    // run), so however far one frame (or a seek) jumps, the sign and the page's colour agree.
    const tl = gsap.timeline({ paused: true, onUpdate: () => drawTurn() })
    // up from below, as the panels close in behind it
    tl.fromTo(
      rise,
      { autoAlpha: 0, y: () => window.innerHeight * 0.5 },
      { autoAlpha: 1, y: 0, duration: 1.05, ease: 'expo.out' },
      0,
    )
      .set(doors, { autoAlpha: 1 }, 0)
      .fromTo(doorA, { xPercent: -100 }, { xPercent: 0, duration: 1.1, ease: 'power3.inOut' }, 0)
      .fromTo(doorB, { xPercent: 100 }, { xPercent: 0, duration: 1.1, ease: 'power3.inOut' }, 0)
      // a beat, then the turn: half, snappy and straight home (no wind-up, no recoil); at edge-on
      // the panels become the page
      .to(turn, { a: 180, duration: 0.6, ease: 'power3.inOut' }, 1.55)
      .set(doors, { autoAlpha: 0 }, '>')
      // up to be the heading (as a share of the way, placed from the measured slot)
      .to(move, { p: 1, duration: 0.85, ease: 'expo.inOut' }, '>-0.05')
      // the stage: the frame opens out, the shapes turn in, then the names and the tools (each
      // its own wrapper: what's inside is the scroll's alone)
      .addLabel('stage', '<0.35')
      .set(stage, { autoAlpha: 1 }, 'stage')
      .fromTo(frame, { autoAlpha: 0, scale: 0.7 }, { autoAlpha: 1, scale: 1, duration: 0.8, ease: 'expo.out' }, 'stage')
      .fromTo(
        spin,
        { scale: 0, rotation: -120 },
        { scale: 1, rotation: 0, duration: 0.9, ease: 'expo.out' },
        'stage+=0.05',
      )
      .fromTo(
        namesWrap,
        { autoAlpha: 0, y: 10 },
        { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power3.out' },
        'stage+=0.45',
      )
      .fromTo(
        listsWrap,
        { autoAlpha: 0, x: 12 },
        { autoAlpha: 1, x: 0, duration: 0.5, ease: 'power3.out' },
        'stage+=0.5',
      )

    if (import.meta.env.DEV) window.__toolkitTimeline = tl
    const pinEl = root.querySelector('.tk__pin')
    let fading = null

    const trigger = ScrollTrigger.create({
      trigger: root,
      start: () => `top+=${window.innerHeight * PLAY_AT} top`,
      onEnter: () => {
        // (back down while it was fading out: from the start again)
        if (fading) {
          fading.kill()
          fading = null
          gsap.set(pinEl, { clearProps: 'opacity,visibility' })
          tl.progress(0)
        }
        if (reduced) tl.progress(1)
        else tl.timeScale(1).play()
      },
      // Back up to Work: not the turn backwards, just a short fade out of the whole view, then set
      // back to its start out of sight (to play afresh the next time down).
      onLeaveBack: () => {
        if (reduced) return tl.progress(0)
        tl.pause()
        fading?.kill()
        fading = gsap.to(pinEl, {
          autoAlpha: 0,
          duration: LEAVE,
          ease: 'power2.out',
          onComplete: () => {
            fading = null
            tl.progress(0)
            gsap.set(pinEl, { clearProps: 'opacity,visibility' })
            hideIfDone()
          },
        })
      },
      onRefresh: () => {
        // A new size: the heading's place again (the play kept where it is; not re-recorded,
        // which would take its starts from wherever it had got to).
        geo = toSlot()
        placeTitle()
      },
    })

    // The shapes, with the scroll: a step per group, each the shape turning and morphing into the
    // next (a half turn, so each lands upright) and taking its colour, the copies following further
    // behind, the frame refitting. The names and tools follow where it is (drawCopy).
    const morph = gsap.timeline({
      paused: true,
      defaults: { ease: 'power3.inOut' },
      onUpdate: () => drawCopy(morph.time()),
    })
    morph.addLabel('g0', 0)
    for (let i = 1; i < SHAPES.length; i++) {
      const at = changeAt(i)
      const s = SHAPES[i]
      layers.forEach(({ svg, path }, c) =>
        morph
          .to(path, { morphSVG: s.d, fill: colorOf(i + c), duration: MORPH }, at + c * LAG)
          .to(svg, { rotation: i * 180, duration: MORPH }, at + c * LAG),
      )
      morph.to(box, { w: s.w, h: s.h, duration: MORPH, onUpdate: drawFrame }, at).addLabel(`g${i}`, i * SPAN)
    }
    // …and into the ball: round again, a last half turn (the size is drawBall's, from the time)
    layers.forEach(({ svg, path }, c) =>
      morph
        .to(path, { morphSVG: BALL_D, duration: MORPH }, BALL_AT + c * LAG)
        .to(svg, { rotation: SHAPES.length * 180, duration: MORPH }, BALL_AT + c * LAG),
    )
    // (then a beat round, so it's settled before the Workflow takes it on, however the scrub lags)
    morph.addLabel('ball', SHAPES.length * SPAN).set({}, {}, SHAPES.length * SPAN + 0.45)
    if (import.meta.env.DEV) window.__toolkitMorph = morph

    // Settling on a group once the scroll stops between two: a short glide there (Lenis, as About's
    // lines), never a jump that fights the smooth scroll.
    let settle = 0
    const shapes = ScrollTrigger.create({
      trigger: root,
      start: () => `top+=${window.innerHeight * SHAPES_AT} top`,
      end: 'bottom bottom',
      animation: morph,
      scrub: reduced ? true : 0.6,
      onRefresh: () => {
        figW = 0
        drawBall(morph.time())
      },
      onUpdate: (self) => {
        clearTimeout(settle)
        if (reduced || !onSettle) return
        settle = setTimeout(() => {
          const t = self.progress * morph.duration()
          const k = Math.round(t / SPAN)
          if (self.progress <= 0 || k >= SHAPES.length || Math.abs(t - k * SPAN) < 0.02) return
          onSettle(self.start + ((k * SPAN) / morph.duration()) * (self.end - self.start))
        }, 160)
      },
    })

    // Not drawn until it's the view: from the moment Work's view lets go (the two are one picture).
    // Going back up, it stays until its play has run back to the start (black again, nothing on it:
    // Work's picture), so a quick scroll up never cuts it away mid-turn.
    let above = true
    const hideIfDone = () => {
      if (above && tl.progress() === 0 && !fading) root.classList.remove('is-here')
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
      shapes.kill()
      clearTimeout(settle)
      here.kill()
      fading?.kill()
      // undo every style the plays left (so a reload of this code in dev starts from nothing)
      morph.revert()
      tl.revert()
      gsap.set([title, sign], { clearProps: 'transform' })
      root.classList.remove('is-here')
      ratchet?.close()
      setLight(false)
    }
  }, [onSettle])

  return (
    <section ref={rootRef} className="tk" aria-label="Toolkit" style={{ height: `${(1 + RUN) * 100}svh` }}>
      <div className="tk__pin">
        {/* The heading's place once the stage is in (measured; never seen). */}
        <p className="tk__slot tk__face" aria-hidden="true">
          Tool<span className="tk__kit">kit</span>
        </p>
        <h2 className="tk__title">
          <span className="tk__rise">
            <span className="tk__sign">
              <span className="tk__face tk__face--front">Toolkit</span>
              <span className="tk__face tk__face--back" aria-hidden="true">
                Tool<span className="tk__kit">kit</span>
              </span>
            </span>
          </span>
        </h2>
        <div className="tk__stage">
          <div className="tk__figure">
            <div className="tk__frame" aria-hidden="true">
              <i className="tk__corner tk__corner--tl" />
              <i className="tk__corner tk__corner--tr" />
              <i className="tk__corner tk__corner--bl" />
              <i className="tk__corner tk__corner--br" />
              <span className="tk__frame-name">{SHAPES[0].name}</span>
              <span className="tk__frame-size" />
            </div>
            <div className="tk__spin">
              {['far', 'near', 'front'].map((k) => (
                <svg key={k} className={`tk__shapes tk__shapes--${k}`} viewBox="-100 -100 200 200" aria-hidden="true">
                  <path d={SHAPES[0].d} />
                </svg>
              ))}
            </div>
            <div className="tk__names">
              {TOOL_GROUPS.map((g, i) => (
                <p key={g.name} className="tk__name" style={{ color: COLORS[i].ink }}>
                  {g.name}
                </p>
              ))}
            </div>
          </div>
          <div className="tk__lists">
            {TOOL_GROUPS.map((g) => (
              <ul key={g.name} className="tk__list" aria-label={g.name}>
                {g.tools.map((t) => (
                  <li key={t.key} className="tk__tool">
                    <img
                      src={t.src}
                      alt=""
                      draggable={false}
                      className={DARK_LOGOS.has(t.key) ? 'is-dark' : undefined}
                    />
                    <span className="tk__tool-name">{t.name}</span>
                    <span className="tk__tool-use">
                      {t.use}
                      {t.in.length > 0 && <em> · {t.in.join(', ')}</em>}
                    </span>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
        {/* The panels: they close in from the sides and, at the turn, become the page. */}
        <div className="tk__doors" aria-hidden="true">
          <i className="tk__door tk__door--a" />
          <i className="tk__door tk__door--b" />
        </div>
      </div>
    </section>
  )
}
