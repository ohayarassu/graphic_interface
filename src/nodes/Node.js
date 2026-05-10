/**
 * Node — pure data model. No DOM references here.
 *
 * Extensibility hooks already present:
 *   - `meta` bag for future fields (collapsed, color, icon…)
 *   - `toJSON` / `fromJSON` for serialization
 */

export const NODE_TYPE = /** @type {const} */ ({
  RECT:    'rect',
  DIAMOND: 'diamond',
});

export const SIDE = /** @type {const} */ ({
  TOP:    'top',
  BOTTOM: 'bottom',
  LEFT:   'left',
  RIGHT:  'right',
});

let _seq = 0;
const uid = () => `n${++_seq}`;

export class Node {
  constructor({
    id     = uid(),
    type   = NODE_TYPE.RECT,
    x      = 0,
    y      = 0,
    width  = 140,
    height = 60,
    label  = 'Node',
    meta   = {},
  } = {}) {
    this.id     = id;
    this.type   = type;
    this.x      = x;
    this.y      = y;
    this.width  = width;
    this.height = height;
    this.label  = label;
    this.meta   = meta;   // open bag for extensions

    // Runtime UI state (not serialized)
    this.selected = false;
    this.el       = null;  // SVG <g> element managed by NodeManager
  }

  /**
   * Returns world-coordinate anchor positions keyed by SIDE.
   * For both RECT and DIAMOND the four anchor points land on the
   * midpoints of the bounding box sides (which also happen to be
   * the four vertices of the diamond shape).
   */
  anchors() {
    const { x, y, width: w, height: h } = this;
    return {
      [SIDE.TOP]:    { x: x + w / 2, y,       side: SIDE.TOP    },
      [SIDE.BOTTOM]: { x: x + w / 2, y: y + h, side: SIDE.BOTTOM },
      [SIDE.LEFT]:   { x,            y: y + h / 2, side: SIDE.LEFT  },
      [SIDE.RIGHT]:  { x: x + w,     y: y + h / 2, side: SIDE.RIGHT },
    };
  }

  /** Pick the anchor side that faces a given world point. */
  bestSideToward(wx, wy) {
    const cx = this.x + this.width  / 2;
    const cy = this.y + this.height / 2;
    const dx = wx - cx;
    const dy = wy - cy;
    if (Math.abs(dx) >= Math.abs(dy)) {
      return dx >= 0 ? SIDE.RIGHT : SIDE.LEFT;
    }
    return dy >= 0 ? SIDE.BOTTOM : SIDE.TOP;
  }

  toJSON() {
    const { id, type, x, y, width, height, label, meta } = this;
    return { id, type, x, y, width, height, label, meta };
  }

  static fromJSON(data) {
    return new Node(data);
  }
}
