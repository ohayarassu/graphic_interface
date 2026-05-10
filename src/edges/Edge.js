/**
 * Edge — pure data model for a directed connection between two node anchors.
 *
 * Designed so serialization is trivial: just call toJSON().
 */

export const EDGE_STYLE = /** @type {const} */ ({
  SOLID:  'solid',
  DASHED: 'dashed',
});

let _seq = 0;
const uid = () => `e${++_seq}`;

export class Edge {
  constructor({
    id           = uid(),
    sourceId,
    sourceAnchor,  // SIDE constant
    targetId,
    targetAnchor,  // SIDE constant
    label  = '',
    style  = EDGE_STYLE.SOLID,
  } = {}) {
    this.id           = id;
    this.sourceId     = sourceId;
    this.sourceAnchor = sourceAnchor;
    this.targetId     = targetId;
    this.targetAnchor = targetAnchor;
    this.label        = label;
    this.style        = style;

    // Runtime UI state (not serialized)
    this.selected = false;
    this.el       = null; // SVG <g> managed by EdgeManager
  }

  toJSON() {
    const { id, sourceId, sourceAnchor, targetId, targetAnchor, label, style } = this;
    return { id, sourceId, sourceAnchor, targetId, targetAnchor, label, style };
  }

  static fromJSON(data) { return new Edge(data); }
}
