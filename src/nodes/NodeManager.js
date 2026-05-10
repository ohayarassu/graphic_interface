/**
 * NodeManager — owns the node registry and their SVG elements.
 *
 * Responsibilities:
 *   - CRUD: create / delete nodes
 *   - Render: build and update SVG markup
 *   - State: selection flag
 *
 * Emits via bus:
 *   'node:created'  → Node
 *   'node:moved'    → Node
 *   'node:deleted'  → { id }
 */
import { Node, NODE_TYPE, SIDE } from './Node.js';

const NS  = 'http://www.w3.org/2000/svg';
const svg = tag => document.createElementNS(NS, tag);

export class NodeManager {
  constructor(layerEl, bus) {
    this.layer = layerEl;   // <g id="nodes-layer">
    this.bus   = bus;
    this.nodes = new Map(); // id → Node
  }

  // ── CRUD ──────────────────────────────────────────────────────────────

  create(opts = {}) {
    const node = new Node(opts);
    this.nodes.set(node.id, node);
    node.el = this._buildEl(node);
    this.layer.appendChild(node.el);
    this.bus.emit('node:created', node);
    return node;
  }

  delete(id) {
    const node = this.nodes.get(id);
    if (!node) return;
    node.el?.remove();
    this.nodes.delete(id);
    this.bus.emit('node:deleted', { id });
  }

  move(id, x, y) {
    const node = this.nodes.get(id);
    if (!node) return;
    node.x = x;
    node.y = y;
    node.el?.setAttribute('transform', `translate(${x},${y})`);
    this.bus.emit('node:moved', node);
  }

  setLabel(id, label) {
    const node = this.nodes.get(id);
    if (!node) return;
    node.label = label;
    const t = node.el?.querySelector('.node-label');
    if (t) t.textContent = label;
  }

  // ── Selection ─────────────────────────────────────────────────────────

  setSelected(id, on) {
    const node = this.nodes.get(id);
    if (!node) return;
    node.selected = on;
    node.el?.classList.toggle('selected', on);
  }

  clearSelection() {
    this.nodes.forEach(n => this.setSelected(n.id, false));
  }

  // ── Queries ───────────────────────────────────────────────────────────

  get(id)   { return this.nodes.get(id); }
  getAll()  { return [...this.nodes.values()]; }
  selected(){ return this.getAll().filter(n => n.selected); }

  // ── SVG construction ──────────────────────────────────────────────────

  _buildEl(node) {
    const g = svg('g');
    g.setAttribute('class', 'node');
    g.setAttribute('data-id', node.id);
    g.setAttribute('transform', `translate(${node.x},${node.y})`);

    g.appendChild(this._shape(node));
    g.appendChild(this._label(node));
    this._anchors(node).forEach(a => g.appendChild(a));

    return g;
  }

  _shape(node) {
    const { width: w, height: h, type } = node;

    if (type === NODE_TYPE.DIAMOND) {
      const p = svg('polygon');
      // vertices at the midpoints of the bounding box — same coords as anchors
      p.setAttribute('points', `${w/2},0 ${w},${h/2} ${w/2},${h} 0,${h/2}`);
      p.setAttribute('class', 'node-shape');
      return p;
    }

    const r = svg('rect');
    r.setAttribute('width',  w);
    r.setAttribute('height', h);
    r.setAttribute('rx',     5);
    r.setAttribute('class',  'node-shape');
    return r;
  }

  _label(node) {
    const t = svg('text');
    t.setAttribute('x',     node.width  / 2);
    t.setAttribute('y',     node.height / 2);
    t.setAttribute('class', 'node-label');
    t.textContent = node.label;
    return t;
  }

  _anchors(node) {
    const { width: w, height: h, id } = node;
    return [
      { side: SIDE.TOP,    cx: w/2, cy: 0   },
      { side: SIDE.BOTTOM, cx: w/2, cy: h   },
      { side: SIDE.LEFT,   cx: 0,   cy: h/2 },
      { side: SIDE.RIGHT,  cx: w,   cy: h/2 },
    ].map(({ side, cx, cy }) => {
      const c = svg('circle');
      c.setAttribute('cx',           cx);
      c.setAttribute('cy',           cy);
      c.setAttribute('r',            5);
      c.setAttribute('class',        'anchor-point');
      c.setAttribute('data-side',    side);
      c.setAttribute('data-node-id', id);
      return c;
    });
  }
}
