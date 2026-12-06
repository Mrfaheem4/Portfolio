// The work shown on the site, in order. `lines` is the 2–3 line explanation of each project's main
// parts; `link` is where it lives (the live site when there is one, otherwise its code). A project
// with no screenshot names an `art` instead: a drawing of it (components/ProjectArt.jsx).
// A `link` with no `href` (a private repo) is shown as a note, not a link.
// `fx` is how the "Work" heading plays while the project is in front (Work.css, .work__title.is-*).
import ignition from '../assets/optimized/igniton-1280.webp'
import drawbee from '../assets/optimized/drawbee-1280.webp'
import divinity from '../assets/optimized/divinity-1280.webp'
import dnaalign from '../assets/optimized/dnaalign-1280.webp'
import incandescent from '../assets/optimized/incandescent-1280.webp'

export const PROJECTS = [
  {
    name: 'Ignition',
    fx: 'zoom',
    tag: 'Passion project',
    lines: [
      'An interactive automotive experience inspired by Need for Speed.',
      'Racing aesthetics brought to the browser with real-time 3D visuals and motion.',
    ],
    image: ignition,
    link: { label: 'Visit site', href: 'https://ignitioncars.vercel.app' },
  },
  {
    name: 'DrawBee',
    fx: 'draw',
    tag: 'Collaborative whiteboard',
    lines: [
      'A real-time whiteboard where people draw on the same canvas together.',
      'A Konva drawing canvas on the front, Supabase and PostgreSQL keeping everyone in sync.',
    ],
    image: drawbee,
    link: { label: 'View code', href: 'https://github.com/Mrfaheem4/DrawBee' },
  },
  {
    name: 'Divinity',
    fx: 'halo',
    tag: 'Desktop browser',
    lines: [
      'A desktop web browser built on Electron, with its own multi-tab engine.',
      'Tab state stays in sync in real time over IPC, and it opens on a 3D landing made with Three.js.',
    ],
    image: divinity,
    link: { label: 'View code', href: 'https://github.com/Mrfaheem4/Divinity' },
  },
  {
    name: 'Zuban',
    fx: 'urdu',
    tag: 'Programming language',
    lines: [
      'A statically typed programming language with Roman Urdu syntax, interpreted in C++.',
      'Every keyword, error message and built-in speaks Roman Urdu, from lexer and parser to type checker and tree-walk interpreter.',
    ],
    art: 'zuban',
    link: { label: 'Repo private for now' }, // no href yet: shown, but not a link
  },
  {
    name: 'DNA Align',
    fx: 'twist',
    tag: 'Bioinformatics',
    lines: [
      'Compare and align DNA sequences through an intuitive interface.',
      'Built for researchers and bioinformatics enthusiasts.',
    ],
    image: dnaalign,
    link: { label: 'Visit site', href: 'https://dnaalign.vercel.app' },
  },
  {
    name: 'TD-Replica',
    fx: 'track',
    tag: 'Creative coding',
    lines: [
      'An interactive experiment that turns hand movements into visuals.',
      'Hands tracked live from the webcam drive shader-driven graphics in real time.',
    ],
    art: 'hands',
    link: { label: 'View code', href: 'https://github.com/Mrfaheem4/TD-Replica' },
  },
  {
    name: 'Incandescent',
    fx: 'glow',
    tag: 'World clock · my first project',
    lines: [
      'A world clock for exploring the time across different time zones.',
      'The project that started my journey into building for the web.',
    ],
    image: incandescent,
    link: { label: 'Visit site', href: 'https://incandescent-mu.vercel.app' },
  },
  // Not a project: the last card, saying these aren't all of it.
  {
    name: 'And many more',
    fx: 'track',
    tag: 'Experiments · coursework · side projects',
    lines: [
      "Smaller builds, uni work and ideas still in progress that didn't make this list.",
      'The rest lives on GitHub, and keeps growing.',
    ],
    art: 'more',
    link: { label: 'See them on GitHub', href: 'https://github.com/Mrfaheem4?tab=repositories' },
  },
]
