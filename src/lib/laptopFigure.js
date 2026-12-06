/*
 * The laptop line figure, ported from Hairline (@lucasmarkes/hairline, src/figures/laptop.ts and
 * its core; MIT © Lucas Marques) so that its camera and lid can be driven from outside.
 *
 * The figure is a 3D model drawn as flat SVG lines: every point is (u, v, w) on the laptop and goes
 * through an orthographic camera with a turn (az) and a tilt (k = how much of the top you see).
 * Hairline fixes the camera and lets the pointer set the lid; here a view is
 * { lid (degrees), az (degrees), k, S (px or units per model unit), ox, oy } and draw(view) redraws
 * everything for it — the base and keyboard too, so it can turn.
 *
 * Model units: the base is W × D (150 × 106), HB tall; the lid is hinged on the back edge (v = 0).
 * At lid 0 it lies shut on the base; at 90 it stands up; the screen faces +v (the front).
 */

const NS = 'http://www.w3.org/2000/svg'
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const lerp = (a, b, t) => a + (b - a) * t
const rad = (d) => (d * Math.PI) / 180
const r2 = (n) => Math.round(n * 100) / 100
const poly = (pts) => 'M' + pts.map((p) => r2(p[0]) + ' ' + r2(p[1])).join('L') + 'Z'
const open = (pts) => (pts.length < 2 ? '' : 'M' + pts.map((p) => r2(p[0]) + ' ' + r2(p[1])).join('L'))

// ── The model ─────────────────────────────────────────────────────────────────────────────────────
export const W = 150
export const D = 106
const HB = 4 // base height
const T = 2.4 // lid thickness
export const HZ = HB + T / 2 // the hinge's height
const R = 7 // corner radius
const B = 1.1 // the rim's inset
export const LID_MIN = 15 // the pointer's lowest
export const LID_REST = 100
const BZ = 4.2 // bezel
const CHIN = 7.5
const KU = 8.6 // key unit
const KY = 6
// The screen (inside the bezel), in the lid's (u, v): v runs from the hinge up. It is left blank.
export const SCREEN = { u0: BZ, v0: CHIN, u1: W - BZ, v1: D - BZ }

// A point on the lid at angle th → model space.
export const lidAt = (th) => {
  const c = Math.cos(rad(th))
  const s = Math.sin(rad(th))
  return (u, v, w) => [u, v * c - w * s, HZ + v * s + w * c]
}
// A point on the screen's face (the lid's front surface) at angle th.
export const onScreen = (th, u, v) => lidAt(th)(u, v, -T / 2)

// The camera: model (x, y, z) → screen.
export function projector({ az, k, S, ox = 0, oy = 0 }) {
  const c = Math.cos(rad(az))
  const s = Math.sin(rad(az))
  const zf = Math.sqrt(1 - k * k)
  return (x, y, z) => {
    const X = x * c - y * s
    const Y = x * s + y * c
    return [ox + S * X, oy + S * (Y * k - z * zf)]
  }
}

// Hairline's own view, fitted into its 400 × 320 box exactly as the package does.
export const REST_VIEW = (() => {
  const view = { az: 45, k: 0.5, S: 1.3, ox: 0, oy: 0 }
  const pts = [
    [0, 0, 0],
    [W, 0, 0],
    [0, D, 0],
    [W, D, 0],
  ]
  for (const th of [LID_MIN, 90, LID_REST, 125])
    for (const u of [0, W]) for (const v of [0, D]) for (const w of [-T / 2, T / 2]) pts.push(lidAt(th)(u, v, w))
  const P = projector(view)
  let a = 1e9,
    b = -1e9,
    c = 1e9,
    d = -1e9
  for (const p of pts) {
    const q = P(...p)
    a = Math.min(a, q[0])
    b = Math.max(b, q[0])
    c = Math.min(c, q[1])
    d = Math.max(d, q[1])
  }
  return { ...view, ox: 200 - (a + b) / 2, oy: 166 - (c + d) / 2 }
})()
export const BOX = { w: 400, h: 320 }

// The pointer's height (box units, in the rest view) → the lid angle it asks for (as Hairline).
const restP = projector(REST_VIEW)
const Y_TOP = restP(W / 2, 0, HZ + D)[1] + 12
const Y_BOT = restP(W / 2, D, 0)[1] - 12
export const lidForPointer = (y, maxA) => lerp(maxA, LID_MIN, clamp((y - Y_TOP) / (Y_BOT - Y_TOP), 0, 1))
// Hairline's tour of the figure (pointer heights; null = let go), for when no one is pointing.
export const TOUR = [150, 118, 150, 206, null]

// ── Shapes ────────────────────────────────────────────────────────────────────────────────────────
function rrect(u0, v0, u1, v1, r, n = 4) {
  r = Math.max(0, Math.min(r, (u1 - u0) / 2, (v1 - v0) / 2))
  const out = []
  for (const [cu, cv, a0] of [
    [u1 - r, v1 - r, 0],
    [u0 + r, v1 - r, 90],
    [u0 + r, v0 + r, 180],
    [u1 - r, v0 + r, 270],
  ])
    for (let k = 0; k <= n; k++) {
      const a = rad(a0 + (90 * k) / n)
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      out.push({ u: cu + r * ca, v: cv + r * sa, nu: ca, nv: sa })
    }
  return out
}
function hull(input) {
  const pts = input.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lo = []
  const up = []
  for (const p of pts) {
    while (lo.length > 1 && x(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop()
    lo.push(p)
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]
    while (up.length > 1 && x(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop()
    up.push(p)
  }
  lo.pop()
  up.pop()
  return lo.concat(up)
}
const ringAt = (P, ring, z) => ring.map((q) => P(q.u, q.v, z))
// Which side walls face the camera (from its turn).
const facing = (az) => {
  const s = Math.sin(rad(az))
  const c = Math.cos(rad(az))
  return (q) => q.nu * s + q.nv * c >= -1e-6
}
function run(ring, keep) {
  const n = ring.length
  let s = -1
  for (let i = 0; i < n; i++)
    if (keep(ring[i]) && !keep(ring[(i + n - 1) % n])) {
      s = i
      break
    }
  if (s < 0) return keep(ring[0]) ? ring.slice() : []
  const out = []
  for (let k = 0; k < n && keep(ring[(s + k) % n]); k++) out.push(ring[(s + k) % n])
  return out
}
const prism = (P, front, ring, inner, z0, z1) => ({
  sil: poly(hull(ringAt(P, ring, z1).concat(ringAt(P, ring, z0)))),
  crease: inner ? open(ringAt(P, run(inner, front), z1)) : '',
})
const rings = (x0, y0, x1, y1, r, b) => [
  rrect(x0, y0, x1, y1, r),
  rrect(x0 + b, y0 + b, x1 - b, y1 - b, Math.max(0.3, r - b)),
]

function keys() {
  const out = []
  const x0 = (W - 14.5 * KU) / 2
  const row = (y, h, widths) => {
    let x = x0
    for (const w of widths) {
      out.push([x, y, x + w * KU, y + h])
      x += w * KU
    }
  }
  const ones = (n) => Array(n).fill(1)
  row(KY, KU * 0.6, Array(14).fill(14.5 / 14))
  let y = KY + KU * 0.6
  for (const w of [
    [...ones(13), 1.5],
    [1.5, ...ones(13)],
    [1.75, ...ones(11), 1.75],
    [2.25, ...ones(10), 2.25],
  ]) {
    row(y, KU, w)
    y += KU
  }
  row(y, KU, [1, 1, 1, 1.25, 5, 1.25, 1])
  const ax = x0 + 11.5 * KU
  const h = KU / 2
  out.push(
    [ax, y + h, ax + KU, y + KU],
    [ax + KU, y, ax + 2 * KU, y + h],
    [ax + KU, y + h, ax + 2 * KU, y + KU],
    [ax + 2 * KU, y + h, ax + 3 * KU, y + KU],
  )
  return { out, y1: y + KU, x0 }
}
const KB = keys()
const [BR, BI] = rings(0, 0, W, D, R, B)
const [LR, LI] = rings(0, 0, W, D, R, B)

function mk(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag)
  if (attrs) for (const k in attrs) e.setAttribute(k, String(attrs[k]))
  if (parent) parent.appendChild(e)
  return e
}
function solid(parent) {
  const g = mk('g', {}, parent)
  return { g, sil: mk('path', { class: 'sil' }, g), cr: mk('path', { class: 'nf lo' }, g) }
}
const put = (el, s) => {
  el.sil.setAttribute('d', s.sil)
  el.cr.setAttribute('d', s.crease)
}
const place = (el, q, r) => {
  el.setAttribute('cx', String(r2(q[0])))
  el.setAttribute('cy', String(r2(q[1])))
  el.setAttribute('r', String(r2(r)))
}

// ── The drawing ───────────────────────────────────────────────────────────────────────────────────
// Builds the figure's elements in `svg` once; draw(view) redraws it for a view.
export function createLaptop(svg) {
  const g = mk('g', {}, svg)
  const base = solid(g)
  const keyCaps = mk('path', { class: 'nf lo' }, g)
  const keyWell = mk('path', { class: 'nf' }, g)
  const pad = mk('path', { class: 'nf' }, g)
  const lidG = mk('g', {}, g)
  const lid = solid(lidG)
  lid.sil.classList.add('hi')
  const scr = mk('g', {}, lidG)
  const disp = mk('path', { class: 'nf disp' }, scr) // the display (styled by the page: it can glow)
  const cam = mk('circle', { class: 'dot off' }, scr)
  let faced = null

  function draw(view) {
    const P = projector(view)
    const front = facing(view.az)

    // The base and the keyboard deck.
    put(base, prism(P, front, BR, BI, 0, HB))
    const top = (q) => poly(q.map((s) => P(s.u, s.v, HB)))
    keyCaps.setAttribute(
      'd',
      KB.out.map(([a, b, c, d]) => top(rrect(a + 0.5, b + 0.5, c - 0.5, d - 0.5, 1.1, 2))).join(''),
    )
    keyWell.setAttribute('d', top(rrect(KB.x0 - 1.6, KY - 1.6, W - KB.x0 + 1.6, KB.y1 + 1.6, 3, 4)))
    pad.setAttribute('d', top(rrect(W / 2 - 35, D - 45, W / 2 + 35, D - 5, 3.2, 4)))

    // Which way the camera looks (for which side of the lid shows).
    const o = P(0, 0, 0)
    const ex = P(1, 0, 0)
    const ey = P(0, 1, 0)
    const ez = P(0, 0, 1)
    const r1 = [ex[0] - o[0], ey[0] - o[0], ez[0] - o[0]]
    const r22 = [ex[1] - o[1], ey[1] - o[1], ez[1] - o[1]]
    let eye = [r1[1] * r22[2] - r1[2] * r22[1], r1[2] * r22[0] - r1[0] * r22[2], r1[0] * r22[1] - r1[1] * r22[0]]
    if (eye[2] < 0) eye = eye.map((n) => -n)
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

    // The lid, and the screen on its face when that faces the camera.
    const th = view.lid
    const f = lidAt(th)
    const c = Math.cos(rad(th))
    const s = Math.sin(rad(th))
    const at = (u, v, w) => P(...f(u, v, w))
    const on = (u, v) => at(u, v, -T / 2)
    const plane = (q, w) => q.map((p) => at(p.u, p.v, w))
    const shows = dot([0, s, -c], eye) > 0
    const wf = shows ? -T / 2 : T / 2
    const wall = (q) => dot([q.nu, q.nv * c, q.nv * s], eye) > 0
    put(lid, { sil: poly(hull(plane(LR, -T / 2).concat(plane(LR, T / 2)))), crease: open(plane(run(LI, wall), wf)) })
    if (shows !== faced) {
      faced = shows
      if (shows) lid.g.after(scr)
      else lid.g.before(scr)
    }
    const face = (q) => poly(q.map((p) => on(p.u, p.v)))
    disp.setAttribute('d', face(rrect(SCREEN.u0, SCREEN.v0, SCREEN.u1, SCREEN.v1, 3, 4)))
    place(cam, on(W / 2, D - BZ / 2), 0.8 * (view.S / REST_VIEW.S))
  }

  return { draw }
}
