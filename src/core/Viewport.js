/**
 * Viewport — owns pan (x, y) and zoom (scale) state.
 *
 * All content lives in `viewportGroup` which receives
 *   transform="translate(x,y) scale(s)"
 * so every subsystem works in world coordinates and the
 * viewport maps world ↔ screen transparently.
 */
export class Viewport {
  static MIN_SCALE = 0.1;
  static MAX_SCALE = 6;

  constructor(svgEl, viewportGroupEl) {
    this.svg   = svgEl;
    this.group = viewportGroupEl;
    this.x     = 0;
    this.y     = 0;
    this.scale = 1;
  }

  /** Screen/client coords → world coords. */
  toWorld(clientX, clientY) {
    const r = this.svg.getBoundingClientRect();
    return {
      x: (clientX - r.left - this.x) / this.scale,
      y: (clientY - r.top  - this.y) / this.scale,
    };
  }

  /** World coords → coords relative to the SVG element's top-left. */
  toScreen(wx, wy) {
    return {
      x: wx * this.scale + this.x,
      y: wy * this.scale + this.y,
    };
  }

  pan(dx, dy) {
    this.x += dx;
    this.y += dy;
    this._commit();
  }

  /** Zoom toward a screen point (clientX/Y). */
  zoom(deltaY, clientX, clientY) {
    const factor = deltaY < 0 ? 1.12 : 1 / 1.12;
    const next   = Math.min(Viewport.MAX_SCALE,
                   Math.max(Viewport.MIN_SCALE, this.scale * factor));
    if (next === this.scale) return;

    const world = this.toWorld(clientX, clientY);
    this.scale  = next;
    const r     = this.svg.getBoundingClientRect();
    this.x      = (clientX - r.left) - world.x * this.scale;
    this.y      = (clientY - r.top)  - world.y * this.scale;
    this._commit();
  }

  reset() {
    this.x = 0; this.y = 0; this.scale = 1;
    this._commit();
  }

  /** Center of visible area in world coordinates. */
  get center() {
    const r = this.svg.getBoundingClientRect();
    return this.toWorld(r.left + r.width / 2, r.top + r.height / 2);
  }

  _commit() {
    this.group.setAttribute('transform',
      `translate(${this.x},${this.y}) scale(${this.scale})`);
  }
}
