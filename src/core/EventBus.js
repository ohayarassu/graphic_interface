/**
 * EventBus — minimal pub/sub for decoupled communication between subsystems.
 * Subsystems never import each other directly; they talk through the bus.
 */
export class EventBus {
  constructor() {
    this._map = {}; // event → [fn, ...]
  }

  /** Subscribe. Returns an unsubscribe function. */
  on(event, fn) {
    (this._map[event] ??= []).push(fn);
    return () => this.off(event, fn);
  }

  off(event, fn) {
    this._map[event] = (this._map[event] ?? []).filter(f => f !== fn);
  }

  emit(event, data) {
    (this._map[event] ?? []).slice().forEach(fn => fn(data));
  }
}
