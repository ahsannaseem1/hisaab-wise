/** Soft ambient background behind every screen: an off-white (or near-black) base with three large,
 *  very blurred, slowly drifting muted colour blobs – something for the glass to refract. */
export default function Ambient() {
  return (
    <div className="ambient" aria-hidden="true">
      <span className="blob b1" />
      <span className="blob b2" />
      <span className="blob b3" />
    </div>
  )
}
