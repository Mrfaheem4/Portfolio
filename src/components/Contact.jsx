import { Fragment, useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import './Contact.css'

/*
 * Contact: where the Workflow's line ends. The ball rolls down out of the last stop and lands in the
 * socket on the left (Workflow.jsx measures `.ct__end` and draws its way there), beside the two ways
 * to reach me; as it lands it pulses, and they light up (`is-arrived`, set by Workflow.jsx). The same
 * ink and off-white as the Workflow: no colour past the Toolkit.
 */

const EMAIL = 'mrfaheem010@gmail.com'
const GITHUB = 'Mrfaheem4'
const META = [['GET_IN_TOUCH', 'EMAIL', 'GITHUB'], ['THANKS_FOR_SCROLLING']]

// the links' icons, as the Workflow's: a dark line, the page's greys, 64 × 64
const LINE = { stroke: '#0b0b0b', strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' }
const MailIcon = () => (
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <rect x="7" y="14" width="50" height="37" rx="6" fill="#f8f5ef" {...LINE} />
    <path d="M9 18l23 18 23-18" fill="#8e8a83" {...LINE} />
    <path d="M9 48l16-13M55 48L39 35" fill="none" {...LINE} strokeWidth="2.4" />
  </svg>
)
const GithubIcon = () => (
  <svg viewBox="0 0 128 128" aria-hidden="true">
    <path
      fill="#0b0b0b"
      fillRule="evenodd"
      d="M64 5.103c-33.347 0-60.388 27.035-60.388 60.388 0 26.682 17.303 49.317 41.297 57.303 3.017.56 4.125-1.31 4.125-2.905 0-1.44-.056-6.197-.082-11.243-16.8 3.653-20.345-7.125-20.345-7.125-2.747-6.98-6.705-8.836-6.705-8.836-5.48-3.748.413-3.67.413-3.67 6.063.425 9.257 6.223 9.257 6.223 5.386 9.23 14.127 6.562 17.573 5.02.542-3.903 2.107-6.568 3.834-8.076-13.413-1.525-27.514-6.704-27.514-29.843 0-6.593 2.36-11.98 6.223-16.21-.628-1.52-2.695-7.662.584-15.98 0 0 5.07-1.623 16.61 6.19C53.7 35 58.867 34.327 64 34.304c5.13.023 10.3.694 15.127 2.033 11.526-7.813 16.59-6.19 16.59-6.19 3.287 8.317 1.22 14.46.593 15.98 3.872 4.23 6.215 9.617 6.215 16.21 0 23.194-14.127 28.3-27.574 29.796 2.167 1.874 4.097 5.55 4.097 11.183 0 8.08-.07 14.583-.07 16.572 0 1.607 1.088 3.49 4.148 2.897 23.98-7.994 41.263-30.622 41.263-57.294C124.388 32.14 97.35 5.104 64 5.104z"
    />
  </svg>
)

const LINKS = [
  { name: 'Email', sub: EMAIL, href: `mailto:${EMAIL}`, Icon: MailIcon },
  { name: 'GitHub', sub: `github.com/${GITHUB}`, href: `https://github.com/${GITHUB}`, Icon: GithubIcon, out: true },
]

const split = (text, cls) =>
  [...text].map((ch, i) => (
    <span key={i} className={cls}>
      {ch === ' ' ? ' ' : ch}
    </span>
  ))

const words = (text) =>
  text.split(' ').map((w, j) => (
    <Fragment key={j}>
      <span className="ct__w">{w}</span>{' '}
    </Fragment>
  ))

export default function Contact() {
  const rootRef = useRef(null)

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger)
    const root = rootRef.current
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // the heading's letters pop in, then the words, the links and the tags (and back out, going up)
    const tl = gsap.timeline({ paused: true })
    tl.fromTo(
      root.querySelectorAll('.ct__title .ct__ch'),
      { yPercent: 70, scale: 0.4, rotation: -12, autoAlpha: 0 },
      { yPercent: 0, scale: 1, rotation: 0, autoAlpha: 1, duration: 0.62, ease: 'back.out(2.2)', stagger: 0.045 },
      0,
    )
      .fromTo(
        root.querySelectorAll('.ct__w'),
        { yPercent: 90, autoAlpha: 0 },
        { yPercent: 0, autoAlpha: 1, duration: 0.55, ease: 'power3.out', stagger: 0.02 },
        0.3,
      )
      .fromTo(
        root.querySelectorAll('.ct__link'),
        { y: 28, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: 0.6, ease: 'power3.out', stagger: 0.09 },
        0.35,
      )
      .fromTo(
        root.querySelectorAll('.ct__meta-line'),
        { clipPath: 'inset(0 0 0 100%)', autoAlpha: 0 },
        { clipPath: 'inset(0 0 0 0%)', autoAlpha: 0.7, duration: 0.52, ease: 'power2.inOut', stagger: 0.06 },
        0.5,
      )
    if (reduced) tl.progress(1)
    const t = ScrollTrigger.create({
      trigger: root,
      start: 'top 70%',
      onEnter: () => tl.timeScale(1).play(),
      onLeaveBack: () => tl.timeScale(2.2).reverse(),
    })

    return () => {
      t.kill()
      tl.revert()
    }
  }, [])

  return (
    <section ref={rootRef} id="contact" className="ct" aria-label="Contact">
      <div className="ct__grid">
        <header className="ct__head">
          <h2 className="ct__title" aria-label="Say hello">
            <span aria-hidden="true">
              {split('Say', 'ct__ch')}
              <span className="ct__ch">{' '}</span>
              <span className="ct__ch ct__script">hello</span>
            </span>
          </h2>
          <p className="ct__lede">
            {words('Got a project, a role or an idea worth building? My inbox is open, and so is my code.')}
          </p>
          <div className="ct__meta" aria-hidden="true">
            {META.map((g, j) => (
              <div key={j} className="ct__meta-group">
                {g.map((m) => (
                  <span key={m} className="ct__meta-line">
                    {m}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </header>

        <div className="ct__reach">
          {/* where the ball lands (Workflow.jsx draws the line to its middle) */}
          <span className="ct__end" aria-hidden="true" />
          <ul className="ct__links">
            {LINKS.map(({ name, sub, href, Icon, out }) => (
              <li key={name}>
                <a
                  className="ct__link"
                  href={href}
                  {...(out ? { target: '_blank', rel: 'noreferrer' } : {})}
                  aria-label={`${name}: ${sub}`}
                >
                  <span className="ct__tile" aria-hidden="true">
                    <Icon />
                  </span>
                  <span className="ct__label">
                    <span className="ct__name">{name}</span>
                    <span className="ct__sub">{sub}</span>
                  </span>
                  <span className="ct__arrow" aria-hidden="true">
                    ↗
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <footer className="ct__foot">
        <span>Designed and built by Faheem Ahmed Khan</span>
        <span>© 2026</span>
      </footer>
    </section>
  )
}
