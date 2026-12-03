/*
 * The rig's ratchet: one recorded click, played every time the "Hello" box opens by another notch.
 *
 * The caller hands over the moments (in hero-timeline seconds) where the box crosses each notch,
 * and every frame reports where the timeline is. A click is handed to the audio hardware only when
 * its moment is about a frame and a half away, timed to when that frame reaches the screen, so the
 * sound follows the picture: if the page lags, the timeline lags and the clicks wait with it; a
 * click that can no longer land on its moment is dropped rather than played late.
 *
 * It also plays the thud as "I’m" and "Faheem" land on the rig: the loader's second click (the
 * droplet landing), pitched down so it reads as weight; and single clicks on demand (About's frame
 * as it resizes).
 *
 * rachet.mp3 (1.10s): 0–24ms silence · 28ms the click · down to −50dB by ~60ms, silent from ~110ms.
 * load_sfx.mp3 (2.04s): 90ms click 2 with a resonant tail, ~700ms on (as cut in loaderSound.js).
 * Clips are cut at playback (offset + duration + fade), no re-encode. All on the shared context
 * (audio.js).
 */
import { audio, running, startFor, sound } from './audio.js'

const URL = '/sound/rachet.mp3'
const THUD_URL = '/sound/load_sfx.mp3'
const CLIP = { from: 0.022, to: 0.095, hit: 0.0278, fade: 0.03 } // seconds in the file
const THUD_CLIP = { from: 0.088, to: 0.76, hit: 0.09, fade: 0.18 }
const THUD = {
  im: { rate: 0.72, volume: 0.3 },
  fa: { rate: 0.64, volume: 0.38 }, // Faheem lands heavier
  fig: { rate: 0.68, volume: 0.34 }, // the figure beside the name
}

const VOLUME = 0.28
const LOOKAHEAD_S = 0.028 // hand a click to the hardware when it's this close (≈1.5 frames)
const TOO_LATE_S = 0.03 // a click that would land later than this past its moment is dropped

// Fetched and decoded with the app bundle, so they're here long before the hero needs them.
sound(URL)
sound(THUD_URL)

const silent = { setCues() {}, update() {}, thud() {}, click() {}, close() {} }

export function createRatchet() {
  const ctx = audio()
  if (!ctx) return silent
  let buffer = null
  let thudBuffer = null
  sound(URL).then((b) => (buffer = b))
  sound(THUD_URL).then((b) => (thudBuffer = b))
  let closed = false

  let cues = [] // [{ t, rate, volume }], sorted by t (timeline seconds)
  let next = 0
  let lastT = -Infinity

  const play = (when, { rate, volume }, buf = buffer, clip = CLIP) => {
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.playbackRate.value = rate
    const gain = ctx.createGain()
    const length = (clip.to - clip.from) / rate
    gain.gain.setValueAtTime(volume, when)
    gain.gain.setValueAtTime(volume, when + length - clip.fade / rate)
    gain.gain.linearRampToValueAtTime(0, when + length)
    src.connect(gain).connect(ctx.destination)
    src.start(when, clip.from, clip.to - clip.from)
  }
  const ready = (buf) => !closed && buf && running()

  return {
    setCues(list) {
      cues = list
      next = 0
      lastT = -Infinity
    },

    // Called every frame with the timeline's time.
    update(t) {
      if (t < lastT) {
        // Scrubbed back: carry on from the first click ahead of here.
        next = cues.findIndex((c) => c.t >= t)
        if (next < 0) next = cues.length
      }
      lastT = t
      const ok = ready(buffer)
      while (next < cues.length && cues[next].t <= t + LOOKAHEAD_S) {
        const cue = cues[next++]
        const delay = cue.t - t
        if (!ok || delay < -TOO_LATE_S) continue
        // Land the click's transient on the moment its frame is seen.
        play(startFor((CLIP.hit - CLIP.from) / cue.rate - Math.max(0, delay)), cue)
      }
    },

    // A word lands ('im' | 'fa' | 'fig'): called on the frame it lands, timed to when it's seen.
    thud(word) {
      if (!ready(thudBuffer)) return
      const voice = THUD[word]
      play(startFor((THUD_CLIP.hit - THUD_CLIP.from) / voice.rate), voice, thudBuffer, THUD_CLIP)
    },

    // One click, now ({ rate, volume }): for things that move with the scroll rather than a
    // timeline (About's frame as it resizes), timed to when the current frame is seen.
    click(voice) {
      if (!ready(buffer)) return
      play(startFor((CLIP.hit - CLIP.from) / voice.rate), voice)
    },

    // The context is shared: closing just stops this ratchet from playing.
    close() {
      closed = true
    },
  }
}

// Ratchet settings shared with the hero: notch count, the fastest it can click, and the voices.
export const RATCHET_NOTCHES = 30 // clicks across the whole opening (H growing + "ello" widening)
export const RATCHET_MIN_GAP = 0.03 // s: a real ratchet can't click faster than this
const jitter = (amount) => 1 + (Math.random() * 2 - 1) * amount
// Tension builds as it opens (pitch rises a touch); ±3% pitch, ±1.5dB level so it isn't a machine.
export const ratchetVoice = (progress) => ({
  rate: (0.95 + 0.1 * progress) * jitter(0.03),
  volume: VOLUME * jitter(0.16),
})
// The last notch, as "Hello" lands: the pawl locks — a little deeper and fuller.
export const ratchetLock = () => ({ rate: 0.86, volume: VOLUME * 1.35 })
