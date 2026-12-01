/*
 * Loader sound. Clips are cut from the source files at playback (start offset + duration + fade)
 * rather than re-encoded, so there's no quality loss. Every clip is scheduled on the audio clock so
 * its transient lands on the frame, with output latency compensated.
 *
 * dial_sfx.mp3 (2.04s), measured with Web Audio:
 *   0–24ms     silence             → cut
 *   24ms       one dial tick       → every 10 on the counter (10, 20 … 100)
 *   ~210ms on  under −50dB, silence → cut
 *
 * load_sfx.mp3 (2.04s):
 *   0–24ms      silence                         → cut
 *   24ms        click 1 (short, sharp)          → collapse impact
 *   90ms        click 2 (louder, resonant tail) → droplet landing
 *   ~700ms on   tail under −40dB, then silence  → cut
 */

const FILES = { dial: '/sound/dial_sfx.mp3', load: '/sound/load_sfx.mp3' }

const TICK_VOLUME = 0.3
const CLICK_VOLUME = 0.35

// from/to: slice of the file (s). hit: where the transient is (s). fade: fade-out at the end (s).
const TICK = { file: 'dial', from: 0.022, to: 0.23, hit: 0.024, fade: 0.06 }
const CLICK_1 = { file: 'load', from: 0.022, to: 0.089, hit: 0.024, fade: 0.004 }
const CLICK_2 = { file: 'load', from: 0.088, to: 0.76, hit: 0.09, fade: 0.18 }

// Ten identical ticks read as a machine. Real mechanisms vary slightly: ±2% pitch, ±1.5dB level.
// The last tick (100) is the final detent: a little deeper and fuller.
const TICK_DETUNE = 0.02
const TICK_LEVEL_JITTER = 0.16
const FINAL_TICK_RATE = 0.88
const FINAL_TICK_GAIN = 1.25

const silent = { tick() {}, clicks() {}, close() {} }

export function createLoaderSound() {
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return silent

  let ctx
  try {
    ctx = new Ctx()
  } catch {
    return silent
  }

  const buffers = {}
  for (const [name, url] of Object.entries(FILES)) {
    fetch(url)
      .then((r) => r.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .then((decoded) => {
        buffers[name] = decoded
      })
      .catch(() => {})
  }

  // Browsers block audio until the visitor interacts with the page. Try now (allowed for returning
  // visitors on some browsers), and again on the first click/key/touch during the loader.
  const unlock = () => ctx.resume().catch(() => {})
  unlock()
  const events = ['pointerdown', 'keydown', 'touchstart']
  events.forEach((e) => window.addEventListener(e, unlock, { once: true, passive: true }))

  const play = (clip, inMs, { volume, rate = 1 }) => {
    const buffer = buffers[clip.file]
    if (!buffer || ctx.state !== 'running') return
    const latency = ctx.outputLatency || ctx.baseLatency || 0
    // Slice length and the time to the transient both stretch by 1/rate when pitch is changed.
    const length = (clip.to - clip.from) / rate
    const lead = (clip.hit - clip.from) / rate
    // Start early by the lead so the transient itself lands at inMs, and by the output latency.
    const when = Math.max(ctx.currentTime, ctx.currentTime + inMs / 1000 - lead - latency)

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(volume, when)
    gain.gain.setValueAtTime(volume, when + length - clip.fade)
    gain.gain.linearRampToValueAtTime(0, when + length)
    gain.connect(ctx.destination)

    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = rate
    source.connect(gain)
    source.start(when, clip.from, clip.to - clip.from)
  }

  return {
    /** One dial tick, in ms from now. `final` = the 100 tick. */
    tick(inMs, { final = false } = {}) {
      const jitter = (amount) => 1 + (Math.random() * 2 - 1) * amount
      play(TICK, inMs, {
        rate: final ? FINAL_TICK_RATE : jitter(TICK_DETUNE),
        volume: TICK_VOLUME * (final ? FINAL_TICK_GAIN : jitter(TICK_LEVEL_JITTER)),
      })
    },
    /** Both collapse clicks, in ms from now: impact, then the droplet landing. */
    clicks(impactInMs, landingInMs) {
      play(CLICK_1, impactInMs, { volume: CLICK_VOLUME })
      play(CLICK_2, landingInMs, { volume: CLICK_VOLUME })
    },
    close() {
      events.forEach((e) => window.removeEventListener(e, unlock))
      ctx.close().catch(() => {})
    },
  }
}
