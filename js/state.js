/* ═════════ FRONTIER — document state, history, viewport ═════════ */

export const uid = () => Math.random().toString(36).slice(2, 9);

export function emptyLevel(name = "Untitled Level") {
  return {
    format: "frontier-level/1",
    name,
    world: { width: 2400, height: 2400, background: "#6abe30" },
    terrain: [],   // { id, type, points:[{x,y}], width, opacity }
    splines: [],   // { id, name, style, points:[{x,y}], width, closed }
    props: [],     // { id, type, x, y, rotation, scale, flip, opacity, name }
    zones: [],     // { id, name, shape, x, y, w, h, r, color, note }
    labels: [],    // { id, text, x, y, size, color, bg }
    notes: [],     // { id, x, y, title, body }
    layers: { terrain: true, splines: true, props: true, zones: true, labels: true, notes: true },
  };
}

class Store {
  constructor() {
    this.level = emptyLevel();
    this.tool = "select";
    this.selection = null; // { kind: 'prop'|'spline'|'zone'|'label'|'note'|'terrain', id }
    this.view = { x: 0, y: 0, scale: 1 }; // world→screen: screen = world*scale + view
    this.showGrid = true;
    this.snap = false;
    this.brush = { terrainType: "dirt", size: 90, opacity: 0.9 };
    this.splineOpts = { style: "dirt-road", width: 56, closed: false };
    this.activeProp = "round-tree";
    this.zoneOpts = { shape: "rect", color: "#a3e635" };
    this.labelOpts = { size: 28, color: "#ffffff", bg: "#0b0d10cc" };
    this._history = [];
    this._future = [];
    this._listeners = new Set();
    this._dirty = false;
  }

  on(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); }
  emit(evt = "change") { this._listeners.forEach((fn) => fn(evt, this)); }

  /* ── history (snapshot based — levels are small, this is robust) ── */
  snapshot() { return JSON.stringify(this.level); }
  pushHistory() {
    this._history.push(this.snapshot());
    if (this._history.length > 80) this._history.shift();
    this._future = [];
    this.emit("history");
  }
  undo() {
    if (!this._history.length) return false;
    this._future.push(this.snapshot());
    this.level = JSON.parse(this._history.pop());
    this.selection = null;
    this.markDirty();
    this.emit("change");
    return true;
  }
  redo() {
    if (!this._future.length) return false;
    this._history.push(this.snapshot());
    this.level = JSON.parse(this._future.pop());
    this.selection = null;
    this.markDirty();
    this.emit("change");
    return true;
  }
  canUndo() { return this._history.length > 0; }
  canRedo() { return this._future.length > 0; }

  /* ── mutation helper: call before changing level ── */
  beginEdit() { this.pushHistory(); }
  markDirty() { this._dirty = true; this.emit("dirty"); }
  isDirty() { return this._dirty; }
  markClean() { this._dirty = false; this.emit("dirty"); }

  /* ── lookups ── */
  find(kind, id) {
    const arr = this.level[kind];
    return Array.isArray(arr) ? arr.find((o) => o.id === id) : null;
  }
  selectedObject() {
    if (!this.selection) return null;
    return this.find(this.selection.kind, this.selection.id);
  }
  select(kind, id) {
    this.selection = kind ? { kind, id } : null;
    this.emit("selection");
  }

  /* ── viewport math ── */
  screenToWorld(sx, sy) {
    return { x: (sx - this.view.x) / this.view.scale, y: (sy - this.view.y) / this.view.scale };
  }
  worldToScreen(wx, wy) {
    return { x: wx * this.view.scale + this.view.x, y: wy * this.view.scale + this.view.y };
  }
  setZoom(scale, cx, cy) {
    const s = Math.min(4, Math.max(0.08, scale));
    const w = this.screenToWorld(cx, cy);
    this.view.scale = s;
    this.view.x = cx - w.x * s;
    this.view.y = cy - w.y * s;
    this.emit("view");
  }
  fitView(vw, vh) {
    const { width: W, height: H } = this.level.world;
    const s = Math.min(vw / W, vh / H) * 0.92;
    this.view.scale = s;
    this.view.x = (vw - W * s) / 2;
    this.view.y = (vh - H * s) / 2;
    this.emit("view");
  }
  snapPoint(p, step = 20) {
    if (!this.snap) return p;
    return { x: Math.round(p.x / step) * step, y: Math.round(p.y / step) * step };
  }
}

export const store = new Store();
