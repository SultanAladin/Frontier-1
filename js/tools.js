/* ═════════ FRONTIER — editor tools & pointer interaction ═════════ */
import { store, uid } from "./state.js";
import { propById } from "./props.js";

const TOOL_HINTS = {
  select: "Click to select · drag to move · Delete removes · R rotates props",
  pan: "Drag to pan · scroll to zoom",
  terrain: "Drag to paint ground · adjust brush in the options bar",
  spline: "Click to add points · double-click or Enter to finish · Esc cancels",
  prop: "Click to place · drag to position · R rotates · [ ] scales",
  zone: "Drag to draw a zone · name it in the Inspector",
  label: "Click to drop a label · edit its text in the Inspector",
  note: "Click to drop a note pin · explain what it does & how to build it",
  eraser: "Click or drag over objects to delete them",
};

export class Editor {
  constructor(renderer, ui) {
    this.renderer = renderer;
    this.ui = ui;
    this.world = document.getElementById("world");
    this.drag = null;        // active drag state
    this.splineDraft = null; // { points, preview, style, width, closed }
    this.spaceDown = false;
    this.bind();
  }

  bind() {
    const w = this.world;
    w.addEventListener("pointerdown", (e) => this.onDown(e));
    w.addEventListener("pointermove", (e) => this.onMove(e));
    w.addEventListener("pointerup", (e) => this.onUp(e));
    w.addEventListener("pointerleave", () => { if (this.drag) this.endDrag(); });
    w.addEventListener("dblclick", (e) => this.onDblClick(e));
    w.addEventListener("wheel", (e) => this.onWheel(e), { passive: false });
    w.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("keydown", (e) => this.onKey(e));
    window.addEventListener("keyup", (e) => { if (e.code === "Space") this.spaceDown = false; });
  }

  toWorld(e) {
    const r = this.world.getBoundingClientRect();
    return store.screenToWorld(e.clientX - r.left, e.clientY - r.top);
  }

  /* ───────────────────────── tool switching ───────────────────────── */
  setTool(tool) {
    this.cancelDraft();
    store.tool = tool;
    this.world.classList.toggle("tool-pan", tool === "pan");
    document.querySelectorAll(".tool[data-tool]").forEach((b) => b.classList.toggle("active", b.dataset.tool === tool));
    document.getElementById("viewport-hint").textContent = TOOL_HINTS[tool] || "";
    document.getElementById("status-tool").textContent = tool[0].toUpperCase() + tool.slice(1);
    this.ui.renderToolOptions();
    this.ui.switchTab(tool === "prop" ? "props" : tool === "note" ? "notes" : store.selection ? "inspector" : undefined);
  }

  cancelDraft() {
    this.splineDraft = null;
    this.renderer.draft = null;
    this.renderer.renderOverlay();
  }

  /* ───────────────────────── pointer ───────────────────────── */
  onDown(e) {
    if (e.button === 1 || this.spaceDown || store.tool === "pan") {
      this.drag = { mode: "pan", sx: e.clientX, sy: e.clientY, vx: store.view.x, vy: store.view.y };
      this.world.classList.add("panning");
      this.world.setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0) return;
    const p = store.snapPoint(this.toWorld(e));
    const tool = store.tool;

    if (tool === "spline") return this.splineClick(p, e);
    if (tool === "terrain") {
      store.beginEdit();
      this.drag = { mode: "terrain", stroke: { id: uid(), type: store.brush.terrainType, points: [p], width: store.brush.size, opacity: store.brush.opacity } };
      this.renderer.draft = { kind: "terrain", ...this.drag.stroke };
      this.renderer.renderOverlay();
      return;
    }
    if (tool === "zone") {
      store.beginEdit();
      this.drag = { mode: "zone", start: p, shape: store.zoneOpts.shape, color: store.zoneOpts.color };
      return;
    }
    if (tool === "prop") {
      store.beginEdit();
      const prop = { id: uid(), type: store.activeProp, x: p.x, y: p.y, rotation: 0, scale: 1, flip: false, opacity: 1, name: propById(store.activeProp)?.name || "" };
      store.level.props.push(prop);
      store.select("prop", prop.id);
      this.drag = { mode: "move", kind: "prop", id: prop.id, offset: { x: 0, y: 0 } };
      this.renderer.render();
      this.ui.refreshInspector();
      return;
    }
    if (tool === "label") {
      store.beginEdit();
      const label = { id: uid(), text: "Label", x: p.x, y: p.y, size: store.labelOpts.size, color: store.labelOpts.color, bg: store.labelOpts.bg };
      store.level.labels.push(label);
      store.select("label", label.id);
      this.renderer.render();
      this.ui.refreshInspector();
      this.ui.switchTab("inspector");
      this.ui.focusInspectorField("text");
      return;
    }
    if (tool === "note") {
      store.beginEdit();
      const note = { id: uid(), x: p.x, y: p.y, title: "New note", body: "" };
      store.level.notes.push(note);
      store.select("note", note.id);
      this.renderer.render();
      this.ui.refreshNotes();
      this.ui.openNoteEditor(note.id);
      return;
    }
    if (tool === "eraser") {
      store.beginEdit();
      this.drag = { mode: "erase" };
      this.eraseAt(e);
      return;
    }
    // select tool
    const hit = this.hitTest(e);
    if (hit) {
      store.select(hit.kind, hit.id);
      const obj = store.selectedObject();
      let offset = { x: 0, y: 0 };
      let ptIndex = -1;
      if (hit.kind === "spline" && hit.ptIndex != null) {
        ptIndex = hit.ptIndex;
        offset = { x: obj.points[ptIndex].x - p.x, y: obj.points[ptIndex].y - p.y };
      } else if (hit.kind === "spline") {
        offset = { x: 0, y: 0 };
      } else {
        offset = { x: obj.x - p.x, y: obj.y - p.y };
        if (hit.kind === "zone" && obj.shape === "rect") offset = { x: obj.x - p.x, y: obj.y - p.y };
      }
      store.beginEdit();
      this.drag = { mode: "move", kind: hit.kind, id: hit.id, offset, ptIndex, startObj: JSON.stringify(obj) };
      this.ui.refreshInspector();
    } else {
      store.select(null);
      this.ui.refreshInspector();
    }
    this.renderer.render();
  }

  onMove(e) {
    const p = this.toWorld(e);
    const r = this.world.getBoundingClientRect();
    const pos = document.getElementById("status-pos");
    if (pos) pos.textContent = `x: ${Math.round(p.x)} · y: ${Math.round(p.y)}`;

    if (this.splineDraft) {
      this.splineDraft.preview = store.snapPoint(p);
      const pts = [...this.splineDraft.points, this.splineDraft.preview];
      this.renderer.draft = { kind: "spline", points: pts, style: this.splineDraft.style, width: this.splineDraft.width, closed: this.splineDraft.closed };
      this.renderer.renderOverlay();
    }

    if (!this.drag) return;
    const d = this.drag;

    if (d.mode === "pan") {
      store.view.x = d.vx + (e.clientX - d.sx);
      store.view.y = d.vy + (e.clientY - d.sy);
      this.renderer.applyView();
      this.renderer.renderMinimap();
      return;
    }
    if (d.mode === "terrain") {
      const last = d.stroke.points[d.stroke.points.length - 1];
      if (Math.hypot(p.x - last.x, p.y - last.y) > 4) {
        d.stroke.points.push(p);
        this.renderer.draft = { kind: "terrain", ...d.stroke };
        this.renderer.renderOverlay();
      }
      return;
    }
    if (d.mode === "zone") {
      const x = Math.min(d.start.x, p.x), y = Math.min(d.start.y, p.y);
      const w = Math.abs(p.x - d.start.x), h = Math.abs(p.y - d.start.y);
      if (d.shape === "circle") {
        this.renderer.draft = { kind: "zone", shape: "circle", x: d.start.x, y: d.start.y, r: Math.hypot(w, h), color: d.color };
      } else {
        this.renderer.draft = { kind: "zone", shape: "rect", x, y, w, h, color: d.color };
      }
      this.renderer.renderOverlay();
      return;
    }
    if (d.mode === "erase") { this.eraseAt(e); return; }
    if (d.mode === "move") {
      const obj = store.find(d.kind, d.id);
      if (!obj) return;
      const sp = store.snapPoint(p);
      if (d.kind === "spline") {
        if (d.ptIndex >= 0) {
          obj.points[d.ptIndex] = { x: sp.x + d.offset.x, y: sp.y + d.offset.y };
        } else {
          const dx = sp.x + d.offset.x - (d._last?.x ?? sp.x);
          const dy = sp.y + d.offset.y - (d._last?.y ?? sp.y);
          // move whole spline relative to drag start
          const start = JSON.parse(d.startObj);
          const ox = sp.x + d.offset.x - start.points[0].x;
          const oy = sp.y + d.offset.y - start.points[0].y;
          obj.points = start.points.map((pt) => ({ x: pt.x + ox, y: pt.y + oy }));
          d._last = { x: sp.x, y: sp.y };
        }
      } else if (d.kind === "zone" && obj.shape === "rect") {
        obj.x = sp.x + d.offset.x; obj.y = sp.y + d.offset.y;
      } else if (d.kind === "zone" && obj.shape === "circle") {
        obj.x = sp.x + d.offset.x; obj.y = sp.y + d.offset.y;
      } else {
        obj.x = sp.x + d.offset.x; obj.y = sp.y + d.offset.y;
      }
      this.renderer.render();
      this.ui.refreshInspector(false);
      return;
    }
  }

  onUp(e) {
    if (!this.drag) return;
    const d = this.drag;
    this.drag = null;
    this.world.classList.remove("panning");

    if (d.mode === "terrain") {
      if (d.stroke.points.length > 1) {
        store.level.terrain.push(d.stroke);
        store.markDirty();
      } else {
        store.undo(); // discard single-dot stroke + its history entry
      }
      this.renderer.draft = null;
      this.renderer.render();
      return;
    }
    if (d.mode === "zone") {
      const p = this.toWorld(e);
      let zone = null;
      if (d.shape === "circle") {
        const r = Math.hypot(p.x - d.start.x, p.y - d.start.y);
        if (r > 20) zone = { id: uid(), name: "Zone", shape: "circle", x: d.start.x, y: d.start.y, r, color: d.color, note: "" };
      } else {
        const w = Math.abs(p.x - d.start.x), h = Math.abs(p.y - d.start.y);
        if (w > 20 && h > 20) zone = { id: uid(), name: "Zone", shape: "rect", x: Math.min(d.start.x, p.x), y: Math.min(d.start.y, p.y), w, h, color: d.color, note: "" };
      }
      if (zone) {
        store.level.zones.push(zone);
        store.select("zone", zone.id);
        store.markDirty();
        this.ui.refreshInspector();
        this.ui.switchTab("inspector");
        this.ui.focusInspectorField("name");
      } else {
        store.undo();
      }
      this.renderer.draft = null;
      this.renderer.render();
      return;
    }
    if (d.mode === "move" || d.mode === "erase") {
      store.markDirty();
      this.renderer.render();
      this.ui.refreshCounts();
    }
  }

  endDrag() { this.onUp({}); }

  onWheel(e) {
    e.preventDefault();
    const r = this.world.getBoundingClientRect();
    const cx = e.clientX - r.left, cy = e.clientY - r.top;
    const factor = Math.exp(-e.deltaY * 0.0012);
    store.setZoom(store.view.scale * factor, cx, cy);
    this.renderer.applyView();
    this.renderer.renderMinimap();
    this.ui.updateZoomLabel();
  }

  onDblClick(e) {
    if (store.tool === "spline" && this.splineDraft) this.finishSpline();
  }

  /* ───────────────────────── spline ───────────────────────── */
  splineClick(p, e) {
    if (!this.splineDraft) {
      this.splineDraft = { points: [], preview: p, style: store.splineOpts.style, width: store.splineOpts.width, closed: store.splineOpts.closed };
    }
    const d = this.splineDraft;
    // close loop: click near first point
    if (d.closed && d.points.length > 2) {
      const first = d.points[0];
      if (Math.hypot(p.x - first.x, p.y - first.y) < 24 / store.view.scale + 12) {
        this.finishSpline();
        return;
      }
    }
    d.points.push(p);
    d.preview = p;
    this.renderer.draft = { kind: "spline", points: d.points, style: d.style, width: d.width, closed: d.closed };
    this.renderer.renderOverlay();
  }

  finishSpline() {
    const d = this.splineDraft;
    if (!d || d.points.length < 2) { this.cancelDraft(); return; }
    store.beginEdit();
    const spline = { id: uid(), name: "Spline", style: d.style, points: d.points, width: d.width, closed: d.closed };
    store.level.splines.push(spline);
    store.select("spline", spline.id);
    store.markDirty();
    this.cancelDraft();
    this.renderer.render();
    this.ui.refreshInspector();
    this.ui.switchTab("inspector");
    this.ui.refreshCounts();
  }

  /* ───────────────────────── hit testing ───────────────────────── */
  hitTest(e) {
    const t = e.target;
    const g = t.closest?.("[data-kind]");
    if (!g) return null;
    const kind = g.dataset.kind;
    const id = g.dataset.id;
    if (!kind || !id) return null;
    if (t.dataset?.pt) return { kind, id, ptIndex: this.ptIndexOf(id, t) };
    return { kind, id };
  }

  ptIndexOf(splineId, circleEl) {
    const s = store.find("splines", splineId);
    if (!s) return -1;
    const cx = parseFloat(circleEl.getAttribute("cx"));
    const cy = parseFloat(circleEl.getAttribute("cy"));
    return s.points.findIndex((p) => Math.abs(p.x - cx) < 0.6 && Math.abs(p.y - cy) < 0.6);
  }

  eraseAt(e) {
    const hit = this.hitTest(e);
    if (!hit) return;
    const arr = store.level[hit.kind];
    if (!Array.isArray(arr)) return;
    const i = arr.findIndex((o) => o.id === hit.id);
    if (i >= 0) {
      arr.splice(i, 1);
      if (store.selection?.id === hit.id) store.select(null);
      store.markDirty();
      this.renderer.render();
      this.ui.refreshCounts();
      this.ui.refreshInspector();
    }
  }

  /* ───────────────────────── keyboard ───────────────────────── */
  onKey(e) {
    if (this.ui?.play) return; // drive test owns the keyboard
    const tag = document.activeElement?.tagName;
    const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.activeElement?.isContentEditable;
    if (e.code === "Space" && !typing) { this.spaceDown = true; e.preventDefault(); return; }
    if (typing) return;

    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); store.undo() ? this.afterHistory() : null; return; }
    if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); store.redo() ? this.afterHistory() : null; return; }
    if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); this.ui.saveLevel(); return; }
    if (mod && e.key.toLowerCase() === "d") { e.preventDefault(); this.duplicateSelection(); return; }
    if (mod) return;

    switch (e.key.toLowerCase()) {
      case "v": this.setTool("select"); break;
      case "h": this.setTool("pan"); break;
      case "b": this.setTool("terrain"); break;
      case "s": this.setTool("spline"); break;
      case "p": this.setTool("prop"); break;
      case "z": this.setTool("zone"); break;
      case "t": this.setTool("label"); break;
      case "n": this.setTool("note"); break;
      case "e": this.setTool("eraser"); break;
      case "g": store.showGrid = !store.showGrid; this.renderer.renderGrid(store.level); break;
      case "enter": if (store.tool === "spline") this.finishSpline(); break;
      case "escape":
        if (this.splineDraft) this.cancelDraft();
        else if (store.tool !== "select") this.setTool("select");
        else store.select(null), this.renderer.render(), this.ui.refreshInspector();
        break;
      case "delete": case "backspace": this.deleteSelection(); break;
      case "r": this.rotateSelection(e.shiftKey ? -15 : 15); break;
      case "[": this.scaleSelection(0.9); break;
      case "]": this.scaleSelection(1.1); break;
      case "arrowleft": this.nudge(-2, 0); break;
      case "arrowright": this.nudge(2, 0); break;
      case "arrowup": this.nudge(0, -2); break;
      case "arrowdown": this.nudge(0, 2); break;
    }
  }

  afterHistory() {
    this.cancelDraft();
    this.renderer.render();
    this.ui.refreshInspector();
    this.ui.refreshCounts();
    this.ui.refreshNotes();
    this.ui.updateUndoButtons();
  }

  deleteSelection() {
    if (!store.selection) return;
    const { kind, id } = store.selection;
    const arr = store.level[kind];
    if (!Array.isArray(arr)) return;
    store.beginEdit();
    const i = arr.findIndex((o) => o.id === id);
    if (i >= 0) arr.splice(i, 1);
    store.select(null);
    store.markDirty();
    this.renderer.render();
    this.ui.refreshInspector();
    this.ui.refreshCounts();
    this.ui.refreshNotes();
  }

  duplicateSelection() {
    if (!store.selection) return;
    const { kind, id } = store.selection;
    if (kind === "terrain") return;
    const obj = store.find(kind, id);
    if (!obj) return;
    store.beginEdit();
    const copy = JSON.parse(JSON.stringify(obj));
    copy.id = uid();
    if (copy.x != null) { copy.x += 30; copy.y += 30; }
    if (copy.points) copy.points = copy.points.map((p) => ({ x: p.x + 30, y: p.y + 30 }));
    store.level[kind].push(copy);
    store.select(kind, copy.id);
    store.markDirty();
    this.renderer.render();
    this.ui.refreshInspector();
    this.ui.refreshCounts();
  }

  rotateSelection(deg) {
    const obj = store.selectedObject();
    if (!obj || store.selection.kind !== "prop") return;
    store.beginEdit();
    obj.rotation = ((obj.rotation || 0) + deg) % 360;
    store.markDirty();
    this.renderer.render();
    this.ui.refreshInspector(false);
  }

  scaleSelection(f) {
    const obj = store.selectedObject();
    if (!obj || store.selection.kind !== "prop") return;
    store.beginEdit();
    obj.scale = Math.min(4, Math.max(0.2, (obj.scale || 1) * f));
    store.markDirty();
    this.renderer.render();
    this.ui.refreshInspector(false);
  }

  nudge(dx, dy) {
    const obj = store.selectedObject();
    if (!obj || obj.x == null) return;
    store.beginEdit();
    obj.x += dx; obj.y += dy;
    store.markDirty();
    this.renderer.render();
    this.ui.refreshInspector(false);
  }
}
