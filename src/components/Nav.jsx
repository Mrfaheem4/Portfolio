import './Nav.css'

/*
 * The site's navigation: the logo (home, to come) on the left, the pages on the right.
 *
 * It isn't drawn at all until the landing's introduction has finished (`show`), then comes in
 * quietly: the links rise in one after another.
 * Each link sits on a small page-coloured backing, like the rig's labels, so the rig's lines break
 * behind it instead of running through the text. On hover, a dashed rule (the rig's dash) draws in
 * under the link.
 *
 * The pages don't exist yet: the links point at their future addresses.
 */

const LINKS = [
  { label: 'Work', href: '#work' },
  { label: 'About', href: '#about' },
  { label: 'Contact', href: '#contact' },
]

export default function Nav({ show }) {
  return (
    <header className={`nav${show ? ' is-on' : ''}`} inert={!show}>
      {/* The home link (the character logo) goes here. */}
      <span className="nav__logo" />
      <nav aria-label="Main">
        <ul className="nav__links">
          {LINKS.map(({ label, href }, i) => (
            <li key={href} style={{ '--i': i }}>
              <a className="nav__link" href={href}>
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}
