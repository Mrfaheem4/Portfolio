# Portfolio — Decisions Log

Running list of everything decided so far. Update it every time something gets locked.
Status: ✅ locked · 🟡 leaning · ⬜ open

---

## 1. Identity
- ✅ Owner: Faheem Ahmed Khan — Software Engineering student, NUST (3rd year, grad 2028)
- ✅ Positioning: builds real-time, interactive things for the browser and desktop — from 3D to live data
- ✅ Rule: only show projects I can explain for 10 minutes in an interview, without notes

## 2. Projects
- ✅ Removed: Ventus (AI-built, can't explain it) — also remove from resume
- 🟡 Featured (pending the 10-minute test):
  1. Urban Guard — ZEMT Innovations (check what's allowed to be shown publicly)
  2. Divinity — custom Electron browser
  3. Ignition — 3D car experience
  4. Draw-bee — real-time collaborative whiteboard
- ⬜ Project write-ups — later (hardest problem / one decision / proof / visuals)

## 3. Design direction
- ✅ Mood: deep dark, cinematic, huge type, slow deliberate motion
- ✅ Interactive — the site itself should show engineering skill (main reference: Stas Bondar, stabondar.com)
- ✅ Pages share a core but change energy:
  - Same everywhere: dark palette, fonts, easing curves, nav/cursor/footer
  - Changes per page: density, type size, amount of motion
  - Home = full cinematic · Work = calmer, readable · About = personal, quieter · Contact = bold final screen
- ✅ No 3D for now — only if the right idea comes along
- ⬜ What to take from Stas Bondar — pick 2–3 elements, don't clone
- 🟡 Fonts: Manrope (used for the loader counter); display/body pairing still open
- ⬜ Color palette (beyond background)
- ⬜ Signature moment

## 4. Components

### Loader — v1 ✅ (locked except exit)
**Visual**
- Background: #0a0a0b
- Ring: 12px stroke (was 8px), square/flat ends (stroke-linecap: butt)
- Ring size: 280px mobile · 400px tablet/laptop · 480px large desktop · 240px on short screens
- Fill: #ededed, starts at 12 o'clock, fills clockwise
- Counter: 0–100, Manrope Light (300), 30% of ring size, tabular (fixed-width) numbers
- Counter is optically centered in the ring (trimmed to cap height, trailing letter-spacing compensated)
- Entrance: 450ms fade + scale 0.96→1 (strong ease-out); reduced motion = fade only
- Tried and rejected: film grain overlay (lifts the black, visible jump on exit) · Melodrama for the counter (slashed zero, no tabular figures) · faint track ring behind the fill

**Motion**
- Duration ~3.2s (was 2s — slowed down)
- Easing: ease-out cubic (fast start, slows near 100)
- Ring and counter move in sync

**Completion (at 100)**
- Swell: one smooth breath out and back over 900ms, no overshoot. At the peak (40%), then back to rest:
  - Ring + number scale 100% → 104% → 100%
  - Number weight Light 300 → Bold 700 → Light 300
  - Ring stroke 12px → 6px → 12px (weight shifts from the ring to the number, then back)
  - All three share one curve — out: strong ease-out (0.23, 1, 0.32, 1) · back: ease-in-out (0.77, 0, 0.175, 1)
- Collapse starts the moment the swell ends (no beat)
- Reduced motion: no swell

**Collapse → droplet**
- Built on one GSAP timeline (collapse + droplet), driven from the wall clock so it can't drift from the sound
- Collapse (520ms, quadratic ease-in — accelerates like gravity): ring radius shrinks while the stroke thickens until the hole closes → a solid 28px blob at the centre
  - Smoothness: the old cubic curve jumped 20px+ per frame at the end, which strobed into a "trail of rings". Now max ~11px/frame, plus motion blur proportional to speed (up to ~2.5px, zero when slow)
- Number fades + shrinks to 60% over the first 260ms (pulled in with the ring)
- Droplet (520ms, starts on impact): squash flat (1.45 × 0.62) → hop up 30px stretched (0.94 × 1.08) → land with a smaller squash (1.18 × 0.86) → settle. Squashes against the blob's bottom edge.
- Then a 120ms beat → split

**Split → orbit → words**
- The settled blob pulls apart into 5 gooey blobs (SVG goo filter: blur + hard alpha threshold, so close blobs merge into liquid necks that stretch and snap)
  - Split 1100ms, power3.inOut; per-blob start offsets 0/55/20/85/40ms (fluid tear), all arrive together
  - Goo blur rises mid-split (longer necks) and settles back once separated
  - Each blob grows to 12% of the ring size in radius (48px on a 400px ring) and settles on an orbit at 43% of the ring size, clear of the words
- Blob edges are soft (~2–3px roll-off) rather than cut: goo threshold alpha × 6 − 2.4
- Colour inversion during the split: background → #ededed, blobs + words → #0a0a0b
  - Spreads as a circle from where the drop landed (880ms, power2.inOut), out past the screen corners; it outruns the blobs, so they turn dark almost at once
  - Done with a `difference` layer of #f7f7f8 (= #0a0a0b + #ededed), so the inverted colours land exactly on the palette
  - Light side is a flat neutral grey, #cccccc: one `difference` circle of #d6d6d7 (= #cccccc + #0a0a0b) gives the grey directly; blobs come out #171716 (near-black)
  - Performance: the circle is a real element grown with `transform: scale` (GPU-only, no repaint). It used to be clip-path on three full-screen blended layers, which repainted them every frame and lagged badly during the split.
  - Subtle grey dot grid: 22px spacing, ~1px dots at 28% ink (multiply), strongest in the middle and fading out towards the screen edges (radial mask). Static; fades in by opacity (600ms) as the inversion finishes spreading.
  - Goo filter area fitted tightly to the blobs (its blur is recomputed every frame during the split)
  - Tried and rejected: a straight colour crossfade — mid-way the background and blobs are the same grey and the blobs vanish · a warm stone background (#e4e2dd) — read as yellow · the paper photo texture — looked bad · the concrete photo as-is — 8MB, too heavy · a generated concrete texture — removed in favour of the dots (its large soft patches also caused grey spots in peripheral vision)
- Orbit spins up during the split (reaches cruising speed exactly on arrival), then turns at a calm 30°/s; only the orbit container rotates (the filtered shapes are cached, no per-frame filter work)
- Words in the centre (Manrope Light, 10% of ring size): "Greetings" → "Welcome"
  - Words are drawn above the inversion layers directly in #0a0a0b (not inverted with everything else — the flipped edge smoothing looked choppy); once settled they carry no filter and no 3D transform, so they render as crisp normal text
  - Each rises from 0.45em below while focusing out of a 12px blur (750ms, power3.out), holds 700ms, then lifts 0.3em away blurring to 8px (550ms) as the next rises in (300ms overlap). "Welcome" stays.
- Then a 1.2s hold → exit (placeholder fade; the orbit keeps turning through it)
- Total: ~6.2s after 100 (~9.5s overall) — long; revisit once the hero exists

**Sync under lag** (`src/lib/loaderClock.js` + `src/lib/loaderSound.js`)
- Rule: sound plays exactly when its moment is on screen — not before, not after — even if the site lags
- One master clock drives the counter, ring, swell, collapse, droplet and every sound (one GSAP timeline after 100, scrubbed by the clock)
- On a stall (frame gap > 50ms: busy main thread, slow device, background tab) the clock pauses instead of jumping; the animation resumes where it was
- Sounds are cued in loader time and handed to the audio hardware only ~1.5 frames before they're heard; after a stall, anything not yet started is cancelled and rescheduled
- Timed to pixels and speakers: snapped to the frame that will show the moment, + one frame of display latency, mapped through the audio output timestamp
- Limit: if the page freezes completely in the last ~70ms before a sound (output latency + lookahead), that sound is already committed to the speakers; the picture then jumps to its moment on the first frame after the freeze
- In a background tab the loader waits (paused) and continues when the tab is visible
- Measured (60fps, with injected 250ms and 300ms freezes): ticks, impact and landing within ~1ms of their frames; occasional ±1 frame from frame-timing jitter

**Sound** (played via `src/lib/loaderSound.js`; clips are cut at playback, no re-encode)
- Dial tick (`dial_sfx.mp3`, one tick at 24ms, cut at ~230ms): on every 10 (10 → 100)
  - Ticks follow the counter's curve, so they slow down like a heavy dial settling (~120ms apart at first, ~1.5s before 100)
  - Every tick's moment is known in loader time (10–90 always cross on the curve; 100 once readiness is known), so all are cued on the clock
  - Each tick varies ±2% pitch, ±1.5dB level so ten ticks don't sound mechanical; the 100 tick is the final detent (deeper, ×0.88 pitch, a little louder)
- Collapse clicks (`load_sfx.mp3`, transients at 24ms and 90ms): click 1 (24–89ms slice) on the collapse impact · click 2 (88–760ms slice, 180ms fade-out) when the droplet comes back down
- Audio files start downloading with the app bundle, before the loader mounts (the first tick is due ~110ms in)
- Volumes: ticks 0.3 · collapse clicks 0.35 (dimmed)
- ⚠️ Browsers block sound until the visitor interacts with the page, so a first visit with no click is silent. Open: add a "sound on" toggle / enter gate, or accept silent-by-default
- Direction: sophisticated and restrained — no flashes, no bouncing
- Tried and rejected: inverted-colour flash at 100 · bounce (pop/dip/settle)

**Rules**
- Shows once per session, not on every page change
- Tied to real loading (fonts + hero media); waits at 90 if not ready, max ~4.5s
- Reduced motion: no ring animation, short fade only

**Exit**
- 🟡 Hand-off to the hero: the loader fades out over a hero with the identical background (#cccccc + dots), so only the blobs and "Welcome" fade; the hero's rig then draws in. Could get a more designed transition later.
- Currently a placeholder fade after the droplet settles (tried and rejected: portal opening)

### Hero — v1 🟡 (built, under review)
**Concept:** "Hello" measured by a rig — four full-screen dashed lines hugging the word's box, with live px labels.

**Visual**
- Background continues the loader's end: #cccccc + the same fading dot grid → the loader's fade-out reveals an identical background (only blobs + "Welcome" disappear)
- "Hello": Manrope 700, −0.045em tracking, `clamp(96px, 21vw, 360px)` (spans ~half the screen)
- Rig: 1px dashed lines (5px dash / 5px gap, ink at 70%), full-screen; the box hugs the real ink: advance width × (tallest ascender → lowest overshoot), measured from the glyphs. With only the H it's the cap height; as "ello" is uncovered it eases out to the l's tops and the round letters' bottoms (a cap-height box let them poke through)
  - Web-dev tokens ride along the lines between the dashes: `X`, `</>`, `O`, `<br/>` (10px monospace, the dash breaks behind each)
  - The dashes + tokens travel continuously (~34px/s, seamless 480px loop), clockwise around the box: top → right, right → down, bottom → left, left → up. GPU-only (a strip sliding inside each line); vertical lines carry the tokens turned sideways. Reduced motion: still.
- Labels: 11px Manrope, tabular figures, ink at 70%, on a grey backing so they stay legible as tokens pass — width above the top line by the right edge, height beside the left line, centred

**Motion** (`src/components/Hero.jsx`, starts when the loader has gone)
1. Lines draw out from the centre as one horizontal + one vertical crossing (600ms, power3.out) — by unmasking, not scaling (scaling would squash the tokens)
2. H grows from 0 to full size; the lines split apart hugging its box, labels count live (1000ms, expo.out)
3. Spread: the whole rig glides left while the right line sweeps on like a cursor, uncovering "ello" in reading order; box widens, labels count; "Hello" lands exactly centred (600ms, power3.inOut — was 1000ms, too slow)
4. Waving hand (`src/components/WaveHand.jsx`): the user's traced SVG (`src/assets/wave-hand.svg`, a cartoon glove with motion lines), drawn inline in ink (currentColor), paths read straight from the file
   - Size + place, like the reference: ~0.38× cap height (~92px on a 1600px screen), its lower-left just outside the box's top-right corner, resting across the top line; follows the rig; clamped to stay on screen (with room for the wave's tilt)
   - Once "Hello" lands: pops in from the wrist (360ms, opacity + scale 0.85 → 1), then **one wave** and stops — tilt 18°, back to −10°, settle upright (1.1s, once). Reduced motion: just appears.
- Tried and removed: other hand art — cartoon 3-finger, dot-matrix, and ASCII drawings from the user's `ascii-art*.txt` (as text, then as SVG pixels); a looping energetic shake (too violent); an ASCII hand by spon in the bottom-left corner.
- Everything derives from three 0→1 values (draw, scale, spread) each frame, so lines, labels and letters can't disagree; distances re-derive from measurements, so resizing keeps it centred
- Lines and letters move by transform only
- Reduced motion: final state, no animation
- Tried and rejected: "ello" sliding out from behind the H as one strip — read as "Hlo" mid-way

**Open**
- ⬜ More fun things on the rig (colour trail, …)
- ⬜ What comes after the intro (scroll, nav, rest of the hero)
### Nav ⬜
### Project list / cards ⬜
### Project page layout ⬜
### Links & buttons ⬜
### Footer / contact ⬜

## 5. Stack & tooling
- ✅ Claude Code skills: frontend-design, Emil Kowalski skills (emil-design-eng, animate, review-animations, improve-animations, apple-design, find-animation-opportunities)
- 🟡 Playwright MCP — for screenshot-based visual checks
- 🟡 GSAP (ScrollTrigger, SplitText) + Lenis smooth scroll
- ✅ Framework: React 19 + Vite + Tailwind v4 (existing setup), rebuilt from scratch on branch V2

## 6. Process (how we work)
1. Decide → write it here → spec the component in docs/components/
2. Build each component on its own /lab page
3. Screenshot at mobile + desktop → review → fix → commit (lock)
4. Assemble pages only after the components are solid
5. Motion pass → QA (accessibility, performance, SEO) → deploy

## 7. Next steps
- [ ] Design the hero (what's in it + how big the type is)
- [ ] Decide the loader exit (after the hero)
- [ ] Run the 10-minute test on the 4 projects
- [ ] Remove Ventus from the resume