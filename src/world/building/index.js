// Building assembly: collects parts from all generators, owns the two
// timeline mappings (global stage → local progress, global damage → local
// blast damage), plus the construction crane / hoist / safety netting.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PartSet, G, mat } from '../parts.js';
import { getMaterials } from '../materials.js';
import { Rng, clamp, lerp } from '../../core/rng.js';
import { LAYOUT } from '../layout.js';
import { timeline, metrics, damageThresholds, buildStructure } from './structure.js';
import { buildFacade } from './facade.js';
import { buildInterior } from './interior.js';
import { buildRoof } from './roof.js';
import { buildMEP } from './mep.js';

/* ------------------------------------------------------------ crane helper */

function trussGeo(len, w = 0.95, chord = 0.11) {
  const parts = [];
  const h = w / 2 - chord / 2;
  for (const [y, z] of [[h, h], [h, -h], [-h, h], [-h, -h]]) {
    parts.push(G.box.clone().applyMatrix4(mat(0, y, z, len, chord, chord)));
  }
  const n = Math.max(2, Math.round(len / 1.35));
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + (i * len) / n;
    // rungs on both vertical planes
    parts.push(G.box.clone().applyMatrix4(mat(x, 0, h, 0.07, w, 0.07)));
    parts.push(G.box.clone().applyMatrix4(mat(x, 0, -h, 0.07, w, 0.07)));
    parts.push(G.box.clone().applyMatrix4(mat(x, h, 0, 0.07, 0.07, w)));
    parts.push(G.box.clone().applyMatrix4(mat(x, -h, 0, 0.07, 0.07, w)));
    if (i < n) {
      const seg = len / n;
      const ang = Math.atan2(w, seg);
      const dl = Math.hypot(w, seg);
      const d1 = G.box.clone().applyMatrix4(mat(x + seg / 2, 0, 0, dl, 0.06, 0.06, 0, 0, ang));
      const d2 = G.box.clone().applyMatrix4(mat(x + seg / 2, 0, 0, dl, 0.06, 0.06, 0, 0, -ang));
      // rotate the diagonals into the vertical plane (they lie in XY now)
      d1.applyMatrix4(mat(0, 0, h, 1, 1, 1));
      d2.applyMatrix4(mat(0, 0, -h, 1, 1, 1));
      parts.push(d1, d2);
    }
  }
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return g;
}

function buildCrane(def, m, rng) {
  const group = new THREE.Group();
  const topY = m.ceil(def.floors - 1);
  const mastH = topY + 14 + rng.range(0, 10);
  const mastW = 1.6;

  const mastGeo = trussGeo(mastH, mastW, 0.13);
  mastGeo.rotateZ(Math.PI / 2); // vertical
  mastGeo.translate(0, mastH / 2, 0);
  const mast = new THREE.Mesh(mastGeo, getMaterials().craneYellow);
  mast.castShadow = true;
  group.add(mast);

  const jibLen = Math.max(def.w, def.d) * 0.72 + 14;
  const jibGroup = new THREE.Group();
  jibGroup.position.y = mastH - 1.2;
  const jibGeo = trussGeo(jibLen, 1.15, 0.1);
  jibGeo.translate(jibLen / 2 - 3, 0, 0);
  const jib = new THREE.Mesh(jibGeo, getMaterials().craneYellow);
  jib.castShadow = true;
  jibGroup.add(jib);

  // counter-jib + weights
  const cjLen = jibLen * 0.38;
  const cjGeo = trussGeo(cjLen, 1.05, 0.1);
  cjGeo.rotateY(Math.PI);
  cjGeo.translate(-(cjLen / 2 + 2.4), 0, 0);
  const cj = new THREE.Mesh(cjGeo, getMaterials().craneYellow);
  cj.castShadow = true;
  jibGroup.add(cj);
  const cw = new THREE.Mesh(G.box.clone().applyMatrix4(mat(-(cjLen + 2.6), 0.2, 0, 2.6, 1.6, 2.4)),
    getMaterials().concreteFin);
  cw.castShadow = true;
  jibGroup.add(cw);

  // operator cab
  const cab = new THREE.Mesh(G.box.clone().applyMatrix4(mat(2.2, -1.6, 0, 1.6, 1.7, 1.5)),
    getMaterials().craneYellow);
  cab.castShadow = true;
  jibGroup.add(cab);

  // tower head + tie bars
  const head = new THREE.Mesh(G.box.clone().applyMatrix4(mat(0, 3.4, 0, 0.35, 6.8, 0.35)),
    getMaterials().craneYellow);
  jibGroup.add(head);
  for (const s of [-1, 1]) {
    const tieLen = Math.hypot(jibLen * 0.55, 5.6);
    const tie = new THREE.Mesh(
      G.box.clone().applyMatrix4(mat(s * jibLen * 0.28, 3.2 - 1.1, 0, tieLen, 0.09, 0.09, 0, 0, s * Math.atan2(5.4, jibLen * 0.55))),
      getMaterials().steelDark);
    jibGroup.add(tie);
  }

  // trolley + cable + hook
  const trolley = new THREE.Group();
  const trolleyBox = new THREE.Mesh(G.box.clone().applyMatrix4(mat(0, -0.75, 0, 1.1, 0.5, 1.1)),
    getMaterials().steelDark);
  trolley.add(trolleyBox);
  const cableGeo = G.box.clone().applyMatrix4(mat(0, -8, 0, 0.05, 16, 0.05));
  const cable = new THREE.Mesh(cableGeo, getMaterials().steelDark);
  trolley.add(cable);
  const hook = new THREE.Mesh(G.box.clone().applyMatrix4(mat(0, -16.4, 0, 0.8, 1.0, 0.5)),
    getMaterials().craneYellow);
  trolley.add(hook);
  jibGroup.add(trolley);

  group.add(jibGroup);

  // position at lot edge, opposite the entrance side
  const side = [1, 0, 3, 2][def.entrance]; // opposite
  const ox = side === 2 ? def.w / 2 + 3.2 : side === 3 ? -def.w / 2 - 3.2 : 0;
  const oz = side === 0 ? def.d / 2 + 3.2 : side === 1 ? -def.d / 2 - 3.2 : 0;
  group.position.set(ox, 0, oz);

  return { group, jibGroup, trolley, phase: rng.range(0, Math.PI * 2), mastH };
}

/* --------------------------------------------------------------- Building */

export class Building {
  /**
   * @param {object} def layout definition
   * @param {object} ctx { gz: {x,z}, extent }
   */
  constructor(def, ctx) {
    this.def = def;
    this.group = new THREE.Group();
    this.group.position.set(def.cx, 0, def.cz);
    this.group.name = `bldg-${def.id}`;

    const mats = getMaterials();
    const rng = new Rng(def.seed);
    this.rng = rng;

    // blast exposure in local damage space
    const dx = ctx.gz.x - def.cx, dz = ctx.gz.z - def.cz;
    const dist = Math.hypot(dx, dz) || 1;
    def.blast = clamp(1.32 - dist / (ctx.extent * 0.62), 0.16, 1.32);
    def.toGZ = { x: dx / dist, z: dz / dist };

    // entrance faces the nearest road
    {
      const hx = def.cell.cx, hz = def.cell.cz, half = LAYOUT.PITCH / 2;
      const d = [
        Math.abs(hz + half - def.cz), // +Z road
        Math.abs(def.cz - (hz - half)), // −Z road
        Math.abs(hx + half - def.cx), // +X road
        Math.abs(def.cx - (hx - half)), // −X road
      ];
      def.entrance = d.indexOf(Math.min(...d));
    }

    this.tl = timeline(def);
    this.m = metrics(def);
    this.th = damageThresholds(rng);
    this.sets = [];
    this._bp = -1; this._bd = -1;

    const B = {
      part: (k, geo, mt, items, opts) => this.#part(k, geo, mt, items, opts),
      unique: (k, geo, mt, items, opts) => this.#part(k, geo, mt, items, opts),
      tl: this.tl, m: this.m, th: this.th, rnd: rng,
      toGZ: def.toGZ, matM: mats, def,
    };
    this.B = B;

    buildStructure(def, B);
    buildFacade(def, B);
    buildInterior(def, B);
    buildRoof(def, B);
    buildMEP(def, B);
    this.#buildSiteExtras(def, B, rng);

    // realize part sets — merge anything sharing geometry + material + flags
    const canon = new Map();
    for (const [key, e] of this._parts) {
      const o = e.opts || {};
      const mk = `${e.geo.uuid}|${e.mat.uuid}|${o.xray ? 1 : 0}|${o.castShadow === false ? 0 : 1}|${o.renderOrder ?? 0}`;
      let m = canon.get(mk);
      if (!m) {
        m = {
          geo: e.geo, mat: e.mat, items: [],
          opts: {
            xray: o.xray === true,
            castShadow: o.castShadow !== false,
            renderOrder: o.renderOrder,
          },
          keys: [],
        };
        canon.set(mk, m);
      }
      m.items.push(...e.items);
      m.keys.push(key);
    }
    for (const [mk, m] of canon) {
      const ps = new PartSet(m.keys.join('+'), m.geo, m.mat, m.items, m.opts);
      ps.lodDist = lodFor(ps.name);
      this.sets.push(ps);
      this.group.add(ps.mesh);
      void mk;
    }
    this._parts = null;

    /* construction crane (visible only mid-sequence) */
    if (def.floors >= 6) {
      this.crane = buildCrane(def, this.m, rng);
      this.crane.group.visible = false;
      this.group.add(this.crane.group);
    }

    /* construction hoist riding the facade */
    this.#buildHoist(def, B2(def, this.m, rng), mats);

    this.update(1, 0, { force: true });
  }

  #part(key, geo, mt, items, opts) {
    if (!items || items.length === 0) return;
    if (!this._parts) this._parts = new Map();
    let e = this._parts.get(key);
    if (!e) {
      e = { geo, mat: mt, items: [], opts: opts || {} };
      this._parts.set(key, e);
    }
    e.items.push(...items);
  }

  /** Safety netting + hoist rail follow the active construction front. */
  #buildSiteExtras(def, B, rng) {
    const { tl, m, th, matM } = B;
    const { F, yFloor, ceil, wAt, dAt } = m;
    const netItems = [];

    for (let f = 1; f < F; f++) {
      const y0 = yFloor(f), y1 = ceil(f);
      const w = wAt(f), d = dAt(f);
      const cIn = tl.colIn(f), fIn = tl.facadeIn(f);
      for (const sd of [
        { px: 0, pz: d / 2, ry: 0, len: w },
        { px: 0, pz: -d / 2, ry: Math.PI, len: w },
        { px: w / 2, pz: 0, ry: Math.PI / 2, len: d },
        { px: -w / 2, pz: 0, ry: -Math.PI / 2, len: d },
      ]) {
        netItems.push({
          m: mat(sd.px, (y0 + y1) / 2, sd.pz, sd.len, (y1 - y0) - 0.6, 0.04, sd.ry),
          stageIn: cIn + 0.02, stageOut: fIn, soot: 0.3,
        });
      }
    }
    B.part('nets', G.box, matM.safetyNet, netItems, { castShadow: false });

    // material stockpiles on the site during construction
    const stockItems = [];
    const spots = 6;
    for (let i = 0; i < spots; i++) {
      const a = rng.range(0, Math.PI * 2);
      const rr = Math.min(def.w, def.d) * 0.5 + rng.range(1.5, 4);
      const x = Math.cos(a) * rr * 0.8, z = Math.sin(a) * rr * 0.8;
      if (Math.abs(x) > def.w / 2 + 5 || Math.abs(z) > def.d / 2 + 5) continue;
      const kind = i % 3;
      if (kind === 0) {
        stockItems.push({ // pallet stack
          m: mat(x, 0.65, z, 1.4, 1.3, 1.1, rng.range(0, 3)),
          stageIn: 0.1, stageOut: 0.88, soot: 0.4,
          color: { r: 0.8, g: 0.72, b: 0.5 },
        });
      } else if (kind === 1) { // pipe bundle
        stockItems.push({
          m: mat(x, 0.4, z, 1.6, 0.8, 1.6, rng.range(0, 3)),
          stageIn: 0.12, stageOut: 0.88, soot: 0.45,
          color: { r: 0.55, g: 0.58, b: 0.62 },
        });
      } else { // site container
        stockItems.push({
          m: mat(x, 1.3, z, 3.2, 2.6, 2.4, rng.range(0, 3)),
          stageIn: 0.08, stageOut: 0.9, soot: 0.5,
          color: { r: 0.3 + rng.float() * 0.5, g: 0.45, b: 0.5 },
        });
      }
    }
    B.part('stockpile', G.box, matM.container, stockItems, { soot: true });

    // chain-link fence around the lot while under construction
    const fenceItems = [];
    const fw = def.w / 2 + 2.4, fd = def.d / 2 + 2.4;
    const seg = 4.2;
    const perim = [
      { px: 0, pz: fd, ry: 0, len: fw * 2 },
      { px: 0, pz: -fd, ry: Math.PI, len: fw * 2 },
      { px: fw, pz: 0, ry: Math.PI / 2, len: fd * 2 },
      { px: -fw, pz: 0, ry: -Math.PI / 2, len: fd * 2 },
    ];
    for (let sdx = 0; sdx < perim.length; sdx++) {
      const sd = perim[sdx];
      const n = Math.max(2, Math.round(sd.len / seg));
      for (let i = 0; i < n; i++) {
        const t = -sd.len / 2 + (i + 0.5) * (sd.len / n);
        // leave a gate gap on the entrance side
        if (sdx === def.entrance && Math.abs(t) < 3.4) continue;
        const c = Math.cos(sd.ry), s = Math.sin(sd.ry);
        fenceItems.push({
          m: mat(sd.px + t * c, 1.05, sd.pz - t * s, sd.len / n - 0.1, 2.1, 0.06, sd.ry),
          stageIn: 0.035, stageOut: 0.9, soot: 0.45,
        });
      }
    }
    B.part('fence', G.box, matM.fence, fenceItems, { castShadow: false });

    void th;
  }

  #buildHoist(def, B, mats) {
    const { tl, m } = B;
    const topY = m.ceil(def.floors - 1);
    const side = def.entrance === 2 ? 3 : def.entrance === 3 ? 2 : def.entrance === 0 ? 1 : 0;
    const sdList = [
      { px: 0, pz: def.d / 2 + 0.5, ry: 0 },
      { px: 0, pz: -def.d / 2 - 0.5, ry: Math.PI },
      { px: def.w / 2 + 0.5, pz: 0, ry: Math.PI / 2 },
      { px: -def.w / 2 - 0.5, pz: 0, ry: -Math.PI / 2 },
    ];
    const sd = sdList[side];

    // rail mast attached to the facade
    const rail = new THREE.Mesh(
      G.box.clone().applyMatrix4(mat(sd.px, topY / 2, sd.pz, 0.35, topY, 0.35, sd.ry)),
      mats.steelDark);
    rail.visible = false;
    this.group.add(rail);
    this.hoistRail = rail;

    // moving car
    const car = new THREE.Group();
    const body = new THREE.Mesh(
      G.box.clone().applyMatrix4(mat(0, 0, 0, 1.5, 2.2, 1.6)),
      mats.container);
    body.castShadow = true;
    car.add(body);
    const cage = new THREE.Mesh(
      G.box.clone().applyMatrix4(mat(0, 0, 0, 1.6, 2.3, 1.7)),
      mats.fence);
    car.add(cage);
    car.position.set(sd.px, 4, sd.pz);
    car.rotation.y = sd.ry;
    car.visible = false;
    this.group.add(car);
    this.hoistCar = car;
    this.hoistTop = topY;
    this.hoistPhase = this.rng.range(0, Math.PI * 2);
    void tl;
  }

  /* ------------------------------------------------------------ timelines */

  progressOf(globalStage) {
    const o = this.def.offset;
    return clamp((globalStage - o) / (1 - o), 0, 1);
  }

  damageOf(globalDamage) {
    if (globalDamage <= 0) return 0;
    return clamp(globalDamage * this.def.blast + this.def.dmgNoise, 0, 1.35);
  }

  update(globalStage, globalDamage, opts = {}) {
    const bp = this.progressOf(globalStage);
    const bd = this.damageOf(globalDamage);
    // x-ray rebar is heavy: only reveal it for buildings near the camera
    let dist = Infinity;
    if (opts.camera) {
      const c = opts.camera.position;
      dist = Math.hypot(c.x - this.def.cx, c.z - this.def.cz, c.y * 0.6);
    }
    let xr = opts.xray === true;
    if (xr && opts.camera) xr = dist < 460;

    const changed = opts.force || bp !== this._bp || bd !== this._bd || xr !== this._bx;
    if (changed) {
      this._bp = bp; this._bd = bd; this._bx = xr;
      const o = { xray: xr, force: true };
      for (const ps of this.sets) ps.update(bp, bd, o);

      // crane lifecycle
      if (this.crane) {
        this.crane.group.visible = bp > 0.13 && bp < 0.945 && bd < 0.45;
      }
      if (this.hoistRail) {
        const active = bp > 0.3 && bp < 0.86 && bd < 0.4;
        this.hoistRail.visible = active;
        this.hoistCar.visible = active;
      }
    }

    // distance LOD runs every frame — the camera moves even when the
    // construction / damage state does not
    const far = Math.hypot(opts.camera ? opts.camera.position.x - this.def.cx : 1e9, 0, 0);
    void far;
    for (const ps of this.sets) {
      ps.mesh.visible = ps.hasContent && dist < ps.lodDist;
    }
  }

  animate(t) {
    if (this.crane && this.crane.group.visible) {
      const { jibGroup, trolley, phase } = this.crane;
      jibGroup.rotation.y = phase + Math.sin(t * 0.05 + phase) * 1.4;
      const swing = Math.sin(t * 0.11 + phase);
      trolley.position.x = 8 + swing * 10;
      const drop = 12 + (Math.sin(t * 0.17 + phase) * 0.5 + 0.5) * 10;
      trolley.children[1].scale.y = drop / 16;
      trolley.children[1].position.y = -drop / 2;
      trolley.children[2].position.y = -drop - 0.5;
    }
    if (this.hoistCar && this.hoistCar.visible) {
      const y = 3 + (Math.sin(t * 0.24 + this.hoistPhase) * 0.5 + 0.5) * Math.max(4, this.hoistTop - 8);
      this.hoistCar.position.y = y;
    }
  }

  dispose() {
    for (const ps of this.sets) {
      ps.mesh.geometry.dispose();
      this.group.remove(ps.mesh);
    }
    this.group.traverse((o) => {
      if (o.isMesh && o.geometry && !o.geometry._shared) o.geometry.dispose();
    });
  }
}

function B2(def, m, rng) {
  return { def, m, rng, tl: timeline(def) };
}

/** Camera distance beyond which a part set is culled (draw-call LOD). */
function lodFor(name) {
  if (name.startsWith('lobby') || name.startsWith('signage')) return 340;
  if (/^(risers|branches|ducts|ductBranch|conduit|sprinkler|partitions|stockpile|lobby)/.test(name)) return 700;
  if (/^(forms|soffits|beamBars|slabRebar|capRebar|coreRebar|starters|nets|hatch|vents|louvers|acUnits|tanks|beacon)/.test(name)) return 1400;
  return Infinity;
}
