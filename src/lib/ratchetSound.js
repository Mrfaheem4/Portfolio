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
 * droplet landing), pitched down so it reads as weight.
 *
 * rachet.mp3 (1.10s): 0–24ms silence · 28ms the click · down to −50dB by ~60ms, silent from ~110ms.
 * load_sfx.mp3 (2.04s): 90ms click 2 with a resonant tail, ~700ms on (as cut in loaderSound.js).
 * Clips are cut at playback (offset + duration + fade), no re-encode.
 */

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
const DISPLAY_LAG_S = 0.012 // the frame being drawn reaches the screen about this much later

// Fetched with the app bundle, so it's here long before the hero needs it.
const fetchSound = (url) =>
  fetch(url)
    .then((r) => r.arrayBuffer())
    .catch(() => null)
const download = fetchSound(URL)
const thudDownload = fetchSound(THUD_URL)

const silent = { setCues() {}, update() {}, thud() {}, close() {} }

export function createRatchet() {
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return silent
  let ctx
  try {
    ctx = new Ctx()
  } catch {
    return silent
  }

  let buffer = null
  let thudBuffer = null
  const decode = (dl, done) =>
    dl
      .then((data) => data && ctx.decodeAudioData(data.slice(0)))
      .then((b) => done(b || null))
      .catch(() => {})
  decode(download, (b) => (buffer = b))
  decode(thudDownload, (b) => (thudBuffer = b))

  // Browsers keep audio suspended until the visitor interacts with the page.
  const unlock = () => ctx.resume().catch(() => {})
  const events = ['pointerdown', 'keydown', 'touchstart']
  events.forEach((e) => window.addEventListener(e, unlock, { passive: true }))
  unlock()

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
      const ready = buffer && ctx.state === 'running'
      const now = ctx.currentTime
      const outLag = ctx.outputLatency || ctx.baseLatency || 0
      while (next < cues.length && cues[next].t <= t + LOOKAHEAD_S) {
        const cue = cues[next++]
        const delay = cue.t - t
        if (!ready || delay < -TOO_LATE_S) continue
        // Land the click's transient on the moment its frame is seen.
        const lead = (CLIP.hit - CLIP.from) / cue.rate
        const when = now + Math.max(0, delay) + DISPLAY_LAG_S - outLag - lead
        play(Math.max(now, when), cue)
      }
    },

    // A word lands ('im' | 'fa'): called on the frame it lands, timed to when that frame is seen.
    thud(word) {
      if (!thudBuffer || ctx.state !== 'running') return
      const voice = THUD[word]
      const now = ctx.currentTime
      const outLag = ctx.outputLatency || ctx.baseLatency || 0
      const lead = (THUD_CLIP.hit - THUD_CLIP.from) / voice.rate
      play(Math.max(now, now + DISPLAY_LAG_S - outLag - lead), voice, thudBuffer, THUD_CLIP)
    },

    close() {
      events.forEach((e) => window.removeEventListener(e, unlock))
      ctx.close().catch(() => {})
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
