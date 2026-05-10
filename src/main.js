/**
 * main.js — Bootstrap: wires all subsystems together.
 *
 * Dependency graph (no circular imports):
 *
 *   EventBus  ←  everything emits/listens
 *   Viewport  ←  InteractionSystem (for toWorld/pan/zoom)
 *   Node      ←  NodeManager
 *   Edge      ←  EdgeManager
 *   Router    ←  EdgeManager
 *   NodeManager  ←  EdgeManager (reads node anchors)
 *   NodeManager + EdgeManager + Viewport  ←  InteractionSystem
 */

import { EventBus }          from './core/EventBus.js';
import { Viewport }          from './core/Viewport.js';
import { NodeManager }       from './nodes/NodeManager.js';
import { NODE_TYPE }         from './nodes/Node.js';
import { EdgeManager }       from './edges/EdgeManager.js';
import { InteractionSystem } from './interaction/InteractionSystem.js';

// ── LabelEditor ───────────────────────────────────────────────────────────
// Thin class that positions a floating <input> over the selected node.

class LabelEditor {
  constructor(editorEl, inputEl, viewport, nodeManager) {
    this.el      = editorEl;
    this.input   = inputEl;
    this.vp      = viewport;
    this.nodes   = nodeManager;
    this._node   = null;

    inputEl.addEventListener('blur',    () => this.commit());
    inputEl.addEventListener('keydown', e => {
      e.stopPropagation(); // prevent hotkeys from firing while typing
      if (e.key === 'Enter')  { this.commit(); e.preventDefault(); }
      if (e.key === 'Escape') { this.hide();   e.preventDefault(); }
    });
  }

  show(node) {
    this._node = node;

    // Center of node in screen coords (relative to workspace, which is the SVG parent)
    const screen = this.vp.toScreen(node.x + node.width / 2, node.y + node.height / 2);
    this.el.style.left = `${screen.x}px`;
    this.el.style.top  = `${screen.y}px`;
    this.el.classList.remove('hidden');

    this.input.value = node.label;
    this.input.focus();
    this.input.select();
  }

  commit() {
    if (!this._node) return;
    this.nodes.setLabel(this._node.id, this.input.value.trim() || this._node.label);
    this.hide();
  }

  hide() {
    this.el.classList.add('hidden');
    this._node = null;
  }
}

// ── Wiring ────────────────────────────────────────────────────────────────

function init() {
  const bus          = new EventBus();
  const canvas       = document.getElementById('canvas');
  const vpGroup      = document.getElementById('viewport-group');
  const nodesLayer   = document.getElementById('nodes-layer');
  const edgesLayer   = document.getElementById('edges-layer');

  const viewport     = new Viewport(canvas, vpGroup);
  const nodeManager  = new NodeManager(nodesLayer, bus);
  const edgeManager  = new EdgeManager(edgesLayer, nodeManager, bus);

  const labelEditorEl = document.getElementById('label-editor');
  const labelInputEl  = document.getElementById('label-input');
  const labelEditor   = new LabelEditor(labelEditorEl, labelInputEl, viewport, nodeManager);

  const interaction = new InteractionSystem({
    canvas,
    viewportGroup: vpGroup,
    viewport,
    nodeManager,
    edgeManager,
    labelEditor,
    bus,
  });

  // ── Toolbar ──────────────────────────────────────────────────────────

  document.getElementById('btn-add-rect').addEventListener('click', () => {
    const c = viewport.center;
    nodeManager.create({ type: NODE_TYPE.RECT, x: c.x - 70, y: c.y - 30, label: 'Process' });
  });

  document.getElementById('btn-add-diamond').addEventListener('click', () => {
    const c = viewport.center;
    nodeManager.create({ type: NODE_TYPE.DIAMOND, x: c.x - 80, y: c.y - 40,
                         width: 160, height: 80, label: 'Decision?' });
  });

  document.getElementById('btn-delete').addEventListener('click', () => {
    interaction.deleteSelected();
  });

  document.getElementById('btn-reset-view').addEventListener('click', () => {
    viewport.reset();
  });

  // ── Seed diagram ─────────────────────────────────────────────────────
  // A minimal example so the canvas isn't empty on load.

  const nStart  = nodeManager.create({ x: 260, y: 80,  label: 'Start',      width: 140, height: 56 });
  const nDecide = nodeManager.create({ type: NODE_TYPE.DIAMOND, x: 220, y: 210, width: 220, height: 90, label: 'Condition?' });
  const nYes    = nodeManager.create({ x: 120, y: 390, label: 'Handle A',   width: 140, height: 56 });
  const nNo     = nodeManager.create({ x: 420, y: 390, label: 'Handle B',   width: 140, height: 56 });
  const nEnd    = nodeManager.create({ x: 260, y: 540, label: 'End',        width: 140, height: 56 });

  edgeManager.create({ sourceId: nStart.id,  sourceAnchor: 'bottom', targetId: nDecide.id, targetAnchor: 'top' });
  edgeManager.create({ sourceId: nDecide.id, sourceAnchor: 'left',   targetId: nYes.id,    targetAnchor: 'top',   label: 'yes' });
  edgeManager.create({ sourceId: nDecide.id, sourceAnchor: 'right',  targetId: nNo.id,     targetAnchor: 'top',   label: 'no'  });
  edgeManager.create({ sourceId: nYes.id,    sourceAnchor: 'bottom', targetId: nEnd.id,    targetAnchor: 'left'  });
  edgeManager.create({ sourceId: nNo.id,     sourceAnchor: 'bottom', targetId: nEnd.id,    targetAnchor: 'right' });
}

document.addEventListener('DOMContentLoaded', init);
