/* ═════════ FRONTIER — UI: panels, inspector, menus, IO, play mode ═════════ */
import { store, uid, emptyLevel } from "./state.js";
import { PROPS, PROP_CATEGORIES, TERRAIN_TYPES, SPLINE_STYLES, propById } from "./props.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export class UI {
  constructor(renderer, editor) {
    this.renderer = renderer;
    this.editor = editor;
    this._toastTimer = null;
    this.bind();
  }

  bind() {
    // toolbar
    document.querySelectorAll(".tool[data-tool]").forEach((b) =>
      b.addEventListener("click", () => this.editor.setTool(b.dataset.tool)));
    $("btn-grid").addEventListener("click", () => { store.showGrid = !store.showGrid; this.renderer.renderGrid(store.level); });
    $("btn-snap").addEventListener("click", (e) => { store.snap = !store.snap; e.currentTarget.classList.toggle("active", store.snap); this.toast(store.snap ? "Snap ON (20px grid)" : "Snap OFF"); });

    // top bar
    $("btn-undo").addEventListener("click", () => store.undo() && this.editor.afterHistory());
    $("btn-redo").addEventListener("click", () => store.redo() && this.editor.afterHistory());
    $("btn-save").addEventListener("click", () => this.saveLevel());
    $("btn-export").addEventListener("click", () => this.exportJSON());
    $("btn-import").addEventListener("click", () => $("file-input").click());
    $("file-input").addEventListener("change", (e) => { if (e.target.files[0]) this.importFile(e.target.files[0]); e.target.value = ""; });
    $("btn-play").addEventListener("click", () => this.enterPlay());
    $("btn-exit-play").addEventListener("click", () => this.exitPlay());
    $("level-name").addEventListener("input", (e) => { store.level.name = e.target.value; store.markDirty(); $("f-name").value = e.target.value; });

    // menus
    $("menu-file").addEventListener("click", (e) => this.openMenu(e, [
      ["New level", "", () => this.newLevel()],
      ["Open…", "", () => $("file-input").click()],
      ["sep"],
      ["Save", "Ctrl+S", () => this.saveLevel()],
      ["Export JSON", "", () => this.exportJSON()],
      ["Import JSON…", "", () => $("file-input").click()],
    ]));
    $("menu-edit").addEventListener("click", (e) => this.openMenu(e, [
      ["Undo", "Ctrl+Z", () => store.undo() && this.editor.afterHistory()],
      ["Redo", "Ctrl+Y", () => store.redo() && this.editor.afterHistory()],
      ["sep"],
      ["Duplicate", "Ctrl+D", () => this.editor.duplicateSelection()],
      ["Delete", "Del", () => this.editor.deleteSelection()],
      ["sep"],
      ["Clear entire level", "", () => this.clearLevel()],
    ]));
    $("menu-help").addEventListener("click", (e) => this.openMenu(e, [
      ["Keyboard shortcuts", "", () => this.showShortcuts()],
      ["About Frontier", "", () => this.showAbout()],
    ]));
    document.addEventListener("click", (e) => { if (!e.target.closest(".dropdown") && !e.target.closest(".menu-btn")) $("dropdown").hidden = true; });

    // panel tabs
    document.querySelectorAll(".ptab").forEach((t) => t.addEventListener("click", () => this.switchTab(t.dataset.tab)));
    $("prop-search").addEventListener("input", () => this.renderPropLibrary());
    $("btn-add-note").addEventListener("click", () => this.editor.setTool("note"));

    // level tab
    $("f-name").addEventListener("input", (e) => { store.level.name = e.target.value; $("level-name").value = e.target.value; store.markDirty(); });
    $("f-width").addEventListener("change", (e) => this.setWorldSize());
    $("f-height").addEventListener("change", (e) => this.setWorldSize());
    $("f-bg").addEventListener("input", (e) => { store.level.world.background = e.target.value; store.markDirty(); this.renderer.render(); });
    $("btn-gh-download").addEventListener("click", () => this.exportJSON());
    $("btn-gh-copy").addEventListener("click", () => this.copyJSON());
    $("btn-gh-saveas").addEventListener("click", () => this.saveIntoRepo());
    $("btn-clear").addEventListener("click", () => this.clearLevel());

    // zoom
    const vp = $("viewport");
    $("zoom-in").addEventListener("click", () => { const r = vp.getBoundingClientRect(); store.setZoom(store.view.scale * 1.25, r.width / 2, r.height / 2); this.renderer.applyView(); this.updateZoomLabel(); });
    $("zoom-out").addEventListener("click", () => { const r = vp.getBoundingClientRect(); store.setZoom(store.view.scale / 1.25, r.width / 2, r.height / 2); this.renderer.applyView(); this.updateZoomLabel(); });
    $("zoom-fit").addEventListener("click", () => this.fitView());
    vp.addEventListener("click", (e) => { if (e.target === $("minimap")) this.minimapJump(e); });
    $("minimap").addEventListener("click", (e) => this.minimapJump(e));

    // modal
    $("modal-backdrop").addEventListener("click", (e) => { if (e.target.id === "modal-backdrop") this.closeModal(); });
  }

  /* ───────────────────────── tabs & panels ───────────────────────── */
  switchTab(name) {
    if (!name) return;
    document.querySelectorAll(".ptab").forEach((t) => t.classList.toggle("active", t.dataset.tab === name));
    document.querySelectorAll(".ptab-page").forEach((p) => p.classList.toggle("active", p.id === `tab-${name}`));
  }

  renderPropLibrary() {
    const q = ($("prop-search").value || "").toLowerCase();
    const wrap = $("prop-categories");
    wrap.innerHTML = "";
    for (const cat of PROP_CATEGORIES) {
      const items = PROPS.filter((p) => p.cat === cat && (!q || p.name.toLowerCase().includes(q) || p.id.includes(q)));
      if (!items.length) continue;
      const title = document.createElement("div");
      title.className = "prop-cat-title";
      title.innerHTML = `<span>${cat}</span><span>${items.length}</span>`;
      wrap.appendChild(title);
      const grid = document.createElement("div");
      grid.className = "prop-grid";
      for (const p of items) {
        const card = document.createElement("button");
        card.className = "prop-card" + (store.activeProp === p.id ? " active" : "");
        card.title = `${p.name} — click, then click on the map to place`;
        card.innerHTML = `<svg viewBox="0 0 100 100">${p.svg("lib" + p.id)}</svg><span>${p.name}</span>`;
        card.addEventListener("click", () => {
          store.activeProp = p.id;
          this.editor.setTool("prop");
          this.renderPropLibrary();
        });
        grid.appendChild(card);
      }
      wrap.appendChild(grid);
    }
    if (!wrap.children.length) wrap.innerHTML = `<p class="dim">No props match “${esc(q)}”.</p>`;
  }

  /* ───────────────────────── tool options bar ───────────────────────── */
  renderToolOptions() {
    const bar = $("tool-options");
    const t = store.tool;
    const grp = (label, inner) => `<div class="opt-group"><span class="opt-label">${label}</span>${inner}</div>`;
    const sep = `<div class="opt-sep"></div>`;

    if (t === "terrain") {
      bar.innerHTML =
        grp("Ground", TERRAIN_TYPES.map((x) =>
          `<button class="opt-swatch ${store.brush.terrainType === x.id ? "active" : ""}" data-terrain="${x.id}" title="${x.name}" style="background:${x.color}"></button>`).join("")) +
        sep +
        grp("Brush", `<input type="range" class="opt-range" id="opt-brush-size" min="20" max="260" value="${store.brush.size}"><span class="opt-val" id="opt-brush-size-v">${store.brush.size}</span>`) +
        grp("Opacity", `<input type="range" class="opt-range" id="opt-brush-op" min="20" max="100" value="${Math.round(store.brush.opacity * 100)}"><span class="opt-val" id="opt-brush-op-v">${Math.round(store.brush.opacity * 100)}%</span>`) +
        `<span class="opt-hint">Paint dirt, sand, water… under roads &amp; props. Erase with the Eraser tool.</span>`;
      bar.querySelectorAll("[data-terrain]").forEach((b) => b.addEventListener("click", () => { store.brush.terrainType = b.dataset.terrain; this.renderToolOptions(); }));
      $("opt-brush-size").addEventListener("input", (e) => { store.brush.size = +e.target.value; $("opt-brush-size-v").textContent = e.target.value; });
      $("opt-brush-op").addEventListener("input", (e) => { store.brush.opacity = +e.target.value / 100; $("opt-brush-op-v").textContent = e.target.value + "%"; });
    } else if (t === "spline") {
      bar.innerHTML =
        grp("Style", SPLINE_STYLES.map((x) =>
          `<button class="opt-btn ${store.splineOpts.style === x.id ? "active" : ""}" data-style="${x.id}">${x.name}</button>`).join("")) +
        sep +
        grp("Width", `<input type="range" class="opt-range" id="opt-spline-w" min="12" max="160" value="${store.splineOpts.width}"><span class="opt-val" id="opt-spline-w-v">${store.splineOpts.width}</span>`) +
        grp("Loop", `<button class="opt-btn ${store.splineOpts.closed ? "active" : ""}" id="opt-spline-closed">Closed loop</button>`) +
        `<span class="opt-hint">Click to add points — the curve smooths automatically. Double-click / Enter finishes. Click the first point to close a loop.</span>`;
      bar.querySelectorAll("[data-style]").forEach((b) => b.addEventListener("click", () => { store.splineOpts.style = b.dataset.style; this.renderToolOptions(); }));
      $("opt-spline-w").addEventListener("input", (e) => { store.splineOpts.width = +e.target.value; $("opt-spline-w-v").textContent = e.target.value; });
      $("opt-spline-closed").addEventListener("click", () => { store.splineOpts.closed = !store.splineOpts.closed; this.renderToolOptions(); });
    } else if (t === "prop") {
      const p = propById(store.activeProp);
      bar.innerHTML = grp("Placing", `<b>${esc(p?.name || "")}</b>`) +
        `<span class="opt-hint">Click on the map to place · drag to position · pick another prop on the right · R rotates · [ ] scales</span>`;
    } else if (t === "zone") {
      const colors = ["#a3e635", "#fbbf24", "#60a5fa", "#f472b6", "#fb923c", "#34d399"];
      bar.innerHTML =
        grp("Shape", `<button class="opt-btn ${store.zoneOpts.shape === "rect" ? "active" : ""}" data-zshape="rect">Rectangle</button><button class="opt-btn ${store.zoneOpts.shape === "circle" ? "active" : ""}" data-zshape="circle">Circle</button>`) +
        sep +
        grp("Colour", colors.map((c) => `<button class="opt-swatch ${store.zoneOpts.color === c ? "active" : ""}" data-zcolor="${c}" style="background:${c}"></button>`).join("")) +
        `<span class="opt-hint">Drag on the map to draw. Zones mark arenas, spawn areas, drift zones, pit lanes…</span>`;
      bar.querySelectorAll("[data-zshape]").forEach((b) => b.addEventListener("click", () => { store.zoneOpts.shape = b.dataset.zshape; this.renderToolOptions(); }));
      bar.querySelectorAll("[data-zcolor]").forEach((b) => b.addEventListener("click", () => { store.zoneOpts.color = b.dataset.zcolor; this.renderToolOptions(); }));
    } else if (t === "label") {
      bar.innerHTML =
        grp("Size", `<input type="range" class="opt-range" id="opt-label-size" min="14" max="72" value="${store.labelOpts.size}"><span class="opt-val" id="opt-label-size-v">${store.labelOpts.size}</span>`) +
        `<span class="opt-hint">Click to drop a label, then type its text in the Inspector.</span>`;
      $("opt-label-size").addEventListener("input", (e) => { store.labelOpts.size = +e.target.value; $("opt-label-size-v").textContent = e.target.value; });
    } else if (t === "note") {
      bar.innerHTML = `<span class="opt-hint">Click anywhere to drop a note pin, then write what it does and how it should be built.</span>`;
    } else if (t === "eraser") {
      bar.innerHTML = `<span class="opt-hint">Click or drag over any object to delete it. Ctrl+Z brings it back.</span>`;
    } else if (t === "pan") {
      bar.innerHTML = `<span class="opt-hint">Drag to pan · scroll to zoom · hold Space anywhere to pan temporarily.</span>`;
    } else {
      bar.innerHTML = `<span class="opt-hint">Select tool — click any object to edit it. Drag spline dots to reshape roads &amp; rivers.</span>`;
    }
  }

  /* ───────────────────────── inspector ───────────────────────── */
  refreshInspector(focus = true) {
    const empty = $("inspector-empty");
    const body = $("inspector-body");
    const sel = store.selection;
    const obj = store.selectedObject();
    if (!sel || !obj) { empty.hidden = false; body.hidden = true; body.innerHTML = ""; return; }
    empty.hidden = true; body.hidden = false;

    const num = (label, key, step = 1) => `<div class="field"><label>${label}</label><input data-f="${key}" type="number" step="${step}" value="${obj[key] ?? 0}"></div>`;
    const txt = (label, key) => `<div class="field"><label>${label}</label><input data-f="${key}" value="${esc(obj[key] ?? "")}"></div>`;
    const head = (title, type, thumb) => `<div class="insp-head">${thumb ? `<div class="insp-thumb">${thumb}</div>` : ""}<div><div class="insp-title">${esc(title)}</div><div class="insp-type">${type} · ${obj.id.slice(0, 6)}</div></div></div>`;
    const delBtn = `<div class="btn-row" style="margin-top:14px"><button class="btn btn-danger" id="insp-delete">Delete</button><button class="btn" id="insp-duplicate">Duplicate</button></div>`;

    let html = "";
    if (sel.kind === "prop") {
      const def = propById(obj.type);
      html = head(obj.name || def?.name || "Prop", `prop · ${obj.type}`,
        def ? `<svg viewBox="0 0 100 100">${def.svg("insp" + obj.id)}</svg>` : "") +
        txt("Name", "name") +
        `<div class="field"><label>Type</label><select data-f="type">${PROPS.map((p) => `<option value="${p.id}" ${p.id === obj.type ? "selected" : ""}>${p.name}</option>`).join("")}</select></div>` +
        `<div class="field-row">${num("X", "x")}${num("Y", "y")}</div>` +
        `<div class="field-row">${num("Rotation °", "rotation")}${num("Scale", "scale", 0.1)}</div>` +
        `<div class="field"><label>Opacity</label><input data-f="opacity" type="range" min="0.1" max="1" step="0.05" value="${obj.opacity ?? 1}"></div>` +
        `<div class="field"><label><input data-f="flip" type="checkbox" ${obj.flip ? "checked" : ""}> Flip horizontally</label></div>` + delBtn;
    } else if (sel.kind === "spline") {
      html = head(obj.name || "Spline", `spline · ${obj.style} · ${obj.points.length} pts`) +
        txt("Name", "name") +
        `<div class="field"><label>Style</label><select data-f="style">${SPLINE_STYLES.map((s) => `<option value="${s.id}" ${s.id === obj.style ? "selected" : ""}>${s.name}</option>`).join("")}</select></div>` +
        num("Width", "width") +
        `<div class="field"><label><input data-f="closed" type="checkbox" ${obj.closed ? "checked" : ""}> Closed loop</label></div>` +
        `<p class="dim">Drag the green dots on the map to reshape this spline.</p>` + delBtn;
    } else if (sel.kind === "zone") {
      html = head(obj.name || "Zone", `zone · ${obj.shape}`) +
        txt("Name", "name") +
        `<div class="field-row">${num("X", "x")}${num("Y", "y")}</div>` +
        (obj.shape === "circle"
          ? num("Radius", "r")
          : `<div class="field-row">${num("Width", "w")}${num("Height", "h")}</div>`) +
        `<div class="field"><label>Colour</label><input data-f="color" type="color" value="${obj.color}"></div>` +
        `<div class="field"><label>Note (what is this zone for?)</label><textarea data-f="note">${esc(obj.note || "")}</textarea></div>` + delBtn;
    } else if (sel.kind === "label") {
      html = head("Label", "label") +
        txt("Text", "text") +
        `<div class="field-row">${num("X", "x")}${num("Y", "y")}</div>` +
        num("Size", "size") +
        `<div class="field-row"><div class="field"><label>Text colour</label><input data-f="color" type="color" value="${obj.color}"></div><div class="field"><label>Background</label><input data-f="bg" type="color" value="${obj.bg === "none" ? "#0b0d10" : obj.bg}"></div></div>` + delBtn;
    } else if (sel.kind === "note") {
      html = head(obj.title || "Note", "note pin") +
        txt("Title", "title") +
        `<div class="field"><label>What does it do? How should it be built?</label><textarea data-f="body" style="min-height:110px">${esc(obj.body || "")}</textarea></div>` +
        `<div class="field-row">${num("X", "x")}${num("Y", "y")}</div>` +
        `<div class="btn-row" style="margin-top:10px"><button class="btn btn-primary" id="insp-open-note">Open note editor</button></div>` + delBtn;
    } else if (sel.kind === "terrain") {
      const type = TERRAIN_TYPES.find((t) => t.id === obj.type);
      html = head("Terrain stroke", `terrain · ${type?.name || obj.type}`) +
        `<div class="field"><label>Ground type</label><select data-f="type">${TERRAIN_TYPES.map((t) => `<option value="${t.id}" ${t.id === obj.type ? "selected" : ""}>${t.name}</option>`).join("")}</select></div>` +
        num("Brush width", "width") +
        `<div class="field"><label>Opacity</label><input data-f="opacity" type="range" min="0.1" max="1" step="0.05" value="${obj.opacity ?? 0.9}"></div>` + delBtn;
    }

    body.innerHTML = html;
    body.querySelectorAll("[data-f]").forEach((el) => {
      const key = el.dataset.f;
      const apply = () => {
        if (!store._inspHistory) { store.beginEdit(); store._inspHistory = true; }
        if (el.type === "checkbox") obj[key] = el.checked;
        else if (el.type === "number" || el.type === "range") obj[key] = parseFloat(el.value);
        else obj[key] = el.value;
        store.markDirty();
        this.renderer.render();
      };
      el.addEventListener("input", apply);
      el.addEventListener("change", () => { store._inspHistory = false; this.refreshCounts(); });
    });
    $("insp-delete")?.addEventListener("click", () => this.editor.deleteSelection());
    $("insp-duplicate")?.addEventListener("click", () => this.editor.duplicateSelection());
    $("insp-open-note")?.addEventListener("click", () => this.openNoteEditor(obj.id));
    if (focus && sel.kind === "label") this.focusInspectorField("text");
  }

  focusInspectorField(key) {
    requestAnimationFrame(() => {
      const el = document.querySelector(`#inspector-body [data-f="${key}"]`);
      if (el) { el.focus(); el.select?.(); }
    });
  }

  /* ───────────────────────── notes ───────────────────────── */
  refreshNotes() {
    const list = $("notes-list");
    const notes = store.level.notes;
    $("notes-count").textContent = notes.length;
    list.innerHTML = notes.length ? "" : `<p class="dim">No notes yet. Press <b>N</b> and click the map, or use “+ Add note pin”.</p>`;
    notes.forEach((n, i) => {
      const card = document.createElement("div");
      card.className = "note-card";
      card.innerHTML = `<h4><span class="note-num">${i + 1}</span>${esc(n.title || "Untitled note")}</h4><p>${esc(n.body || "—")}</p><div class="nmeta">x ${Math.round(n.x)} · y ${Math.round(n.y)}</div>`;
      card.addEventListener("click", () => {
        store.select("note", n.id);
        this.renderer.render();
        this.openNoteEditor(n.id);
      });
      list.appendChild(card);
    });
  }

  openNoteEditor(id) {
    const n = store.find("notes", id);
    if (!n) return;
    this.showModal(`Note pin — ${esc(n.title || "Untitled")}`, `
      <div class="field"><label>Title</label><input id="note-title" value="${esc(n.title || "")}" placeholder="e.g. Shadow-boxing arena"></div>
      <div class="field"><label>What does it do? How should it be built / behave?</label>
      <textarea id="note-body" style="min-height:130px" placeholder="Explain the concept here — e.g. 'Cars enter from the north spawn, drift around the inner loop, exit south. Keep the centre clear for shadow-boxing on foot.'">${esc(n.body || "")}</textarea></div>
      <p class="dim">Notes are saved inside the level JSON, so they travel with the level on GitHub.</p>`,
      [
        { label: "Delete note", cls: "btn-danger", fn: () => { store.beginEdit(); store.level.notes = store.level.notes.filter((x) => x.id !== id); store.select(null); store.markDirty(); this.closeModal(); this.renderer.render(); this.refreshNotes(); } },
        { label: "Done", cls: "btn-primary", fn: () => {
            store.beginEdit();
            n.title = $("note-title").value || "Untitled note";
            n.body = $("note-body").value;
            store.markDirty();
            this.closeModal(); this.renderer.render(); this.refreshNotes(); this.refreshInspector();
          } },
      ]);
    $("note-title").focus();
  }

  /* ───────────────────────── layers / counts / level ───────────────────────── */
  refreshLayers() {
    const wrap = $("layers-list");
    const L = store.level;
    const rows = [
      ["terrain", "Terrain", L.terrain.length],
      ["splines", "Splines (roads / rivers)", L.splines.length],
      ["props", "Props", L.props.length],
      ["zones", "Zones", L.zones.length],
      ["labels", "Labels", L.labels.length],
      ["notes", "Notes", L.notes.length],
    ];
    wrap.innerHTML = "";
    for (const [key, name, count] of rows) {
      const row = document.createElement("div");
      row.className = "layer-row";
      row.innerHTML = `<button class="layer-eye ${L.layers[key] ? "" : "off"}" title="Toggle visibility"><svg viewBox="0 0 24 24"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg></button><span class="lname">${name}</span><span class="lcount">${count}</span>`;
      row.querySelector(".layer-eye").addEventListener("click", () => {
        L.layers[key] = !L.layers[key];
        this.renderer.render();
        this.refreshLayers();
      });
      wrap.appendChild(row);
    }
  }

  refreshCounts() {
    const L = store.level;
    $("status-counts").textContent =
      `${L.props.length} props · ${L.splines.length} splines · ${L.zones.length} zones · ${L.notes.length} notes`;
    this.refreshLayers();
  }

  syncLevelFields() {
    $("level-name").value = store.level.name;
    $("f-name").value = store.level.name;
    $("f-width").value = store.level.world.width;
    $("f-height").value = store.level.world.height;
    $("f-bg").value = store.level.world.background;
  }

  setWorldSize() {
    store.beginEdit();
    store.level.world.width = Math.min(8000, Math.max(800, +$("f-width").value || 2400));
    store.level.world.height = Math.min(8000, Math.max(800, +$("f-height").value || 2400));
    store.markDirty();
    this.renderer.render();
  }

  updateZoomLabel() { $("zoom-level").textContent = Math.round(store.view.scale * 100) + "%"; }
  updateUndoButtons() { $("btn-undo").disabled = !store.canUndo(); $("btn-redo").disabled = !store.canRedo(); }

  fitView() {
    const r = $("viewport").getBoundingClientRect();
    store.fitView(r.width, r.height);
    this.renderer.applyView();
    this.renderer.renderMinimap();
    this.updateZoomLabel();
  }

  minimapJump(e) {
    const cv = $("minimap");
    const r = cv.getBoundingClientRect();
    const { width: W, height: H } = store.level.world;
    const k = 160 / Math.max(W, H);
    const wx = (e.clientX - r.left) / k, wy = (e.clientY - r.top) / k;
    const vp = $("viewport").getBoundingClientRect();
    store.view.x = vp.width / 2 - wx * store.view.scale;
    store.view.y = vp.height / 2 - wy * store.view.scale;
    this.renderer.applyView();
    this.renderer.renderMinimap();
  }

  /* ───────────────────────── menus & modal ───────────────────────── */
  openMenu(e, items) {
    const dd = $("dropdown");
    const r = e.currentTarget.getBoundingClientRect();
    dd.style.left = r.left + "px";
    dd.innerHTML = "";
    for (const it of items) {
      if (it[0] === "sep") { const s = document.createElement("div"); s.className = "dd-sep"; dd.appendChild(s); continue; }
      const [label, kbd, fn] = it;
      const b = document.createElement("button");
      b.innerHTML = `<span>${label}</span>${kbd ? `<kbd>${kbd}</kbd>` : ""}`;
      b.addEventListener("click", () => { dd.hidden = true; fn(); });
      dd.appendChild(b);
    }
    dd.hidden = false;
  }

  showModal(title, bodyHTML, actions) {
    $("modal-title").textContent = title;
    $("modal-body").innerHTML = bodyHTML;
    const act = $("modal-actions");
    act.innerHTML = "";
    for (const a of actions) {
      const b = document.createElement("button");
      b.className = `btn ${a.cls || ""}`;
      b.textContent = a.label;
      b.addEventListener("click", a.fn);
      act.appendChild(b);
    }
    $("modal-backdrop").hidden = false;
  }
  closeModal() { $("modal-backdrop").hidden = true; }

  showShortcuts() {
    const rows = [["V / H", "Select / Pan"], ["B", "Terrain paint"], ["S", "Spline (roads & rivers)"], ["P", "Place prop"], ["Z", "Zone"], ["T / N", "Label / Note"], ["E", "Eraser"], ["R", "Rotate selected prop"], ["[ ]", "Scale selected prop"], ["Ctrl+Z / Y", "Undo / Redo"], ["Ctrl+D", "Duplicate"], ["Ctrl+S", "Save"], ["G", "Toggle grid"], ["Enter", "Finish spline"], ["Esc", "Cancel / back to Select"], ["Space (hold)", "Pan"], ["Scroll", "Zoom"]];
    this.showModal("Keyboard shortcuts",
      `<table style="width:100%;border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:5px 8px;font-family:var(--mono);color:var(--accent)">${k}</td><td style="padding:5px 8px;color:var(--text-dim)">${v}</td></tr>`).join("")}</table>`,
      [{ label: "Close", cls: "btn-primary", fn: () => this.closeModal() }]);
  }

  showAbout() {
    this.showModal("About FRONTIER",
      `<p class="dim" style="line-height:1.7">FRONTIER is a top-down level sketching tool for vehicle / shadow-boxing levels. Draw terrain, spline roads &amp; rivers, place cartoon-realistic SVG props, label zones, and pin notes that explain what each thing does and how it should be built. Everything saves as one <code>.json</code> you can push to GitHub.</p>
       <p class="dim" style="margin-top:10px;line-height:1.7">Reference style: see <code>reference/</code> — lush top-down battlemaps with dirt paths, rivers, bridges, rocks and trees.</p>`,
      [{ label: "Close", cls: "btn-primary", fn: () => this.closeModal() }]);
  }

  toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => (t.hidden = true), 2600);
  }

  /* ───────────────────────── save / load / GitHub ───────────────────────── */
  saveLevel() {
    try {
      localStorage.setItem("frontier-level", JSON.stringify(store.level));
      store.markClean();
      this.toast("Level saved (browser autosave)");
    } catch (err) { this.toast("Save failed: " + err.message); }
  }

  levelJSON() { return JSON.stringify(store.level, null, 2); }

  exportJSON() {
    const blob = new Blob([this.levelJSON()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(store.level.name || "level").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "level"}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    this.saveLevel();
    this.toast("JSON exported — drop it in levels/ and push to GitHub");
  }

  async copyJSON() {
    try { await navigator.clipboard.writeText(this.levelJSON()); this.toast("Level JSON copied to clipboard"); }
    catch { this.toast("Clipboard blocked — use Download JSON instead"); }
  }

  async saveIntoRepo() {
    const status = $("gh-status");
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: `${store.level.name.replace(/\s+/g, "-").toLowerCase() || "level"}.json`,
          types: [{ description: "Frontier level JSON", accept: { "application/json": [".json"] } }],
        });
        const w = await handle.createWritable();
        await w.write(this.levelJSON());
        await w.close();
        status.textContent = "Saved into your repo folder. Now: git add + git commit + git push.";
        this.saveLevel();
      } catch (err) { if (err.name !== "AbortError") status.textContent = "Save cancelled: " + err.message; }
    } else {
      status.textContent = "Your browser can't write straight into the repo folder — Download JSON instead, then move it into levels/.";
      this.exportJSON();
    }
  }

  importFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (data.format !== "frontier-level/1") throw new Error("Not a Frontier level file");
        store.beginEdit();
        store.level = { ...emptyLevel(data.name || "Imported"), ...data };
        store.select(null);
        store.markDirty();
        this.renderer.render();
        this.syncLevelFields();
        this.refreshInspector();
        this.refreshNotes();
        this.refreshCounts();
        this.fitView();
        this.toast(`Imported “${store.level.name}”`);
      } catch (err) { this.toast("Import failed: " + err.message); }
    };
    reader.readAsText(file);
  }

  newLevel() {
    this.showModal("New level", `<p class="dim">Start a blank level? Unsaved changes will be lost (the current level stays in autosave until you save over it).</p>`,
      [
        { label: "Cancel", fn: () => this.closeModal() },
        { label: "New level", cls: "btn-primary", fn: () => {
            store.beginEdit();
            store.level = emptyLevel();
            store.select(null);
            this.closeModal();
            this.renderer.render();
            this.syncLevelFields();
            this.refreshInspector(); this.refreshNotes(); this.refreshCounts();
            this.fitView();
          } },
      ]);
  }

  clearLevel() {
    this.showModal("Clear entire level", `<p class="dim">Remove all terrain, splines, props, zones, labels and notes? You can undo with Ctrl+Z.</p>`,
      [
        { label: "Cancel", fn: () => this.closeModal() },
        { label: "Clear everything", cls: "btn-danger", fn: () => {
            store.beginEdit();
            const keep = { name: store.level.name, world: store.level.world, layers: store.level.layers };
            store.level = { ...emptyLevel(keep.name), world: keep.world, layers: keep.layers };
            store.select(null);
            store.markDirty();
            this.closeModal();
            this.renderer.render();
            this.refreshInspector(); this.refreshNotes(); this.refreshCounts();
          } },
      ]);
  }

  /* ───────────────────────── play / drive test ───────────────────────── */
  enterPlay() {
    const L = store.level;
    // pick a car: first vehicle prop, else first spawn, else centre
    let car = L.props.find((p) => propById(p.type)?.cat === "Vehicles");
    let sx = L.world.width / 2, sy = L.world.height / 2;
    const spawn = L.props.find((p) => p.type === "spawn");
    if (!car && spawn) { sx = spawn.x; sy = spawn.y; }
    if (car) { sx = car.x; sy = car.y; }
    this.play = { x: sx, y: sy, angle: car?.rotation || 0, speed: 0, keys: new Set(), carType: car?.type || "car-sport" };
    $("play-overlay").hidden = false;
    this.fitView();
    this._playLoop = requestAnimationFrame((t) => this.playTick(t));
    this._playKeys = (e) => {
      if (e.key === "Escape") return this.exitPlay();
      this.play.keys.add(e.key.toLowerCase());
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(e.key.toLowerCase())) e.preventDefault();
    };
    this._playKeysUp = (e) => this.play.keys.delete(e.key.toLowerCase());
    window.addEventListener("keydown", this._playKeys);
    window.addEventListener("keyup", this._playKeysUp);
    this.toast("Drive test — WASD / arrows · ESC exits");
  }

  playTick(t) {
    if (!this.play) return;
    const p = this.play;
    const k = p.keys;
    const accel = (k.has("w") || k.has("arrowup")) ? 0.35 : (k.has("s") || k.has("arrowdown")) ? -0.3 : 0;
    p.speed += accel;
    p.speed *= 0.94;
    p.speed = Math.max(-6, Math.min(9, p.speed));
    if (k.has("a") || k.has("arrowleft")) p.angle -= 2.4 * Math.min(1, Math.abs(p.speed) / 3 + 0.3);
    if (k.has("d") || k.has("arrowright")) p.angle += 2.4 * Math.min(1, Math.abs(p.speed) / 3 + 0.3);
    const rad = (p.angle * Math.PI) / 180;
    p.x += Math.sin(rad) * p.speed;
    p.y -= Math.cos(rad) * p.speed;
    p.x = Math.max(40, Math.min(store.level.world.width - 40, p.x));
    p.y = Math.max(40, Math.min(store.level.world.height - 40, p.y));

    // draw / move the test car in the overlay layer
    const g = this.renderer.layers.overlay;
    const def = propById(p.carType);
    if (def) {
      let el = g.querySelector("[data-playcar]");
      if (!el) {
        el = document.createElementNS("http://www.w3.org/2000/svg", "g");
        el.setAttribute("data-playcar", "1");
        el.innerHTML = def.svg("playcar");
        g.appendChild(el);
      }
      const s = def.size / 100;
      el.setAttribute("transform", `translate(${p.x} ${p.y}) rotate(${p.angle}) scale(${s} ${s})`);
    }
    // keep car centred
    const vp = $("viewport").getBoundingClientRect();
    store.view.x = vp.width / 2 - p.x * store.view.scale;
    store.view.y = vp.height / 2 - p.y * store.view.scale;
    this.renderer.applyView();
    this._playLoop = requestAnimationFrame((t) => this.playTick(t));
  }

  exitPlay() {
    if (!this.play) return;
    cancelAnimationFrame(this._playLoop);
    window.removeEventListener("keydown", this._playKeys);
    window.removeEventListener("keyup", this._playKeysUp);
    this.play = null;
    $("play-overlay").hidden = true;
    this.renderer.render();
    this.fitView();
  }
}
