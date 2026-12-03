/*
 * One audio context for the page's sounds (the rig's ratchet and thuds, the dive's swoosh, About's
 * resize ticks): browsers cap how many a page may open, and one clock keeps them all in step.
 * (The loader keeps its own.)
 *
 * Timing: a frame being drawn now is seen about DISPLAY_LAG_S from now; a sound started at ctx
 * time t is heard at t + the output latency. startFor() turns "heard with the frame being drawn"
 * into a start time; heardAt() says when a started sound is heard, against the same clock.
 */

export const DISPLAY_LAG_S = 0.012

let ctx = null
export function audio() {
  if (ctx) return ctx
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return null
  try {
    ctx = new Ctx()
  } catch {
    return null
  }
  // Browsers keep audio suspended until the visitor interacts with the page.
  const unlock = () => ctx.resume().catch(() => {})
  for (const e of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(e, unlock, { passive: true })
  unlock()
  return ctx
}

export const running = () => !!ctx && ctx.state === 'running'
const outLag = () => ctx.outputLatency || ctx.baseLatency || 0

// When to start a sound so it's heard as the frame being drawn now is seen (lead: how far into
// the clip its hit is, in real seconds). Never in the past.
export const startFor = (lead = 0) => Math.max(ctx.currentTime, ctx.currentTime + DISPLAY_LAG_S - outLag() - lead)
// How far, in seconds, the sound started at `at` has played by the time the frame being drawn now
// is seen (negative: not heard yet).
export const heardFor = (at) => ctx.currentTime + DISPLAY_LAG_S - (at + outLag())

// Each sound file is fetched once (with the app bundle) and decoded once.
const files = new Map()
export function sound(url) {
  if (!files.has(url)) {
    const c = audio()
    files.set(
      url,
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((data) => (data && c ? c.decodeAudioData(data) : null))
        .catch(() => null),
    )
  }
  return files.get(url)
}
