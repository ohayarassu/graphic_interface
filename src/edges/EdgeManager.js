/**
 * EdgeManager — owns the edge registry and their SVG elements.
 *
 * Responsibilities:
 *   - CRUD: create / delete edges
 *   - Render: build and update SVG paths using the Router
 *   - State: selection flag
 *
 * Emits via bus:
 *   'edge:created' → Edge
 *   'edge:deleted' → { id }
 */
import { Edge, EDGE_STYLE } from './Edge.js';
import { routeOrthogonal, pointsToPath } from './Router.js';

const NS  = 'http://www.w3.org/2000/svg';
const svg = tag => document.createElementNS(NS, tag);

export class EdgeManager {
  constructor(layerEl, nodeManager, bus) {
    this.layer = layerEl;         // <g id="edges-layer">
    this.nodes = nodeManager;
    this.bus   = bus;
    this.edges = new Map();       // id → Edge
  }

  // ── CRUD ──────────────────────────────────────────────────────────────

  create({ sourceId, sourceAnchor, targetId, targetAnchor, label = '', style = EDGE_STYLE.SOLID } = {}) {
    if (!sourceId || !targetId || sourceId === targetId) return null;

    const edge = new Edge({ sourceId, sourceAnchor, targetId, targetAnchor, label, style });
    this.edges.set(edge.id, edge);
    edge.el = this._buildEl(edge);
    this.layer.appendChild(edge.el);
    this._refreshPath(edge);

    this.bus.emit('edge:created', edge);
    return edge;
  }

  delete(id) {
    const edge = this.edges.get(id);
    if (!edge) return;
    edge.el?.remove();
    this.edges.delete(id);
    this.bus.emit('edge:deleted', { id });
  }

  /** Recompute paths for all edges connected to a given node (call on node move). */
  refreshForNode(nodeId) {
    this.edges.forEach(edge => {
      if (edge.sourceId === nodeId || edge.targetId === nodeId) {
        this._refreshPath(edge);
      }
    });
  }

  // ── Selection ─────────────────────────────────────────────────────────

  setSelected(id, on) {
    const edge = this.edges.get(id);
    if (!edge) return;
    edge.selected = on;
    edge.el?.classList.toggle('selected', on);
  }

  clearSelection() {
    this.edges.forEach(e => this.setSelected(e.id, false));
  }

  // ── Queries ───────────────────────────────────────────────────────────

  get(id)      { return this.edges.get(id); }
  getAll()     { return [...this.edges.values()]; }
  selected()   { return this.getAll().filter(e => e.selected); }

  /** All edges touching a node (by id). */
  connectedTo(nodeId) {
    return this.getAll().filter(e => e.sourceId === nodeId || e.targetId === nodeId);
  }

  // ── SVG construction ──────────────────────────────────────────────────

  _buildEl(edge) {
    const g = svg('g');
    g.setAttribute('class', 'edge');
    g.setAttribute('data-id', edge.id);

    // Wide transparent hit area — easier to click thin lines
    const hitbox = svg('path');
    hitbox.setAttribute('class', 'edge-hitbox');
    hitbox.setAttribute('data-edge-id', edge.id);

    const path = svg('path');
    path.setAttribute('class', 'edge-path');
    if (edge.style === EDGE_STYLE.DASHED) {
      path.setAttribute('stroke-dasharray', '7 4');
    }

    const label = svg('text');
    label.setAttribute('class', 'edge-label');
    label.textContent = edge.label;

    g.appendChild(hitbox);
    g.appendChild(path);
    g.appendChild(label);
    return g;
  }

  _refreshPath(edge) {
    const src = this.nodes.get(edge.sourceId);
    const dst = this.nodes.get(edge.targetId);
    if (!src || !dst) return;

    const srcAnchor = src.anchors()[edge.sourceAnchor];
    const dstAnchor = dst.anchors()[edge.targetAnchor];
    if (!srcAnchor || !dstAnchor) return;

    const pts = routeOrthogonal(srcAnchor, dstAnchor);
    const d   = pointsToPath(pts);

    const pathEl   = edge.el.querySelector('.edge-path');
    const hitboxEl = edge.el.querySelector('.edge-hitbox');
    pathEl?.setAttribute('d', d);
    hitboxEl?.setAttribute('d', d);

    // Place label near the visual midpoint of the path
    if (edge.label) {
      const mid = pts[Math.floor(pts.length / 2)];
      const labelEl = edge.el.querySelector('.edge-label');
      labelEl?.setAttribute('x', mid.x);
      labelEl?.setAttribute('y', mid.y - 9);
    }
  }
}
