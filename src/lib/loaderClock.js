/*
 * The loader's master clock. Everything in the loader — counter, ring, swell, collapse, droplet and
 * every sound — reads its time from here, so picture and sound can't drift apart.
 *
 * It advances with real time while frames arrive on schedule. When a frame is late (main thread
 * busy, slow device, background tab), it does NOT jump ahead by the gap: it advances by one normal
 * frame and carries on from there. The animation resumes exactly where it was instead of skipping,
 * and sounds that hadn't started yet are rescheduled against the new timing (see loaderSound.js).
 */

const STALL_MS = 50 // a frame gap longer than this is a stall (60fps = 16.7ms, 30fps = 33ms)
const DEFAULT_FRAME_MS = 1000 / 60

export function createLoaderClock() {
  let last = null // rAF timestamp of the previous frame
  let time = 0 // loader time, ms
  let frameMs = DEFAULT_FRAME_MS // running average of a normal frame (also ≈ display latency)

  return {
    /** Call once per animation frame with the rAF timestamp. */
    frame(now) {
      if (last === null) {
        last = now
        return { time, stalled: false, frameMs }
      }
      const gap = now - last
      last = now
      const stalled = gap > STALL_MS
      if (stalled) {
        time += frameMs
      } else {
        time += gap
        frameMs += (gap - frameMs) * 0.1
      }
      return { time, stalled, frameMs }
    },
    /** Move forward to a moment that has already been heard (never backward). */
    catchUp(to) {
      if (to > time) time = to
      return time
    },
    get time() {
      return time
    },
  }
}
