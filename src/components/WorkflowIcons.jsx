// The Workflow's icons: little stickers, drawn in a dark line and filled in the page's greys (a mid
// grey, a light one, a warm white where a third tone helps): no colour past the Toolkit. 64 × 64.
const LINE = {
  stroke: '#0b0b0b',
  strokeWidth: 3,
  strokeLinejoin: 'round',
  strokeLinecap: 'round',
}
const PAPER = '#f8f5ef'
const MID = '#8e8a83'
const LIGHT = '#c9c4ba'
const DARK = '#4a4844'

const ICONS = {
  // a speech bubble, three dots: hearing it out
  listen: (c) => (
    <>
      <path
        d="M13 13h38a7 7 0 0 1 7 7v19a7 7 0 0 1-7 7H31l-11 9v-9h-7a7 7 0 0 1-7-7V20a7 7 0 0 1 7-7z"
        fill={c}
        {...LINE}
      />
      <circle cx="22" cy="29.5" r="3.4" fill={PAPER} {...LINE} strokeWidth="2.4" />
      <circle cx="32" cy="29.5" r="3.4" fill={PAPER} {...LINE} strokeWidth="2.4" />
      <circle cx="42" cy="29.5" r="3.4" fill={PAPER} {...LINE} strokeWidth="2.4" />
    </>
  ),
  // a pencil, and the squiggle it left
  sketch: (c) => (
    <>
      <path d="M8 56c5-4 9 3 14 0s9-4 14 0" fill="none" {...LINE} />
      <g transform="rotate(-45 32 30)">
        <rect x="14" y="23" width="28" height="14" fill={c} {...LINE} />
        <path d="M14 23h-4a4 4 0 0 0-4 4v6a4 4 0 0 0 4 4h4z" fill={PAPER} {...LINE} />
        <path d="M42 23l13 7-13 7z" fill={LIGHT} {...LINE} />
        <path d="M51.5 28.1L55 30l-3.5 1.9z" fill="#0b0b0b" {...LINE} strokeWidth="2" />
      </g>
    </>
  ),
  // a bolt: quick
  bolt: (c) => (
    <>
      <path d="M37 5L13 36h16l-5 23 27-33H35z" fill={c} {...LINE} />
      <path d="M50 8l4-3M54 16h5M8 46l-4 3" fill="none" {...LINE} strokeWidth="2.6" />
    </>
  ),
  // a window with code in it
  build: (c) => (
    <>
      <rect x="6" y="11" width="52" height="42" rx="7" fill={PAPER} {...LINE} />
      <path d="M6 23V18a7 7 0 0 1 7-7h38a7 7 0 0 1 7 7v5z" fill={c} {...LINE} />
      <circle cx="13.5" cy="17" r="1.6" fill="#0b0b0b" />
      <circle cx="19.5" cy="17" r="1.6" fill="#0b0b0b" />
      <path d="M24 31l-7 6.5 7 6.5M40 31l7 6.5-7 6.5M35.5 29l-7 17" fill="none" {...LINE} />
    </>
  ),
  // a sparkle, and a small one
  polish: (c) => (
    <>
      <path d="M27 9c2 15 5 20 20 23-15 3-18 8-20 23-2-15-5-20-20-23 15-3 18-8 20-23z" fill={c} {...LINE} />
      <path
        d="M49 5c1 6 2.4 7.4 8 8.5-5.6 1.1-7 2.5-8 8.5-1-6-2.4-7.4-8-8.5 5.6-1.1 7-2.5 8-8.5z"
        fill={PAPER}
        {...LINE}
        strokeWidth="2.4"
      />
      <circle cx="50" cy="48" r="3" fill={c} {...LINE} strokeWidth="2.4" />
    </>
  ),
  // a rocket, off
  ship: (c) => (
    <g transform="rotate(38 32 32)">
      <path d="M26 45l6 14 6-14z" fill={DARK} {...LINE} />
      <path d="M21 33l-9 10v7l11-5zM43 33l9 10v7l-11-5z" fill={c} {...LINE} />
      <path d="M32 5c10 8 14 21 11 40H21C18 26 22 13 32 5z" fill={PAPER} {...LINE} />
      <circle cx="32" cy="24" r="5" fill={c} {...LINE} strokeWidth="2.6" />
    </g>
  ),
}

export default function WorkflowIcon({ name, color = MID }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      {ICONS[name](color)}
    </svg>
  )
}
