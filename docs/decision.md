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
- Collapse (420ms, ease-in cubic — accelerates like gravity): ring radius shrinks while the stroke thickens until the hole closes → a solid 28px blob at the centre
- Number fades + shrinks to 60% over the first 210ms (pulled in with the ring)
- Droplet (520ms, starts on impact): squash flat (1.45 × 0.62) → hop up 30px stretched (0.94 × 1.08) → land with a smaller squash (1.18 × 0.86) → settle. Squashes against the blob's bottom edge.
- Then a 300ms beat → exit (placeholder fade)

**Sound** (`public/sound/load_sfx.mp3`, played via `src/lib/loaderSound.js`)
- The file has two clicks (transients at 24ms and 90ms) + a tail; leading silence, the inaudible tail (<−40dB after ~0.7s) and the trailing silence are cut at playback (no re-encode)
- Click 1 (24–89ms slice) lands on the collapse impact · Click 2 (88–760ms slice, 180ms fade-out) lands when the droplet comes back down
- Scheduled on the audio clock from the animations' shared start time, output latency compensated — measured within 0.4ms of the frames
- Volume 0.35 (dimmed)
- ⚠️ Browsers block sound until the visitor interacts with the page, so a first visit with no click is silent. Open: add a "sound on" toggle / enter gate, or accept silent-by-default
- Total loader time is now ~6s
- Direction: sophisticated and restrained — no flashes, no bouncing
- Tried and rejected: inverted-colour flash at 100 · bounce (pop/dip/settle)

**Rules**
- Shows once per session, not on every page change
- Tied to real loading (fonts + hero media); waits at 90 if not ready, max ~4.5s
- Reduced motion: no ring animation, short fade only

**Exit**
- 🟡 The droplet blob is a natural hand-off point to the hero (e.g. the dot becomes a cursor or an element in the hero) — decide when the hero is designed
- Currently a placeholder fade after the droplet settles (tried and rejected: portal opening)

### Hero ⬜ — next up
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