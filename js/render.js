/* ═════════ FRONTIER — SVG renderer ═════════
   Renders the level document into the #world SVG.
   Layers (back→front): terrain, splines, zones, props, labels, notes, grid, overlay.
   ════════════════════════════════════════════════════════════════════ */
import { store } from "./state.js";
import { propById, terrainById, splineStyleById } from "./props.js";

const $ = (id) => document.getElementById(id);
const svgEl = (tag, attrs = {}) => {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

/** Catmull-Rom → cubic Bézier smoothing. Returns SVG path `d`. */
export function smoothPath(points, closed = false) {
  if (!points.length) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y} L ${points[0].x + 0.1} ${points[0].y}`;
  if (points.length === 2) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  const p = points;
  let d = `M ${p[0].x} ${p[0].y}`;
  const get = (i) => p[(i + p.length) % p.length];
  const last = closed ? p.length : p.length - 1;
  for (let i = 0; i < last; i++) {
    const p0 = closed || i > 0 ? get(i - 1) : p[i];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = closed || i + 2 < p.length ? get(i + 2) : p2;
    const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x} ${p2.y}`;
  }
  if (closed) d += " Z";
  return d;
}

function pointsToPath(points) {
  if (!points.length) return "";
  return points.map((p, i) => `${i ? "L" : "M"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
}

export class Renderer {
  constructor() {
    this.defs = $("svg-defs");
    this.layers = {
      terrain: $("layer-terrain"),
      splines: $("layer-splines"),
      zones: $("layer-zones"),
      props: $("layer-props"),
      labels: $("layer-labels"),
      notes: $("layer-notes"),
      grid: $("layer-grid"),
      overlay: $("layer-overlay"),
    };
    this.world = $("world");
    this.draft = null; // { kind:'spline'|'terrain'|'zone', ... } live preview
  }

  render() {
    const L = store.level;
    this.buildDefs();
    this.renderTerrain(L);
    this.renderSplines(L);
    this.renderZones(L);
    this.renderProps(L);
    this.renderLabels(L);
    this.renderNotes(L);
    this.renderGrid(L);
    this.renderOverlay();
    this.applyView();
    this.renderMinimap();
  }

  buildDefs() {
    const { width: W, height: H } = store.level.world;
    this.defs.innerHTML = `
      <pattern id="grid-pat" width="100" height="100" patternUnits="userSpaceOnUse">
        <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.10"/>
      </pattern>
      <pattern id="grid-pat-fine" width="20" height="20" patternUnits="userSpaceOnUse">
        <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#ffffff" stroke-width="0.5" opacity="0.05"/>
      </pattern>
      <filter id="soft" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="6"/>
      </filter>`;
  }

  renderTerrain(L) {
    const g = this.layers.terrain;
    g.innerHTML = "";
    g.style.display = L.layers.terrain ? "" : "none";
    const base = svgEl("rect", { x: 0, y: 0, width: L.world.width, height: L.world.height, fill: L.world.background });
    g.appendChild(base);
    // subtle large-scale mottling for a hand-painted feel
    const mottle = svgEl("g", { opacity: 0.10 });
    const spots = [[0.2, 0.3, 260], [0.7, 0.2, 320], [0.45, 0.65, 280], [0.85, 0.8, 240], [0.15, 0.85, 220], [0.55, 0.45, 180]];
    for (const [fx, fy, r] of spots) {
      mottle.appendChild(svgEl("circle", { cx: fx * L.world.width, cy: fy * L.world.height, r, fill: "#2e7d32", filter: "url(#soft)" }));
    }
    g.appendChild(mottle);
    for (const t of L.terrain) {
      const type = terrainById(t.type) || TERRAIN_TYPES_FALLBACK;
      const d = pointsToPath(t.points);
      const grp = svgEl("g", { opacity: t.opacity ?? 0.9, "data-id": t.id, "data-kind": "terrain" });
      grp.appendChild(svgEl("path", { d, fill: "none", stroke: type.color, "stroke-width": t.width, "stroke-linecap": "round", "stroke-linejoin": "round" }));
      grp.appendChild(svgEl("path", { d, fill: "none", stroke: type.dark, "stroke-width": t.width * 0.55, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0.35 }));
      g.appendChild(grp);
    }
  }

  renderSplines(L) {
    const g = this.layers.splines;
    g.innerHTML = "";
    g.style.display = L.layers.splines ? "" : "none";
    for (const s of L.splines) {
      const st = splineStyleById(s.style) || SPLINE_STYLES_FALLBACK;
      const d = smoothPath(s.points, s.closed);
      const grp = svgEl("g", { "data-id": s.id, "data-kind": "spline" });
      // edge / bank
      grp.appendChild(svgEl("path", { d, fill: "none", stroke: st.edge, "stroke-width": s.width + 10, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0.9 }));
      // body
      grp.appendChild(svgEl("path", { d, fill: "none", stroke: st.color, "stroke-width": s.width, "stroke-linecap": "round", "stroke-linejoin": "round" }));
      // inner shading
      grp.appendChild(svgEl("path", { d, fill: "none", stroke: "#00000022", "stroke-width": s.width * 0.5, "stroke-linecap": "round", "stroke-linejoin": "round" }));
      // centre line / flow
      if (st.center) {
        const c = svgEl("path", { d, fill: "none", stroke: st.center, "stroke-width": Math.max(3, s.width * 0.12), "stroke-dasharray": "14 10", "stroke-linecap": "round", opacity: 0.85 });
        if (st.flow) c.classList.add("anim-flow");
        grp.appendChild(c);
      }
      // control points (visible when selected)
      if (store.selection?.kind === "spline" && store.selection.id === s.id) {
        for (const p of s.points) {
          grp.appendChild(svgEl("circle", { cx: p.x, cy: p.y, r: 9, fill: "#a3e635", stroke: "#0b0d10", "stroke-width": 2.5, "data-pt": "1" }));
        }
      }
      g.appendChild(grp);
    }
  }

  renderZones(L) {
    const g = this.layers.zones;
    g.innerHTML = "";
    g.style.display = L.layers.zones ? "" : "none";
    for (const z of L.zones) {
      const grp = svgEl("g", { "data-id": z.id, "data-kind": "zone" });
      if (z.shape === "circle") {
        grp.appendChild(svgEl("circle", { cx: z.x, cy: z.y, r: z.r, fill: z.color, opacity: 0.18 }));
        grp.appendChild(svgEl("circle", { cx: z.x, cy: z.y, r: z.r, fill: "none", stroke: z.color, "stroke-width": 3, "stroke-dasharray": "12 8" }));
      } else {
        grp.appendChild(svgEl("rect", { x: z.x, y: z.y, width: z.w, height: z.h, fill: z.color, opacity: 0.18, rx: 8 }));
        grp.appendChild(svgEl("rect", { x: z.x, y: z.y, width: z.w, height: z.h, fill: "none", stroke: z.color, "stroke-width": 3, "stroke-dasharray": "12 8", rx: 8 }));
      }
      if (z.name) {
        const cx = z.shape === "circle" ? z.x : z.x + z.w / 2;
        const cy = z.shape === "circle" ? z.y : z.y + z.h / 2;
        const t = svgEl("text", { x: cx, y: cy, "text-anchor": "middle", "dominant-baseline": "middle", "font-size": 26, "font-weight": 800, fill: "#fff", stroke: "#0b0d10", "stroke-width": 5, "paint-order": "stroke", "pointer-events": "none" });
        t.textContent = z.name;
        grp.appendChild(t);
      }
      g.appendChild(grp);
    }
  }

  renderProps(L) {
    const g = this.layers.props;
    g.innerHTML = "";
    g.style.display = L.layers.props ? "" : "none";
    const defs = [];
    for (const p of L.props) {
      const def = propById(p.type);
      if (!def) continue;
      const u = p.id;
      const inner = def.svg(u);
      // extract <defs>…</defs> so gradients live in the shared defs block
      const m = inner.match(/<defs>([\s\S]*?)<\/defs>/);
      if (m) defs.push(m[1]);
      const body = inner.replace(/<defs>[\s\S]*?<\/defs>/, "");
      const s = (def.size / 100) * (p.scale || 1);
      const flip = p.flip ? -1 : 1;
      const grp = svgEl("g", {
        transform: `translate(${p.x} ${p.y}) rotate(${p.rotation || 0}) scale(${s * flip} ${s})`,
        opacity: p.opacity ?? 1,
        "data-id": p.id, "data-kind": "prop",
      });
      grp.innerHTML = body;
      g.appendChild(grp);
    }
    if (defs.length) this.defs.insertAdjacentHTML("beforeend", defs.join(""));
  }

  renderLabels(L) {
    const g = this.layers.labels;
    g.innerHTML = "";
    g.style.display = L.layers.labels ? "" : "none";
    for (const l of L.labels) {
      const grp = svgEl("g", { "data-id": l.id, "data-kind": "label" });
      const size = l.size || 28;
      const w = Math.max(30, l.text.length * size * 0.62 + 24);
      const h = size * 1.5;
      if (l.bg && l.bg !== "none") {
        grp.appendChild(svgEl("rect", { x: l.x - w / 2, y: l.y - h / 2, width: w, height: h, rx: h / 2, fill: l.bg, opacity: 0.85 }));
      }
      const t = svgEl("text", { x: l.x, y: l.y, "text-anchor": "middle", "dominant-baseline": "middle", "font-size": size, "font-weight": 800, fill: l.color || "#fff", "pointer-events": "none" });
      t.textContent = l.text;
      grp.appendChild(t);
      g.appendChild(grp);
    }
  }

  renderNotes(L) {
    const g = this.layers.notes;
    g.innerHTML = "";
    g.style.display = L.layers.notes ? "" : "none";
    L.notes.forEach((n, i) => {
      const grp = svgEl("g", { transform: `translate(${n.x} ${n.y})`, "data-id": n.id, "data-kind": "note" });
      grp.innerHTML = `
        <path d="M0 26 C -14 12 -18 4 -18 -4 A18 18 0 1 1 18 -4 C 18 4 14 12 0 26 Z" fill="#fbbf24" stroke="#92400e" stroke-width="2.5"/>
        <circle cx="0" cy="-4" r="11" fill="#fff7ed"/>
        <text x="0" y="-3" text-anchor="middle" dominant-baseline="middle" font-size="14" font-weight="800" fill="#92400e" pointer-events="none">${i + 1}</text>`;
      g.appendChild(grp);
    });
  }

  renderGrid(L) {
    const g = this.layers.grid;
    g.innerHTML = "";
    if (!store.showGrid) return;
    g.appendChild(svgEl("rect", { x: 0, y: 0, width: L.world.width, height: L.world.height, fill: "url(#grid-pat-fine)" }));
    g.appendChild(svgEl("rect", { x: 0, y: 0, width: L.world.width, height: L.world.height, fill: "url(#grid-pat)" }));
    g.appendChild(svgEl("rect", { x: 0, y: 0, width: L.world.width, height: L.world.height, fill: "none", stroke: "#ffffff55", "stroke-width": 3 }));
  }

  renderOverlay() {
    const g = this.layers.overlay;
    g.innerHTML = "";
    const sel = store.selectedObject();
    if (sel && store.selection.kind !== "spline") {
      const bb = this.bboxFor(store.selection.kind, sel);
      if (bb) {
        g.appendChild(svgEl("rect", { x: bb.x - 8, y: bb.y - 8, width: bb.w + 16, height: bb.h + 16, fill: "none", stroke: "#a3e635", "stroke-width": 2.5, "stroke-dasharray": "10 6", rx: 6, "pointer-events": "none" }));
      }
    }
    // live draft previews
    if (this.draft) {
      const d = this.draft;
      if (d.kind === "spline" && d.points.length) {
        const st = splineStyleById(d.style) || SPLINE_STYLES_FALLBACK;
        const path = smoothPath(d.points, d.closed);
        g.appendChild(svgEl("path", { d: path, fill: "none", stroke: st.edge, "stroke-width": d.width + 10, "stroke-linecap": "round", opacity: 0.7, "pointer-events": "none" }));
        g.appendChild(svgEl("path", { d: path, fill: "none", stroke: st.color, "stroke-width": d.width, "stroke-linecap": "round", opacity: 0.85, "pointer-events": "none" }));
        for (const p of d.points) g.appendChild(svgEl("circle", { cx: p.x, cy: p.y, r: 8, fill: "#a3e635", stroke: "#0b0d10", "stroke-width": 2.5, "pointer-events": "none" }));
        if (d.points.length > 1) {
          const last = d.points[d.points.length - 1];
          g.appendChild(svgEl("circle", { cx: last.x, cy: last.y, r: 14, fill: "none", stroke: "#a3e635", "stroke-width": 2, "stroke-dasharray": "5 5", "pointer-events": "none" }));
        }
      } else if (d.kind === "terrain" && d.points.length) {
        const type = terrainById(d.type) || TERRAIN_TYPES_FALLBACK;
        g.appendChild(svgEl("path", { d: pointsToPath(d.points), fill: "none", stroke: type.color, "stroke-width": d.width, "stroke-linecap": "round", opacity: 0.6, "pointer-events": "none" }));
      } else if (d.kind === "zone") {
        if (d.shape === "circle") {
          g.appendChild(svgEl("circle", { cx: d.x, cy: d.y, r: d.r, fill: d.color, opacity: 0.2, stroke: d.color, "stroke-width": 3, "stroke-dasharray": "12 8", "pointer-events": "none" }));
        } else if (d.w > 2 && d.h > 2) {
          g.appendChild(svgEl("rect", { x: d.x, y: d.y, width: d.w, height: d.h, fill: d.color, opacity: 0.2, stroke: d.color, "stroke-width": 3, "stroke-dasharray": "12 8", rx: 8, "pointer-events": "none" }));
        }
      }
    }
  }

  bboxFor(kind, obj) {
    if (kind === "prop") {
      const def = propById(obj.type);
      const s = def ? (def.size / 100) * (obj.scale || 1) : 1;
      const half = 55 * s;
      return { x: obj.x - half, y: obj.y - half, w: half * 2, h: half * 2 };
    }
    if (kind === "zone") {
      return obj.shape === "circle"
        ? { x: obj.x - obj.r, y: obj.y - obj.r, w: obj.r * 2, h: obj.r * 2 }
        : { x: obj.x, y: obj.y, w: obj.w, h: obj.h };
    }
    if (kind === "label") {
      const size = obj.size || 28;
      const w = Math.max(30, obj.text.length * size * 0.62 + 24);
      return { x: obj.x - w / 2, y: obj.y - size, w, h: size * 2 };
    }
    if (kind === "note") return { x: obj.x - 22, y: obj.y - 26, w: 44, h: 52 };
    if (kind === "terrain" || kind === "spline") {
      if (!obj.points?.length) return null;
      const xs = obj.points.map((p) => p.x), ys = obj.points.map((p) => p.y);
      const pad = (obj.width || 40) / 2 + 10;
      return { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + pad * 2, h: Math.max(...ys) - Math.min(...ys) + pad * 2 };
    }
    return null;
  }

  applyView() {
    const { x, y, scale } = store.view;
    this.world.setAttribute("viewBox", `${-x / scale} ${-y / scale} ${this.world.clientWidth / scale} ${this.world.clientHeight / scale}`);
  }

  renderMinimap() {
    const cv = $("minimap");
    if (!cv) return;
    const ctx = cv.getContext("2d");
    const { width: W, height: H, background } = store.level.world;
    const k = 160 / Math.max(W, H);
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 160, 160);
    ctx.fillStyle = "#b08968";
    for (const s of store.level.splines) {
      if (s.points.length < 2) continue;
      ctx.strokeStyle = "#b08968";
      ctx.lineWidth = Math.max(1, s.width * k * 0.6);
      ctx.beginPath();
      s.points.forEach((p, i) => (i ? ctx.lineTo(p.x * k, p.y * k) : ctx.moveTo(p.x * k, p.y * k)));
      ctx.stroke();
    }
    ctx.fillStyle = "#2d6a4f";
    for (const p of store.level.props) {
      const def = propById(p.type);
      const r = Math.max(1.5, (def ? def.size / 2 : 20) * (p.scale || 1) * k);
      ctx.beginPath();
      ctx.arc(p.x * k, p.y * k, r, 0, 7);
      ctx.fill();
    }
    // viewport rect
    const vp = this.world.getAttribute("viewBox")?.split(" ").map(Number);
    if (vp) {
      ctx.strokeStyle = "#a3e635";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(vp[0] * k, vp[1] * k, vp[2] * k, vp[3] * k);
    }
  }
}

const TERRAIN_TYPES_FALLBACK = { color: "#b08968", dark: "#8a6a4a" };
const SPLINE_STYLES_FALLBACK = { color: "#b08968", edge: "#8a6a4a", center: null, flow: false };
