/**
 * Router — orthogonal (right-angle) edge path generator.
 *
 * Given two anchor descriptors { x, y, side }, produces an ordered
 * array of waypoints that form a clean right-angle polyline.
 *
 * Algorithm overview:
 *   1. Extend both endpoints by STUB px along their exit directions.
 *   2. Route between the two stubs with one or two mid-segments,
 *      choosing horizontal vs vertical pivots based on the side pair.
 *   3. Return the full point array (start → ... → end).
 *
 * Limitations of this simple router (improvements for later):
 *   - No obstacle avoidance.
 *   - No segment merging (may produce zero-length segments).
 */

const STUB = 22; // world-unit gap from the node surface before turning

/** Produce a point STUB units away from (x,y) in `side` direction. */
function stubPt(x, y, side) {
  switch (side) {
    case 'right':  return { x: x + STUB, y };
    case 'left':   return { x: x - STUB, y };
    case 'bottom': return { x, y: y + STUB };
    case 'top':    return { x, y: y - STUB };
  }
}

/**
 * Build the middle waypoints between two stub points sp→tp,
 * given source side `ss` and target side `ts`.
 *
 * All four cases (H→H, H→V, V→H, V→V) produce at most 2 mid-segments.
 */
function midPoints(sp, tp, ss, ts) {
  const isH = s => s === 'left' || s === 'right';
  const isV = s => s === 'top'  || s === 'bottom';

  if (isH(ss) && isH(ts)) {
    // Both horizontal exits: bridge via a vertical mid-column
    const mx = (sp.x + tp.x) / 2;
    return [{ x: mx, y: sp.y }, { x: mx, y: tp.y }];
  }

  if (isV(ss) && isV(ts)) {
    // Both vertical exits: bridge via a horizontal mid-row
    const my = (sp.y + tp.y) / 2;
    return [{ x: sp.x, y: my }, { x: tp.x, y: my }];
  }

  if (isH(ss) && isV(ts)) {
    // Source exits horizontally, target enters vertically
    // Corner at (tp.x, sp.y)
    return [{ x: tp.x, y: sp.y }];
  }

  // isV(ss) && isH(ts)
  // Source exits vertically, target enters horizontally
  // Corner at (sp.x, tp.y)
  return [{ x: sp.x, y: tp.y }];
}

/**
 * Main entry — returns an array of { x, y } world-coordinate waypoints.
 * The caller converts these to an SVG path "d" string via pointsToPath().
 *
 * @param {{ x: number, y: number, side: string }} src
 * @param {{ x: number, y: number, side: string }} dst
 * @returns {{ x: number, y: number }[]}
 */
export function routeOrthogonal(src, dst) {
  const sp  = stubPt(src.x, src.y, src.side);
  const tp  = stubPt(dst.x, dst.y, dst.side);
  const mid = midPoints(sp, tp, src.side, dst.side);

  return [
    { x: src.x, y: src.y },
    sp,
    ...mid,
    tp,
    { x: dst.x, y: dst.y },
  ];
}

/** Convert waypoint array to an SVG path `d` attribute string. */
export function pointsToPath(pts) {
  return pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');
}
