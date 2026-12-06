import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { HERO_RUN, ABOUT_RUN, OUTRO_RUN } from './stage.js'

/*
 * About → Work: it was a card all along. Past About's last line it plays on its own (not on the
 * scroll): the scroll is held a moment while it does, then let go at Work. Back up, above that
 * point, it plays backwards (quicker, and without holding anything):
 *
 *   1. About pulls back into a card: the whole view shrinks to where Work's front card sits, and the
 *      card around it shows (its tile, its "About" name bar, as Work's cards have).
 *   2. It slips to the back, smaller and dimmed, while Work's cards come in over it.
 *   3. It fades out at the back; Work's heading and the first project's text rise in.
 *
 * Work sits over the stage the whole time (App.jsx), see-through while this plays (.is-outro), its
 * background drawn instead by the stage's .work-backdrop, under About: so the card is really behind
 * Work's cards. At the end Work's own background takes over (the same picture) and the stage hides.
 *
 * About only ever moves on the GPU (transform, opacity); the card around it is a small element of its
 * own.
 */

const PAD = 6 // px: the card's tile round the picture (as Work.css .work__card)
const BAR = 30 // px: its name bar
// The parts, as parts of the stretch (0 → 1).
const P = {
  shrink: [0, 0.42], // About pulls back into the card, at the front card's place
  back: [0.4, 0.76], // it slips to the back of the stack…
  deck: [0.38, 0.66], // …as Work's cards come in over it
  fade: [0.68, 0.88], // it fades out at the back
  text: [0.72, 0.96], // Work's heading and text rise in
  done: 0.985, // Work takes over
}
const BACK_SCALE = 0.8 // the card at the back, × its size at the front
const BACK_SHIFT = [0.2, -0.24] // …and moved up and right (× its width, height)
const BACK_DIM = 0.55
const DECK_FROM = [0.34, 0.22] // Work's cards come in from this far right and below (× the view)
const DECK_SOLID = 0.1 // …solid this soon into their way in (see-through, they'd show the About card through them)
const RISE = 14 // px: the text rises this far
const PLAY = 1.4 // s: the whole of it, forwards
const PLAY_BACK = 0.75 // s: backwards

const clamp01 = (v) => Math.min(1, Math.max(0, v))
const part = (q, [a, b]) => clamp01((q - a) / (b - a))
const ease = (v) => (v < 0.5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2) // cubic in-out
const out = (v) => 1 - (1 - v) ** 3
const mix = (a, b, t) => a + (b - a) * t
const r2 = (v) => Math.round(v * 100) / 100

export function createAboutOutro({ stage, pin, about, backdrop, card, dim, work, hold }) {
  gsap.registerPlugin(ScrollTrigger)
  let geo = null

  // Where the card goes: Work's front card, as it sits at rest (measured with the stack's entrance
  // taken off), relative to Work's view, which is pinned at the top of the screen through this.
  const measure = () => {
    const view = work.querySelector('.work__pin')
    const deck = work.querySelector('.work__deck')
    const front = work.querySelector('[data-front]') ?? work.querySelector('[data-swap-index]')
    if (!view || !deck || !front) return null
    const vw = pin.clientWidth
    const vh = pin.clientHeight
    const keep = deck.style.transform
    deck.style.transform = 'none'
    const r = front.getBoundingClientRect()
    deck.style.transform = keep
    const v = view.getBoundingClientRect()
    const w = r.width // (the lean leaves the width alone; the box's middle is still the card's)
    // The shape of Work's card pictures (height / width): About's picture goes from the view's
    // shape to this as it shrinks, cropped from its middle, so it ends a card like the others
    // (on a phone, a tall view becomes a wide card).
    const fh = (w * front.offsetHeight) / front.offsetWidth
    const picR = Math.max(0.2, (fh - 2 * PAD - BAR) / (w - 2 * PAD))
    return {
      vw,
      vh,
      viewR: vh / vw,
      picR,
      // The card by its centre and width (its height follows from its picture's shape).
      full: { x: vw / 2, y: vh / 2 - BAR / 2, w: vw + 2 * PAD },
      front: { x: r.left - v.left + w / 2, y: r.top - v.top + r.height / 2, w },
      backAt: (f) => ({
        x: f.x + BACK_SHIFT[0] * f.w,
        y: f.y + BACK_SHIFT[1] * cardH(f.w, picR),
        w: f.w * BACK_SCALE,
      }),
    }
  }
  const cardH = (w, ratio) => (w - 2 * PAD) * ratio + 2 * PAD + BAR

  const workParts = () => ({
    title: work.querySelector('.work__title'),
    copy: work.querySelector('.work__copy'),
    deck: work.querySelector('.work__deck'),
  })
  const clearWork = () => {
    for (const el of Object.values(workParts())) {
      if (!el) continue
      el.style.opacity = ''
      el.style.transform = ''
    }
  }

  let state = '' // 'before' | 'during' | 'after': what was last set up
  const draw = (o) => {
    const phase = o <= 0 ? 'before' : o >= P.done ? 'after' : 'during'
    if (phase !== 'during') {
      if (phase === state) return
      state = phase
      const after = phase === 'after'
      work.classList.toggle('is-outro', !after)
      pin.style.visibility = after ? 'hidden' : ''
      backdrop.style.visibility = 'hidden'
      card.style.visibility = 'hidden'
      dim.style.visibility = 'hidden'
      about.style.transform = ''
      about.style.transformOrigin = ''
      about.style.opacity = ''
      about.style.willChange = ''
      about.style.clipPath = ''
      clearWork() // (before: .is-outro keeps Work's parts hidden)
      return
    }
    if (!geo) geo = measure()
    if (!geo) return
    if (state !== 'during') {
      state = 'during'
      work.classList.add('is-outro')
      pin.style.visibility = ''
      backdrop.style.visibility = 'visible'
      card.style.visibility = 'visible'
      dim.style.visibility = 'visible'
      about.style.transformOrigin = '0 0'
      // Its own layer while it moves (drawn once, at full size, then only scaled), not after: a
      // layer kept on would be drawn at the size it was given and go soft.
      about.style.willChange = 'transform, opacity'
    }
    const { vw, vh, viewR, picR, full, front, backAt } = geo

    // The card: from the whole view, to the front card's place, to the back of the stack.
    const a = ease(part(o, P.shrink))
    const b = ease(part(o, P.back))
    const atFront = { x: mix(full.x, front.x, a), y: mix(full.y, front.y, a), w: mix(full.w, front.w, a) }
    const back = backAt(front)
    const w = mix(atFront.w, back.w, b)
    const cx = mix(atFront.x, back.x, b)
    const cy = mix(atFront.y, back.y, b)
    const ratio = mix(viewR, picR, a)
    const h = cardH(w, ratio)
    const x = cx - w / 2
    const y = cy - h / 2
    // About's view covers the picture, cropped round its middle (in its own px) to the picture's
    // shape, and moved by what's cropped off the top and left.
    const picW = w - 2 * PAD
    const picH = picW * ratio
    const s = Math.max(picW / vw, picH / vh)
    const cropX = Math.max(0, (vw - picW / s) / 2)
    const cropY = Math.max(0, (vh - picH / s) / 2)
    const fade = 1 - part(o, P.fade)

    about.style.transform = `translate(${r2(x + PAD - cropX * s)}px, ${r2(y + PAD + BAR - cropY * s)}px) scale(${s.toFixed(5)})`
    about.style.clipPath = cropX > 0.5 || cropY > 0.5 ? `inset(${r2(cropY)}px ${r2(cropX)}px)` : ''
    about.style.opacity = String(r2(fade))
    for (const el of [card, dim]) {
      el.style.transform = `translate(${r2(x)}px, ${r2(y)}px)`
      el.style.width = `${r2(w)}px`
      el.style.height = `${r2(h)}px`
    }
    card.style.opacity = String(r2(fade))
    dim.style.opacity = String(r2(BACK_DIM * b * fade))

    // Work: its cards come in over the About card; then its heading and text.
    const { title, copy, deck } = workParts()
    const dq = part(o, P.deck)
    const d = out(dq)
    if (deck) {
      deck.style.opacity = String(r2(clamp01(dq / DECK_SOLID)))
      deck.style.transform = `translate(${r2((1 - d) * DECK_FROM[0] * vw)}px, ${r2((1 - d) * DECK_FROM[1] * vh)}px)`
    }
    const t = out(part(o, P.text))
    for (const el of [title, copy]) {
      if (!el) continue
      el.style.opacity = String(r2(t))
      el.style.transform = `translateY(${r2((1 - t) * RISE)}px)`
    }
  }

  const startY = () => stage.offsetTop + window.innerHeight * (HERO_RUN + ABOUT_RUN)
  const endY = () => startY() + window.innerHeight * OUTRO_RUN
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const at = { o: 0 } // how far it has played
  let play = null
  let holding = false
  const letGo = (y) => {
    if (!holding) return
    holding = false
    hold?.(false, y)
  }
  const playTo = (to, secs, done) => {
    play?.kill()
    if (reduced || secs === 0) {
      at.o = to
      draw(to)
      done?.()
      return
    }
    play = gsap.to(at, {
      o: to,
      duration: secs * Math.abs(to - at.o),
      ease: 'none', // (its parts ease themselves)
      onUpdate: () => draw(at.o),
      onComplete: done,
    })
  }
  const trigger = ScrollTrigger.create({
    trigger: stage,
    start: startY,
    end: endY,
    // past About's last line: held there while it plays, let go at Work
    onEnter: (self) => {
      if (self.progress >= 1) return playTo(1, 0) // (jumped clean past it, from the menu)
      holding = true
      hold?.(true)
      playTo(1, PLAY, () => letGo(endY() + 2))
    },
    onLeave: () => {
      if (!play?.isActive()) playTo(1, 0)
    },
    // back above it: backwards, on its own
    onLeaveBack: () => {
      letGo()
      playTo(0, PLAY_BACK)
    },
    onRefresh: () => {
      geo = null
      if (state === 'during') state = ''
      draw(at.o)
    },
  })

  return () => {
    trigger.kill()
    play?.kill()
    letGo()
    work.classList.remove('is-outro')
    pin.style.visibility = ''
    about.style.transform = ''
    about.style.transformOrigin = ''
    about.style.opacity = ''
    about.style.willChange = ''
    about.style.clipPath = ''
    clearWork()
  }
}
