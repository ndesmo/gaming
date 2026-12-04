/**
 * Puzzle logic for light and shadow, computed geometrically on the ground plane rather than read
 * from rendered shadow maps (design/directions.md, risk of direction A). The renderer draws the
 * same shadow; this decides what it covers, identically on every machine and quality setting.
 */
export interface P2 { x: number; z: number }

/**
 * Whether a ground disc (centre q, radius qr) lies wholly inside the shadow that a vertical
 * cylinder (centre s, radius sr, taller than the light) casts from a point light at l.
 *
 * Seen from above, the shadow of a cylinder taller than the light is the wedge behind it, bounded
 * by the two tangent lines from l. The disc is covered if it is behind the cylinder and its centre
 * is at least qr inside both tangent lines.
 */
export function discInCylinderShadow(l: P2, s: P2, sr: number, q: P2, qr: number): boolean {
  const ls = { x: s.x - l.x, z: s.z - l.z };
  const dS = Math.hypot(ls.x, ls.z);
  if (dS <= sr) return false;                      // light inside the stone: no meaningful shadow
  const ux = ls.x / dS, uz = ls.z / dS;            // unit direction light -> stone
  const lq = { x: q.x - l.x, z: q.z - l.z };
  const along = lq.x * ux + lq.z * uz;             // distance along the axis
  if (along - qr < dS) return false;               // not wholly behind the stone
  const across = Math.abs(lq.x * uz - lq.z * ux);  // distance from the axis
  const halfAngle = Math.asin(sr / dS);
  // Distance from the centre to the nearer tangent line, which must be at least qr.
  const angleToCentre = Math.atan2(across, along);
  const marginDist = Math.sin(halfAngle - angleToCentre) * Math.hypot(lq.x, lq.z);
  return angleToCentre < halfAngle && marginDist >= qr;
}
