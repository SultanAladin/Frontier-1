/* ═════════ FRONTIER — bootstrap ═════════ */
import { store, emptyLevel } from "./state.js";
import { Renderer } from "./render.js";
import { Editor } from "./tools.js";
import { UI } from "./ui.js";

const renderer = new Renderer();
const editor = new Editor(renderer, null); // ui wired below (circular-safe)
const ui = new UI(renderer, editor);
editor.ui = ui;

/* ── store → UI wiring ── */
let autosaveTimer = null;
store.on((evt) => {
  if (evt === "change") {
    renderer.render();
    ui.refreshInspector();
    ui.refreshNotes();
    ui.refreshCounts();
    ui.syncLevelFields();
    ui.updateUndoButtons();
  } else if (evt === "selection") {
    ui.refreshInspector();
    renderer.renderOverlay();
  } else if (evt === "view") {
    renderer.applyView();
    renderer.renderMinimap();
    ui.updateZoomLabel();
  } else if (evt === "history") {
    ui.updateUndoButtons();
  } else if (evt === "dirty") {
    const el = document.getElementById("save-state");
    el.textContent = store.isDirty() ? "Unsaved changes" : "Autosaved";
    el.classList.toggle("dirty", store.isDirty());
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      try { localStorage.setItem("frontier-level", JSON.stringify(store.level)); } catch { /* full — ignore */ }
    }, 800);
  }
});

/* ── resize ── */
window.addEventListener("resize", () => {
  renderer.applyView();
  renderer.renderMinimap();
});

/* ── boot: restore autosave, else load the example level ── */
async function boot() {
  ui.renderPropLibrary();
  ui.renderToolOptions();
  ui.refreshNotes();
  ui.refreshCounts();
  ui.updateUndoButtons();
  editor.setTool("select");

  let restored = false;
  try {
    const saved = localStorage.getItem("frontier-level");
    if (saved) {
      const data = JSON.parse(saved);
      if (data.format === "frontier-level/1") {
        store.level = { ...emptyLevel(data.name || "Restored"), ...data };
        restored = true;
      }
    }
  } catch { /* corrupted autosave — fall through */ }

  if (!restored) {
    try {
      const res = await fetch("levels/shadow_boxing_arena.json");
      if (res.ok) {
        const data = await res.json();
        store.level = { ...emptyLevel(data.name || "Shadow Boxing Arena"), ...data };
        ui.toast("Loaded example: Shadow Boxing Arena — press Play to drive it");
      }
    } catch { /* offline / file:// — empty level is fine */ }
  }

  renderer.render();
  ui.syncLevelFields();
  ui.refreshInspector();
  ui.refreshNotes();
  ui.refreshCounts();
  ui.fitView();
}

boot();
