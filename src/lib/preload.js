/*
 * What the loader waits for: everything the page shows or plays, actually fetched. The project
 * screenshots, the tool logos, the sounds and the fonts (each weight the page uses), each counted
 * as it arrives. `progress()` is the share done (0 → 1); `done` resolves when all have arrived (or
 * failed: a missing file must not hold the page forever).
 */
import { PROJECTS } from '../data/projects.js'
import { TOOL_GROUPS } from '../data/tools.js'

const SOUNDS = ['dial_sfx', 'load_sfx', 'rachet', 'swoosh', 'thud'].map((s) => `/sound/${s}.mp3`)
const FONTS = [...[300, 400, 500, 600, 700, 800].map((w) => `${w} 1em "Cabinet Grotesk"`), '400 1em "Great Vibes"']

const image = (src) =>
  new Promise((resolve) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = img.onerror = () => resolve()
    img.src = src
  })
// (fetched into the HTTP cache, where the sound modules' own fetches then find them)
const file = (src) =>
  fetch(src)
    .then((r) => r.arrayBuffer())
    .catch(() => {})
const font = (spec) => (document.fonts ? document.fonts.load(spec).catch(() => {}) : Promise.resolve())

// One run for the page: started at load (App, behind "Begin"), so by the time the loader runs the
// files are mostly here already; the loader reads the same run.
let run = null
export function preloadSite() {
  if (!run) run = start()
  return run
}

function start() {
  const images = [
    ...PROJECTS.map((p) => p.image).filter(Boolean),
    ...TOOL_GROUPS.flatMap((g) => g.tools.map((t) => t.src)),
  ]
  const jobs = [
    ...images.map(image),
    ...SOUNDS.map(file),
    ...FONTS.map(font),
    // and the page's own load (its stylesheets, the font sheets)
    document.readyState === 'complete'
      ? Promise.resolve()
      : new Promise((resolve) => window.addEventListener('load', resolve, { once: true })),
  ]
  let loaded = 0
  const done = Promise.all(jobs.map((j) => j.then(() => (loaded += 1))))
  return { progress: () => loaded / jobs.length, done }
}
