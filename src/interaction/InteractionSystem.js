/**
 * InteractionSystem — the single place that owns all mouse/keyboard input.
 *
 * State machine:
 *   IDLE           → default, no gesture active
 *   PANNING        → middle-mouse or Space+drag
 *   DRAGGING_NODE  → left-drag on a node body
 *   CONNECTING     → left-drag from an anchor point
 *
 * The system only talks to NodeManager and EdgeManager through their
 * public APIs and the EventBus. It never touches SVG elements directly
 * except to create/destroy the transient pending-edge preview path.
 */

const STATE = Object.freeze({
  IDLE:          'idle',
  PANNING:       'panning',
  DRAGGING_NODE: 'dragging_node',
  CONNECTING:    'connecting',
});

const NS  = 'http://www.w3.org/2000/svg';
const svgEl = tag => document.createElementNS(NS, tag);

export class InteractionSystem {
  constructor({ canvas, viewportGroup, viewport, nodeManager, edgeManager, labelEditor, bus }) {
    this.canvas        = canvas;
    this.vpGroup       = viewportGroup;
    this.viewport      = viewport;
    this.nodes         = nodeManager;
    this.edges         = edgeManager;
    this.labelEditor   = labelEditor;
    this.bus           = bus;

    this._state        = STATE.IDLE;
    this._drag         = null;   // pan / node-drag state
    this._conn         = null;   // connection-in-progress state
    this._pendingPath  = null;   // transient SVG path element
    this._spaceDown    = false;

    this._init();
  }

  // ── Setup ─────────────────────────────────────────────────────────────

  _init() {
    const c = this.canvas;

    c.addEventListener('mousedown',   this._onDown.bind(this));
    c.addEventListener('mousemove',   this._onMove.bind(this));
    c.addEventListener('mouseup',     this._onUp.bind(this));
    c.addEventListener('mouseleave',  this._onLeave.bind(this));
    c.addEventListener('wheel',       this._onWheel.bind(this), { passive: false });
    c.addEventListener('dblclick',    this._onDblClick.bind(this));
    c.addEventListener('contextmenu', e => e.preventDefault());

    window.addEventListener('keydown', this._onKeyDown.bind(this));
    window.addEventListener('keyup',   this._onKeyUp.bind(this));

    // Keep edges in sync whenever a node moves
    this.bus.on('node:moved', node => this.edges.refreshForNode(node.id));
  }

  // ── Public helpers (called by toolbar buttons) ─────────────────────────

  deleteSelected() {
    // Collect ids first to avoid mutating while iterating
    const nodeIds = this.nodes.selected().map(n => n.id);
    const edgeIds = this.edges.selected().map(e => e.id);

    nodeIds.forEach(id => {
      // Remove edges that reference the deleted node
      this.edges.connectedTo(id).forEach(e => this.edges.delete(e.id));
      this.nodes.delete(id);
    });
    edgeIds.forEach(id => this.edges.delete(id));
  }

  // ── Mouse handlers ────────────────────────────────────────────────────

  _onDown(e) {
    // Middle mouse or Space+left → pan
    if (e.button === 1 || (e.button === 0 && this._spaceDown)) {
      this._beginPan(e); return;
    }
    if (e.button !== 0) return;

    // Priority: anchor > node body > edge hitbox > canvas
    const anchor = e.target.closest('.anchor-point');
    if (anchor) { this._beginConnect(e, anchor); return; }

    const nodeEl = e.target.closest('.node');
    if (nodeEl) { this._beginDragNode(e, nodeEl); return; }

    const edgeHit = e.target.closest('.edge-hitbox');
    if (edgeHit) { this._selectEdge(edgeHit.dataset.edgeId); return; }

    // Click on empty canvas — deselect everything
    this.nodes.clearSelection();
    this.edges.clearSelection();
    this.labelEditor.hide();
  }

  _onMove(e) {
    switch (this._state) {
      case STATE.PANNING:       this._doPan(e);     break;
      case STATE.DRAGGING_NODE: this._doDragNode(e); break;
      case STATE.CONNECTING:    this._doConnect(e); break;
    }
  }

  _onUp(e) {
    if (e.button !== 0 && e.button !== 1) return;
    switch (this._state) {
      case STATE.PANNING:       this._endPan();        break;
      case STATE.DRAGGING_NODE: this._endDragNode();   break;
      case STATE.CONNECTING:    this._endConnect(e);   break;
    }
  }

  _onLeave(e) {
    // Cancel connection if mouse leaves the canvas
    if (this._state === STATE.CONNECTING) this._cancelConnect();
  }

  _onWheel(e) {
    e.preventDefault();
    this.viewport.zoom(e.deltaY, e.clientX, e.clientY);
  }

  _onDblClick(e) {
    const nodeEl = e.target.closest('.node');
    if (!nodeEl) return;
    const node = this.nodes.get(nodeEl.dataset.id);
    if (node) this.labelEditor.show(node);
  }

  _onKeyDown(e) {
    if (e.target.matches('input, textarea')) return;

    if (e.code === 'Space') {
      this._spaceDown = true;
      this.canvas.style.cursor = 'grab';
      e.preventDefault();
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      this.deleteSelected();
    }
    if (e.key === 'Escape') {
      if (this._state === STATE.CONNECTING) this._cancelConnect();
      this.labelEditor.hide();
    }
  }

  _onKeyUp(e) {
    if (e.code === 'Space') {
      this._spaceDown = false;
      if (this._state !== STATE.PANNING) this.canvas.style.cursor = '';
    }
  }

  // ── Pan ───────────────────────────────────────────────────────────────

  _beginPan(e) {
    this._setState(STATE.PANNING);
    this._drag = { lastX: e.clientX, lastY: e.clientY };
    this.canvas.classList.add('is-panning');
    e.preventDefault();
  }

  _doPan(e) {
    const dx = e.clientX - this._drag.lastX;
    const dy = e.clientY - this._drag.lastY;
    this._drag.lastX = e.clientX;
    this._drag.lastY = e.clientY;
    this.viewport.pan(dx, dy);
  }

  _endPan() {
    this._setState(STATE.IDLE);
    this._drag = null;
    this.canvas.classList.remove('is-panning');
    this.canvas.style.cursor = this._spaceDown ? 'grab' : '';
  }

  // ── Node drag ─────────────────────────────────────────────────────────

  _beginDragNode(e, nodeEl) {
    const node = this.nodes.get(nodeEl.dataset.id);
    if (!node) return;

    this.nodes.clearSelection();
    this.edges.clearSelection();
    this.nodes.setSelected(node.id, true);

    const world = this.viewport.toWorld(e.clientX, e.clientY);
    this._setState(STATE.DRAGGING_NODE);
    this._drag = {
      node,
      originWorld: world,
      originNode:  { x: node.x, y: node.y },
    };
    e.preventDefault();
  }

  _doDragNode(e) {
    const world = this.viewport.toWorld(e.clientX, e.clientY);
    const { node, originWorld, originNode } = this._drag;
    this.nodes.move(
      node.id,
      originNode.x + world.x - originWorld.x,
      originNode.y + world.y - originWorld.y,
    );
  }

  _endDragNode() {
    this._setState(STATE.IDLE);
    this._drag = null;
  }

  // ── Connect ───────────────────────────────────────────────────────────

  _beginConnect(e, anchorEl) {
    const nodeId = anchorEl.dataset.nodeId;
    const side   = anchorEl.dataset.side;
    const node   = this.nodes.get(nodeId);
    if (!node) return;

    const anchor = node.anchors()[side];
    this._setState(STATE.CONNECTING);
    this._conn = { node, side, anchor };

    // Mark source node so its anchors stay visible
    node.el?.classList.add('connecting-source');

    // Transient dashed preview path (lives in viewport-group → world coords)
    this._pendingPath = svgEl('path');
    this._pendingPath.setAttribute('class', 'pending-edge');
    this.vpGroup.appendChild(this._pendingPath);

    this.canvas.classList.add('is-connecting');
    e.preventDefault();
  }

  _doConnect(e) {
    if (!this._pendingPath || !this._conn) return;
    const world = this.viewport.toWorld(e.clientX, e.clientY);
    const { anchor } = this._conn;
    const d = `M ${anchor.x},${anchor.y} L ${world.x},${world.y}`;
    this._pendingPath.setAttribute('d', d);
  }

  _endConnect(e) {
    this._removePendingPath();
    this.canvas.classList.remove('is-connecting');

    const { node: srcNode, side: srcSide } = this._conn;
    srcNode.el?.classList.remove('connecting-source');

    // Check if we landed on an anchor of another node
    const anchorEl = e.target.closest('.anchor-point');
    if (anchorEl) {
      const dstId   = anchorEl.dataset.nodeId;
      const dstSide = anchorEl.dataset.side;
      if (dstId !== srcNode.id) {
        this.edges.create({
          sourceId:     srcNode.id,
          sourceAnchor: srcSide,
          targetId:     dstId,
          targetAnchor: dstSide,
        });
      }
    } else {
      // Landed on a node body — pick best anchor automatically
      const nodeEl = e.target.closest('.node');
      if (nodeEl) {
        const dstNode = this.nodes.get(nodeEl.dataset.id);
        if (dstNode && dstNode.id !== srcNode.id) {
          const srcAnchor = srcNode.anchors()[srcSide];
          const dstSide   = dstNode.bestSideToward(srcAnchor.x, srcAnchor.y);
          this.edges.create({
            sourceId:     srcNode.id,
            sourceAnchor: srcSide,
            targetId:     dstNode.id,
            targetAnchor: dstSide,
          });
        }
      }
    }

    this._setState(STATE.IDLE);
    this._conn = null;
  }

  _cancelConnect() {
    this._removePendingPath();
    this.canvas.classList.remove('is-connecting');
    this._conn?.node.el?.classList.remove('connecting-source');
    this._setState(STATE.IDLE);
    this._conn = null;
  }

  _removePendingPath() {
    this._pendingPath?.remove();
    this._pendingPath = null;
  }

  // ── Edge selection ────────────────────────────────────────────────────

  _selectEdge(id) {
    this.nodes.clearSelection();
    this.edges.clearSelection();
    this.edges.setSelected(id, true);
  }

  // ── Helpers ───────────────────────────────────────────────────────────

  _setState(s) { this._state = s; }
}
