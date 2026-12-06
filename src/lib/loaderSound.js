/*
 * Loader sound, locked to the loader clock (loaderClock.js).
 *
 * Sounds are cued at a moment in loader time, not "in N ms". Every frame, the loader reports where
 * its clock is, and this module:
 *   - hands a sound to the audio hardware only at the last moment (about a frame and a half before
 *     it must be heard), so almost nothing is committed in advance;
 *   - times it to when the frame will be on screen (frame time + display latency) and when audio
 *     will actually come out of the speakers (getOutputTimestamp), not when the code runs;
 *   - on a stall (the clock paused), cancels anything not yet started and reschedules it on the
 *     new timing, so a lag delays the sound exactly as much as it delays the picture;
 *   - if a stall froze the page after a sound had already started, reports that moment so the
 *     loader jumps its picture to it — they meet again on the next frame;
 *   - drops a sound that can no longer land on its moment rather than playing it late.
 *
 * Clips are cut from the files at playback (offset + duration + fade), no re-encode.
 *
 * dial_sfx.mp3 (2.04s): 0–24ms silence · 24ms one dial tick · ~210ms on under −50dB → cut
 * load_sfx.mp3 (2.04s): 0–24ms silence · 24ms click 1 · 90ms click 2 (resonant tail) · ~700ms on → cut
 */

const FILES = { dial: '/sound/dial_sfx.mp3', load: '/sound/load_sfx.mp3' }

const LOOKAHEAD_S = 0.028 // hand a sound to the hardware when it's this close (≈1.5 frames)
const TOO_LATE_S = 0.04 // a sound that would start later than this past its moment is dropped
const NOT_STARTED_MARGIN_S = 0.003 // safety margin when deciding a scheduled sound hasn't started

const TICK_VOLUME = 0.3
const CLICK_VOLUME = 0.35

// from/to: slice of the file (s). hit: where the transient is (s). fade: fade-out at the end (s).
const CLIPS = {
  tick: { file: 'dial', from: 0.022, to: 0.23, hit: 0.024, fade: 0.06 },
  click1: { file: 'load', from: 0.022, to: 0.089, hit: 0.024, fade: 0.004 },
  click2: { file: 'load', from: 0.088, to: 0.76, hit: 0.09, fade: 0.18 },
}

// Ten identical ticks read as a machine. Real mechanisms vary slightly: ±2% pitch, ±1.5dB level.
// The last tick (100) is the final detent: a little deeper and fuller.
const jitter = (amount) => 1 + (Math.random() * 2 - 1) * amount
const VOICES = {
  tick: () => ({ clip: CLIPS.tick, rate: jitter(0.02), volume: TICK_VOLUME * jitter(0.16) }),
  tickFinal: () => ({ clip: CLIPS.tick, rate: 0.88, volume: TICK_VOLUME * 1.25 }),
  click1: () => ({ clip: CLIPS.click1, rate: 1, volume: CLICK_VOLUME }),
  click2: () => ({ clip: CLIPS.click2, rate: 1, volume: CLICK_VOLUME }),
}

// Download starts as soon as this module is imported (with the app bundle, before the loader
// mounts), so the files are already here when the first tick is due ~110ms into the loader.
const downloads = Object.fromEntries(
  Object.entries(FILES).map(([name, url]) => [
    name,
    fetch(url)
      .then((r) => r.arrayBuffer())
      .catch(() => null),
  ]),
)

const silent = { cue() {}, reconcile: () => null, schedule() {}, close() {} }

// The audio, opened ahead: called in the "Begin" click (Begin.jsx), so the context is made and
// started inside the visitor's gesture, and the clips decode while the button goes. The loader then
// takes it (createLoaderSound) with its clock already running steadily.
let primed = null
export function primeLoaderSound() {
  if (primed) return primed
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return null
  let ctx
  try {
    ctx = new Ctx({ latencyHint: 'interactive' })
  } catch {
    return null
  }
  ctx.resume().catch(() => {})
  const buffers = {}
  for (const [name, download] of Object.entries(downloads)) {
    download
      // decodeAudioData detaches the buffer it's given, so decode a copy (the loader can replay).
      .then((data) => data && ctx.decodeAudioData(data.slice(0)))
      .then((buffer) => {
        if (buffer) buffers[name] = buffer
      })
      .catch(() => {})
  }
  primed = { ctx, buffers }
  return primed
}

export function createLoaderSound() {
  const audio = primeLoaderSound()
  if (!audio) return silent
  clearTimeout(audio.closing) // (taken again straight after a close: React's dev double mount)
  const { ctx, buffers } = audio

  // Browsers block audio until the visitor interacts with the page. Try now (allowed for returning
  // visitors on some browsers), and again on the first click/key/touch during the loader.
  const unlock = () => ctx.resume().catch(() => {})
  unlock()
  const events = ['pointerdown', 'keydown', 'touchstart']
  events.forEach((e) => window.addEventListener(e, unlock, { once: true, passive: true }))

  // Map a performance.now() moment to the audio-context time that will be *heard* at that moment.
  const heardAt = (perfTime) => {
    // (only once the output clock has really started: a fresh context reports zeros, or a stale
    // pair, for its first moments, which would put a sound in the wrong place)
    const ts = ctx.getOutputTimestamp?.()
    if (ts && ts.performanceTime > 0 && ts.contextTime > 0)
      return ts.contextTime + (perfTime - ts.performanceTime) / 1000
    const latency = ctx.outputLatency || ctx.baseLatency || 0
    return ctx.currentTime - latency + (perfTime - performance.now()) / 1000
  }

  /** @type {{at:number, voice:object, state:'queued'|'scheduled'|'done', start?:number, source?:AudioBufferSourceNode, gain?:GainNode}[]} */
  const cues = []

  const start = (cue, when) => {
    const { clip, rate, volume } = cue.voice
    const length = (clip.to - clip.from) / rate

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(volume, when)
    gain.gain.setValueAtTime(volume, when + length - clip.fade)
    gain.gain.linearRampToValueAtTime(0, when + length)
    gain.connect(ctx.destination)

    const source = ctx.createBufferSource()
    source.buffer = buffers[clip.file]
    source.playbackRate.value = rate
    source.connect(gain)
    source.start(when, clip.from, clip.to - clip.from)

    Object.assign(cue, { state: 'scheduled', start: when, source, gain })
  }

  const unschedule = (cue) => {
    try {
      cue.source.stop()
    } catch {
      /* already stopped */
    }
    cue.gain.disconnect()
    Object.assign(cue, { state: 'queued', start: undefined, source: undefined, gain: undefined })
  }

  return {
    /** Cue a sound at a moment in loader time (ms). */
    cue(at, voice) {
      cues.push({ at, voice: VOICES[voice](), state: 'queued' })
    },

    /**
     * Call first thing each frame. After a stall, pulls back everything not yet started. Returns the
     * latest loader moment whose sound already started during the stall (picture should jump there),
     * or null.
     */
    reconcile({ time, stalled }) {
      if (!stalled || ctx.state !== 'running') return null
      let heard = null
      for (const cue of cues) {
        if (cue.state !== 'scheduled') continue
        if (cue.start > ctx.currentTime + NOT_STARTED_MARGIN_S) unschedule(cue)
        else if (cue.at > time) heard = Math.max(heard ?? -Infinity, cue.at)
      }
      return heard
    },

    /** Call after the frame is drawn: hands sounds due in the next ~1.5 frames to the hardware. */
    schedule({ time, now, displayMs }) {
      const running = ctx.state === 'running'
      const nowCtx = ctx.currentTime
      for (const cue of cues) {
        if (cue.state !== 'queued') continue
        // When this moment will be on screen: it's drawn by the first frame at or after it (moments
        // fall between frames), and that frame reaches the display one frame later.
        const framesAway = Math.max(0, Math.ceil((cue.at - time) / displayMs - 1e-6))
        const onScreen = now + framesAway * displayMs + displayMs
        const { clip, rate } = cue.voice
        const when = (running ? heardAt(onScreen) : nowCtx) - (clip.hit - clip.from) / rate

        if (!running || !buffers[clip.file]) {
          // Can't play yet (audio locked or still decoding). If its moment has passed, let it go.
          if (cue.at < time - TOO_LATE_S * 1000) cue.state = 'done'
          continue
        }
        if (when - nowCtx > LOOKAHEAD_S) continue
        if (when < nowCtx - TOO_LATE_S) {
          cue.state = 'done'
          continue
        }
        start(cue, Math.max(when, nowCtx))
      }
    },

    close() {
      events.forEach((e) => window.removeEventListener(e, unlock))
      // (only what hasn't started: a tail still sounding plays out)
      cues.forEach((cue) => cue.state === 'scheduled' && cue.start > ctx.currentTime && unschedule(cue))
      // closed a moment later, unless the loader takes it straight back
      audio.closing = setTimeout(() => {
        if (primed === audio) primed = null
        ctx.close().catch(() => {})
      }, 1000)
    },
  }
}
