/**
 * Hisaab AI's avatar: an original soft blue gradient sphere, drawn in CSS (no images).
 * Slow swirling light inside a glossy ball. size in px; `ring` adds the faint orbit rings.
 */
export default function Orb({ size = 44, ring = false, className = '', thinking = false }) {
  return (
    <span className={`orb ${thinking ? 'is-thinking' : ''} ${className}`} style={{ '--orb': `${size}px` }} aria-hidden="true">
      {ring && (
        <>
          <span className="orb-ring r1" />
          <span className="orb-ring r2" />
        </>
      )}
      <span className="orb-ball">
        <span className="orb-swirl" />
        <span className="orb-glint" />
      </span>
    </span>
  )
}
