/*
 * The swoosh as the view goes through the laptop's screen into About (public/sound/swoosh.mp3).
 *
 * swoosh.mp3 (2.11s): builds to its peak at ~0.4s, down 20dB by ~0.55s, near silent from ~1.1s.
 * Played a little slow (varispeed: deeper as well as longer) so it spans the last of the dive.
 *
 * play() starts it so it's heard with the frame being drawn, and returns a clock: seconds of the
 * swoosh heard as of the frame being drawn now. The dive runs on that clock, so the picture can't
 * drift from the sound, whatever the page's frame rate does. With no sound (not yet allowed, not
 * loaded) the clock is the page's own.
 */
import { audio, running, startFor, heardFor, sound } from './audio.js'

const URL = '/sound/swoosh.mp3'
export const SWOOSH_RATE = 0.85
export const SWOOSH_PEAK = 0.4 / SWOOSH_RATE // s after it starts, at that rate
const VOLUME = 0.45

sound(URL) // fetched and decoded with the app bundle

export function createSwoosh() {
  const ctx = audio()
  let buffer = null
  sound(URL).then((b) => (buffer = b))
  let src = null

  const stop = () => {
    try {
      src?.stop()
    } catch {
      /* already stopped */
    }
    src = null
  }

  return {
    play() {
      stop() // never two at once
      if (ctx && buffer && running()) {
        src = ctx.createBufferSource()
        src.buffer = buffer
        src.playbackRate.value = SWOOSH_RATE
        const gain = ctx.createGain()
        gain.gain.value = VOLUME
        src.connect(gain).connect(ctx.destination)
        const at = startFor()
        src.start(at)
        return () => heardFor(at)
      }
      const t0 = performance.now()
      return () => (performance.now() - t0) / 1000
    },
    stop,
    close: stop,
  }
}
