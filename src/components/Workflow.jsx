import { Fragment, useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { INTRO_META, STEPS } from '../data/workflow.js'
import { createRatchet } from '../lib/ratchetSound.js'
import { BALL, BALL_FILL } from './Toolkit.jsx'
import WorkflowIcon from './WorkflowIcons.jsx'
import './Workflow.css'

/*
 * Workflow: how I work. The Toolkit's last shape has shrunk into a ball (Toolkit.jsx); this section
 * is pulled up over the Toolkit's last view, and its ball sits exactly where that one is, so the
 * moment the Toolkit lets go, this ball takes over (same place, same frame) and rolls on.
 *
 * The ball comes in in the Toolkit's last colour (ink, on its off-white), and the moment it rolls onto
 * this section's ink it (and the line it draws) turns white. From there, ink and off-white only.
 *
 * A thick line winds down the page through each stop's icon; the ball rides it with the scroll
 * (one position per scroll position: nothing to fall behind), drawing the line behind it, a faint
 * stretch of the way ahead in front of it. At a stop it clicks: the ball squashes, a pulse goes out
 * from it, the icon lights up and the second word comes up to full. Each stop's words pop in, letter
 * after letter, as they come into view, and its spec tags (as the hero's) wipe in beside them.
 */

const START = BALL_FILL // the ball as it comes in: the Toolkit's last colour (ink)
const WHITE = '#f3efe7' // and on the ink
const INK = '#0b0b0b'
const LEAD = 220 // px of the way ahead shown in front of the ball
const SNAP = 0.3 // × the view: stopping this near a stop settles onto it
const TILT = [-7, 6] // the icons' lean, alternating
const BLEND = 0.72 // × the view: the off-white turning into the ink (--blend, Workflow.css)
const NAV_MID = 36 // px: about the nav's middle (it goes light once the ink is under it)
// The spec tags' glitch as their stop is hit (as the hero's): a few characters of noise, decoding back.
const NOISE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+=/<>'
const NOISE_STEP = 50 // ms a frame
const NOISE_TICKS = 11

const split = (text, cls) =>
  [...text].map((ch, i) => (
    <span key={i} className={cls}>
      {ch === ' ' ? ' ' : ch}
    </span>
  ))

const words = (text) =>
  text.split(' ').map((w, j) => (
    <Fragment key={j}>
      <span className="wf__w">{w}</span>{' '}
    </Fragment>
  ))

// a sheet of spec tags (as the hero's), in groups
const metaSheet = (groups, cls) => (
  <div className={`wf__meta ${cls}`} aria-hidden="true">
    {groups.map((g, j) => (
      <div key={j} className="wf__meta-group">
        {g.map((t) => (
          <span key={t} className="wf__meta-line" data-text={t}>
            {t}
          </span>
        ))}
      </div>
    ))}
  </div>
)

export default function Workflow({ onSettle, children }) {
  const rootRef = useRef(null)

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger)
    const root = rootRef.current
    const svg = root.querySelector('.wf__lines')
    const lead = root.querySelector('.wf__lead')
    const segs = [...root.querySelectorAll('.wf__seg')]
    const stopsEl = [...root.querySelectorAll('.wf__stop')]
    const tiles = stopsEl.map((el) => el.querySelector('.wf__tile'))
    const ball = root.querySelector('.wf__ball')
    const dot = root.querySelector('.wf__dot')
    const ring = root.querySelector('.wf__ring')
    const pulses = [...root.querySelectorAll('.wf__pulse')]
    const edgeStops = [...root.querySelectorAll('.wf__edge')]
    const grads = [...root.querySelectorAll('.wf__grad')]
    const tk = document.querySelector('.tk')
    const ct = root.querySelector('.ct') // Contact (its children): the line ends in its socket
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ratchet = reduced ? null : createRatchet()

    // ── The way: measured from the page as laid out (again on every refresh) ─────────────────
    let geo = null
    const build = () => {
      const box = root.getBoundingClientRect()
      const W = root.offsetWidth
      const H = root.offsetHeight
      const vh = window.innerHeight
      // From the Toolkit's ball: where it sits in its view, which is this section's top at the
      // hand-over.
      const fig = document.querySelector('.tk__figure')
      const tpin = document.querySelector('.tk__pin')
      let S = { x: W * 0.3, y: vh * 0.55 }
      if (fig && tpin) {
        const f = fig.getBoundingClientRect()
        const p = tpin.getBoundingClientRect()
        S = {
          x: f.left + f.width / 2 - box.left,
          y: f.top + f.height / 2 - p.top,
        }
      }
      const stops = tiles.map((t) => {
        const r = t.getBoundingClientRect()
        return {
          x: r.left + r.width / 2 - box.left,
          y: r.top + r.height / 2 - box.top,
        }
      })
      // Clean cubic curves only, every join smooth: down through each icon upright, out in a gentle
      // swing on the side away from that stop's note, and back in to the next icon from above. Once,
      // on the way back in, a small loop-the-loop.
      const f = (v) => v.toFixed(1)
      const C = (c1, c2, p) => `C${f(c1.x)},${f(c1.y)} ${f(c2.x)},${f(c2.y)} ${f(p.x)},${f(p.y)}`
      const r = Math.min(vh * 0.07, W * 0.05)
      const sweep = (A, B, side, loop) => {
        const dy = B.y - A.y
        // out a little way to the side, never far: the line stays near the words it joins
        const M = { x: Math.min(W * 0.9, Math.max(W * 0.1, A.x + side * W * 0.16)), y: A.y + dy * 0.4 }
        let d = C({ x: A.x, y: A.y + dy * 0.22 }, { x: M.x, y: M.y - dy * 0.2 }, M)
        if (!loop) return d + C({ x: M.x, y: M.y + dy * 0.26 }, { x: B.x, y: B.y - dy * 0.32 }, B)
        // level through Q, halfway back in, round a loop there, and on
        const dir = B.x >= M.x ? 1 : -1
        const Q = { x: (M.x + B.x) / 2, y: A.y + dy * 0.66 }
        const h = Math.abs(B.x - M.x) * 0.28
        d += C({ x: M.x, y: M.y + (Q.y - M.y) * 0.65 }, { x: Q.x - dir * h, y: Q.y }, Q)
        d += C(
          { x: Q.x + dir * r * 1.7, y: Q.y },
          { x: Q.x + dir * r * 1.5, y: Q.y - r * 2.2 },
          { x: Q.x, y: Q.y - r * 2.2 },
        )
        d += C({ x: Q.x - dir * r * 1.5, y: Q.y - r * 2.2 }, { x: Q.x - dir * r * 1.7, y: Q.y }, Q)
        return d + C({ x: Q.x + dir * h, y: Q.y }, { x: B.x, y: B.y - (B.y - Q.y) * 0.6 }, B)
      }
      const groups = []
      let A = S
      stops.forEach((B, k) => {
        // from the start: out to the left first (the title is on the right); then away from the note
        // of the stop it leaves (left stops have theirs on the right of the icon, right stops on the
        // left)
        const side = k === 0 ? -1 : (k - 1) % 2 === 0 ? -1 : 1
        groups.push(`M${f(A.x)},${f(A.y)}${sweep(A, B, side, k === 2)}`)
        A = B
      })
      // the end: Contact's socket (below this section: the line runs on over it)
      let E = { x: W * 0.5, y: H + 60 }
      const end = ct?.querySelector('.ct__end')
      if (end) {
        const e = end.getBoundingClientRect()
        E = { x: e.left + e.width / 2 - box.left, y: e.top + e.height / 2 - box.top }
      }
      // into Contact: clear of its heading (top right) all the way: down out of the last stop, across
      // to the left in the gap between that stop's note and the heading, then straight down the left
      // side into the socket
      const card = stopsEl[stopsEl.length - 1].querySelector('.wf__card')
      const head = ct?.querySelector('.ct__title')
      if (end && card && head) {
        const cb = card.getBoundingClientRect().bottom - box.top
        const ht = head.getBoundingClientRect().top - box.top
        const Y = Math.min((cb + ht) / 2, E.y - 80)
        const Mx = (A.x + E.x) / 2
        const run = A.x - E.x
        const Ly = Math.min(Y + Math.abs(run) * 0.35, Y + (E.y - Y) * 0.5)
        groups.push(
          `M${f(A.x)},${f(A.y)}` +
            C({ x: A.x, y: A.y + (Y - A.y) * 0.75 }, { x: Mx + run * 0.25, y: Y }, { x: Mx, y: Y }) +
            C({ x: Mx - run * 0.3, y: Y }, { x: E.x, y: Y + (Ly - Y) * 0.2 }, { x: E.x, y: Ly }) +
            `L${f(E.x)},${f(E.y)}`,
        )
      } else groups.push(`M${f(A.x)},${f(A.y)}${sweep(A, E, 1, false)}`)

      // drawn in the section's own pixels, never stretched (so the ball, placed in the same pixels,
      // stays on the line)
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
      svg.setAttribute('width', String(W))
      svg.setAttribute('height', String(H))
      // Where the line and the ball turn white: halfway through the off-white's turn into the ink
      // (Workflow.css: from the see-through part's end, over BLEND of the view). Above it they're in
      // the Toolkit's colour (ink), below it white; either reads on the mid grey there.
      const top = parseFloat(getComputedStyle(root).paddingTop) // (100svh)
      const edge = top - 3 + top * BLEND * 0.5
      grads.forEach((g) => g.setAttribute('y2', String(H)))
      // (the line crossfades over a band either side of it, rather than flipping on a hard edge)
      const band = top * BLEND * 0.14
      const at = (y) => String(Math.min(1, Math.max(0, y / H)))
      edgeStops.forEach((el, i) => el.setAttribute('offset', at(i % 2 ? edge + band : edge - band)))
      const lens = []
      const starts = []
      let total = 0
      segs.forEach((path, g) => {
        path.setAttribute('d', groups[g])
        const len = path.getTotalLength()
        path.style.strokeDasharray = `${len} ${len + 2}`
        starts.push(total)
        lens.push(len)
        total += len
      })
      lead.setAttribute('d', groups.map((d, g) => (g ? d.replace(/^M[^C]+/, '') : d)).join(''))
      lead.style.strokeDasharray = `${total} ${total + 2}`

      // Scroll to length: at each stop when its icon is where the ball came in (the view's same
      // height), evenly along the line in between.
      const keys = [{ s: 0, L: 0 }]
      stops.forEach((B, k) => keys.push({ s: B.y - S.y, L: starts[k + 1] }))
      // (landing when the socket is where the ball came in, or at the very bottom of the page if
      // that's sooner)
      // (its scroll is worked out as it's read, in lengthAt: the view's height can change without a
      // refresh, a phone's address bar showing or hiding)
      keys.push({ s: E.y - S.y, L: total })
      geo = { lens, starts, total, keys, hits: starts.slice(1), edge, endAt: E.y - S.y }
    }

    // the scroll (from the section's start) at the very bottom of the page: read live, as the page
    // above can change height without this section changing
    const bottomRel = (rel) => document.documentElement.scrollHeight - window.innerHeight - (window.scrollY - rel)
    const lengthAt = (rel) => {
      const { keys } = geo
      const last = keys[keys.length - 1]
      const maxRel = bottomRel(rel)
      last.s = Math.max(keys[keys.length - 2].s + 1, Math.min(geo.endAt, maxRel))
      if (rel <= 0) return 0
      // at the bottom of the page the ball is home, whatever the way there
      if (rel >= maxRel - 2) return geo.total
      for (let i = 1; i < keys.length; i++) {
        if (rel <= keys[i].s) {
          const a = keys[i - 1]
          const b = keys[i]
          return a.L + ((rel - a.s) / (b.s - a.s)) * (b.L - a.L)
        }
      }
      return geo.total
    }

    // ── Drawing it: all from the scroll, nothing kept but which stops are behind ──────────────
    let reached = 0 // stops behind the ball

    // The nav: light once the ink is under it (its backing kept to the ink).
    const html = document.documentElement
    let deep = false
    const setDeep = (v) => {
      if (v === deep) return
      deep = v
      if (v) {
        html.dataset.deep = ''
        html.style.setProperty('--page-bg', INK)
      } else {
        delete html.dataset.deep
        html.style.removeProperty('--page-bg')
      }
    }
    let on = false
    // the ball's colour: the Toolkit's while it's still over the Toolkit's page, white on the ink
    let tone = START
    gsap.set(dot, { backgroundColor: START })
    gsap.set([ring, ...pulses], { borderColor: WHITE })

    // a spec tag's glitch: noise sweeping through it, decoding back to the tag
    const timers = new Set()
    const glitch = (el) => {
      const text = el.dataset.text
      let tick = 0
      const run = () => {
        tick++
        const solid = Math.floor((tick / NOISE_TICKS) * text.length)
        el.textContent = [...text]
          .map((ch, i) => (i < solid || ch === '_' ? ch : NOISE[(Math.random() * NOISE.length) | 0]))
          .join('')
        if (tick >= NOISE_TICKS) {
          el.textContent = text
          return
        }
        const id = setTimeout(() => {
          timers.delete(id)
          run()
        }, NOISE_STEP)
        timers.add(id)
      }
      run()
    }

    const click = (k) => {
      ratchet?.click({ rate: 0.92 + k * 0.05, volume: 0.08 })
      if (reduced) return
      gsap
        .timeline()
        .to(dot, {
          scaleX: 1.4,
          scaleY: 0.68,
          duration: 0.08,
          ease: 'power2.out',
        })
        .to(dot, { scaleX: 1, scaleY: 1, duration: 0.42, ease: 'power3.out' })
      gsap.fromTo(ring, { scale: 1, autoAlpha: 0.7 }, { scale: 3.2, autoAlpha: 0, duration: 0.7, ease: 'power2.out' })
      // the pulse: two soft rings going out wide from it, one after the other
      pulses.forEach((p, i) =>
        gsap.fromTo(
          p,
          { scale: 1, autoAlpha: 0.32 - i * 0.12 },
          { scale: 9 + i * 4, autoAlpha: 0, duration: 1.3 + i * 0.3, delay: 0.06 + i * 0.16, ease: 'power2.out' },
        ),
      )
      stopsEl[k].querySelectorAll('.wf__meta-line').forEach((el, i) => {
        const id = setTimeout(() => {
          timers.delete(id)
          glitch(el)
        }, i * 70)
        timers.add(id)
      })
      const inner = tiles[k].firstElementChild
      gsap
        .timeline()
        .to(inner, { scale: 1.16, duration: 0.1, ease: 'power2.out' })
        .to(inner, { scale: 1, duration: 0.45, ease: 'power3.out' })
    }

    // landing in Contact's socket: the click, a deeper pulse, and its links light up
    let landed = false
    const land = (v) => {
      if (v === landed) return
      landed = v
      ct?.classList.toggle('is-arrived', v)
      if (!v) return
      ratchet?.click({ rate: 0.78, volume: 0.1 })
      if (reduced) return
      gsap
        .timeline()
        .to(dot, { scaleX: 1.45, scaleY: 0.62, duration: 0.09, ease: 'power2.out' })
        .to(dot, { scaleX: 1, scaleY: 1, duration: 0.5, ease: 'power3.out' })
      gsap.fromTo(ring, { scale: 1, autoAlpha: 0.7 }, { scale: 3.6, autoAlpha: 0, duration: 0.8, ease: 'power2.out' })
      pulses.forEach((p, i) =>
        gsap.fromTo(
          p,
          { scale: 1, autoAlpha: 0.36 - i * 0.12 },
          { scale: 12 + i * 6, autoAlpha: 0, duration: 1.6 + i * 0.4, delay: 0.06 + i * 0.2, ease: 'power2.out' },
        ),
      )
    }

    const draw = (rel) => {
      if (!geo) return
      const now = rel >= 0
      if (now !== on) {
        on = now
        root.classList.toggle('is-on', now)
        tk?.classList.toggle('is-handed', now)
      }
      setDeep(now && geo.edge - rel < NAV_MID)

      const L = lengthAt(rel)
      const { lens, starts, total, hits } = geo
      segs.forEach((path, g) => {
        const drawn = Math.min(lens[g], Math.max(0, L - starts[g]))
        path.style.strokeDashoffset = String(lens[g] - drawn)
      })
      const ahead = Math.min(LEAD, Math.max(0, rel) * 0.6)
      lead.style.strokeDashoffset = String(total - Math.min(total, L + ahead))

      // where on the line: its group's own path (the one the length falls in)
      let g = 0
      while (g < segs.length - 1 && L > starts[g] + lens[g]) g++
      const pt = segs[g].getPointAtLength(Math.min(lens[g], Math.max(0, L - starts[g])))
      ball.style.transform = `translate3d(${(pt.x - BALL / 2).toFixed(2)}px, ${(pt.y - BALL / 2).toFixed(2)}px, 0)`
      const want = pt.y < geo.edge ? START : WHITE
      if (want !== tone) {
        tone = want
        gsap.to(dot, { backgroundColor: want, duration: 0.35, ease: 'power2.out', overwrite: 'auto' })
      }

      // the stops behind it: their icons alive; a new one, forward, clicks
      let n = 0
      while (n < hits.length && L >= hits[n] - 6) n++
      if (n !== reached) {
        const forward = n > reached
        stopsEl.forEach((el, k) => el.classList.toggle('is-hit', k < n))
        if (forward) click(n - 1)
        reached = n
      }
      land(L >= total - 6)
    }

    let settle = 0
    let raf = 0
    const st = ScrollTrigger.create({
      trigger: root,
      start: 'top top',
      // on to the end of Contact, where the ball lands
      endTrigger: ct || root,
      end: 'bottom bottom',
      // measured a frame later: mid-refresh the page can be laid out without its scrollbar, which
      // shifts everything by half its width
      onRefresh: (self) => {
        cancelAnimationFrame(raf)
        raf = requestAnimationFrame(() => {
          build()
          draw(self.scroll() - self.start)
        })
      },
      onUpdate: (self) => {
        const rel = self.scroll() - self.start
        draw(rel)
        // settling onto a stop, when the scroll stops near one (a glide, as the Toolkit's groups)
        clearTimeout(settle)
        if (reduced || !onSettle || !geo) return
        const down = self.direction > 0
        settle = setTimeout(() => {
          const vh = window.innerHeight
          const end = bottomRel(rel)
          // Past the last stop, on the way to Contact: going down, it glides on to the bottom of the
          // page (the ball home in its socket), never back; going up, it settles onto that stop.
          // Already at the bottom, it stays.
          const lastStop = geo.keys[geo.keys.length - 2].s
          if (end - rel < 3) return
          if (rel > lastStop + 2 && down) {
            onSettle(self.start + end)
            return
          }
          const near = geo.keys.slice(1, -1).find((k) => Math.abs(k.s - rel) < vh * SNAP)
          if (near && Math.abs(near.s - rel) > 2) onSettle(self.start + near.s)
        }, 160)
      },
    })
    // before the hand-over too (the ball and the line hidden until then)
    const before = ScrollTrigger.create({
      trigger: root,
      start: 'top bottom',
      end: 'top top',
      onLeaveBack: () => draw(-1),
      onUpdate: () => draw(-1),
    })
    build()
    draw(st.scroll() - st.start)
    document.fonts?.ready.then(() => ScrollTrigger.refresh())
    // and again whenever the section's size changes (its words wrapping, a font arriving)
    let size = ''
    const ro = new ResizeObserver(() => {
      const now = `${root.offsetWidth}x${root.offsetHeight}x${ct?.offsetHeight}`
      if (now === size) return
      size = now
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        build()
        draw(st.scroll() - st.start)
      })
    })
    ro.observe(root)
    if (ct) ro.observe(ct)

    // ── The title, then each stop's words, popping in as they come into view (and out, going
    // back up) ─────────────────────────────────────────────────────────────────────────────────
    const intro = root.querySelector('.wf__intro')
    const introTl = gsap.timeline({ paused: true })
    introTl
      .fromTo(
        intro.querySelectorAll('.wf__title .wf__ch'),
        { yPercent: 70, scale: 0.4, rotation: -12, autoAlpha: 0 },
        { yPercent: 0, scale: 1, rotation: 0, autoAlpha: 1, duration: 0.62, ease: 'back.out(2.2)', stagger: 0.04 },
        0,
      )
      .fromTo(
        intro.querySelectorAll('.wf__w'),
        { yPercent: 90, autoAlpha: 0 },
        { yPercent: 0, autoAlpha: 1, duration: 0.55, ease: 'power3.out', stagger: 0.018 },
        0.3,
      )
      .fromTo(
        intro.querySelectorAll('.wf__meta-line'),
        { clipPath: 'inset(0 100% 0 0)', autoAlpha: 0 },
        { clipPath: 'inset(0 0% 0 0)', autoAlpha: 0.7, duration: 0.52, ease: 'power2.inOut', stagger: 0.06 },
        0.45,
      )
    if (reduced) introTl.progress(1)
    const introT = ScrollTrigger.create({
      trigger: intro,
      start: 'top 85%',
      onEnter: () => introTl.timeScale(1).play(),
      onLeaveBack: () => introTl.timeScale(2.2).reverse(),
    })
    const reveals = stopsEl.map((el, k) => {
      const a = el.querySelectorAll('.wf__word--a .wf__ch')
      const b = el.querySelectorAll('.wf__word--b .wf__ch')
      const words = el.querySelectorAll('.wf__w')
      const meta = el.querySelectorAll('.wf__meta-line')
      const tilt = TILT[k % 2]
      const tl = gsap.timeline({ paused: true })
      tl.fromTo(
        a,
        { yPercent: 70, scale: 0.4, rotation: -14, autoAlpha: 0 },
        {
          yPercent: 0,
          scale: 1,
          rotation: 0,
          autoAlpha: 1,
          duration: 0.62,
          ease: 'back.out(2.2)',
          stagger: 0.035,
        },
        0,
      )
        .fromTo(
          tiles[k],
          { scale: 0, rotation: tilt - 50, autoAlpha: 0 },
          {
            scale: 1,
            rotation: tilt,
            autoAlpha: 1,
            duration: 0.75,
            ease: 'back.out(1.7)',
          },
          0.12,
        )
        .fromTo(
          b,
          { yPercent: 70, scale: 0.4, rotation: 14, autoAlpha: 0 },
          {
            yPercent: 0,
            scale: 1,
            rotation: 0,
            autoAlpha: 1,
            duration: 0.62,
            ease: 'back.out(2.2)',
            stagger: 0.035,
          },
          0.22,
        )
        .fromTo(
          words,
          { yPercent: 90, autoAlpha: 0 },
          {
            yPercent: 0,
            autoAlpha: 1,
            duration: 0.55,
            ease: 'power3.out',
            stagger: 0.025,
          },
          0.42,
        )
        // the tags: wiped in from the side they sit on (the right on left stops)
        .fromTo(
          meta,
          { clipPath: k % 2 ? 'inset(0 100% 0 0)' : 'inset(0 0 0 100%)', autoAlpha: 0 },
          { clipPath: 'inset(0 0% 0 0%)', autoAlpha: 0.7, duration: 0.52, ease: 'power2.inOut', stagger: 0.06 },
          0.55,
        )
      if (reduced) tl.progress(1)
      const t = ScrollTrigger.create({
        trigger: el.querySelector('.wf__head'),
        start: 'top 82%',
        onEnter: () => tl.timeScale(1).play(),
        onLeaveBack: () => tl.timeScale(2.2).reverse(),
      })
      return { tl, t }
    })

    return () => {
      st.kill()
      before.kill()
      ro.disconnect()
      clearTimeout(settle)
      cancelAnimationFrame(raf)
      introT.kill()
      introTl.revert()
      reveals.forEach(({ tl, t }) => {
        t.kill()
        tl.revert()
      })
      gsap.killTweensOf([dot, ring, ...pulses])
      timers.forEach(clearTimeout)
      tk?.classList.remove('is-handed')
      ct?.classList.remove('is-arrived')
      html.style.removeProperty('--page-bg')
      delete html.dataset.deep
      ratchet?.close()
    }
  }, [onSettle])

  return (
    <section ref={rootRef} id="workflow" className="wf" aria-label="Workflow">
      <header className="wf__intro">
        {metaSheet(INTRO_META, 'wf__meta--intro')}
        <h2 className="wf__title" aria-label="How I work">
          <span aria-hidden="true">
            {split('How I', 'wf__ch')}
            <span className="wf__ch">{' '}</span>
            <span className="wf__ch wf__script">work</span>
          </span>
        </h2>
        <p className="wf__lede">
          {words(
            'Every project, big or small, runs through the same six steps. Not a rigid process, more a habit: the order things tend to happen in when they go well.',
          )}
        </p>
      </header>
      <svg className="wf__lines" aria-hidden="true">
        {/* the line's colour, by where it is: the Toolkit's over its page, white on the ink (where the
            ink starts set from Workflow.jsx) */}
        <defs>
          <linearGradient id="wf-line" className="wf__grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={START} />
            <stop className="wf__edge" offset="0" stopColor={START} />
            <stop className="wf__edge" offset="0" stopColor={WHITE} />
          </linearGradient>
          <linearGradient id="wf-lead" className="wf__grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={INK} stopOpacity="0.1" />
            <stop className="wf__edge" offset="0" stopColor={INK} stopOpacity="0.1" />
            <stop className="wf__edge" offset="0" stopColor={WHITE} stopOpacity="0.14" />
          </linearGradient>
        </defs>
        <path className="wf__lead" />
        {[START, ...STEPS].map((_, g) => (
          <path key={g} className="wf__seg" />
        ))}
      </svg>
      <ol className="wf__stops">
        {STEPS.map((s, i) => (
          <li
            key={s.a}
            className={`wf__stop wf__stop--${i % 2 ? 'r' : 'l'}`}
            style={{ '--meta-top': s.meta.top, '--meta-inset': s.meta.inset }}
          >
            {metaSheet(s.meta.lines, `wf__meta--${i % 2 ? 'l' : 'r'}`)}
            <div className="wf__card">
              <h3 className="wf__head" aria-label={`${s.a} ${s.b}`}>
                <span className="wf__word wf__word--a" aria-hidden="true">
                  {split(s.a, 'wf__ch')}
                </span>
                <span className="wf__tile" aria-hidden="true">
                  <span className="wf__tile-in">
                    <WorkflowIcon name={s.icon} />
                  </span>
                </span>
                <span className="wf__word wf__word--b" aria-hidden="true">
                  {split(s.b, 'wf__ch')}
                </span>
              </h3>
              <div className="wf__note">
                <p className="wf__line">{words(`${s.line} ${s.more}`)}</p>
                <p className="wf__tags">
                  {s.notes.map((n) => (
                    <span key={n} className="wf__w wf__tag">
                      {n}
                    </span>
                  ))}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ol>
      {children}
      <div className="wf__ball" aria-hidden="true">
        <i className="wf__pulse" />
        <i className="wf__pulse" />
        <i className="wf__ring" />
        <span className="wf__dot" />
      </div>
    </section>
  )
}
