/**
 * T78 — Scrap Basin realtime shanty/shack variation builders.
 *
 * Five new architectural studies beyond T73–T77, built as detailed three.js
 * geometry for the realtime AAA viewer in index.html:
 *
 *   A  SiloHouse          — corrugated grain silo with wrap-around stilt deck
 *   B  GantryLift         — container slung under a salvaged gantry crane
 *   C  BusDweller         — retired transit bus on cinder blocks + roof deck
 *   D  ScrapChapel        — salvaged-sheet nave with belfry steeple
 *   E  TerracedSwitchback — three cascading floor levels, switchback stairs
 *
 * All builders are pure functions of (materials, assets) so the same code
 * runs in the browser viewer and in the Node stats harness
 * (tools_t78_stats.mjs). Geometry is deterministic via a seeded RNG.
 *
 * Textures: 7 real 4K Quixel Megascans downloaded from Google Drive and
 * re-encoded by tools_process_drive_textures.py into textures_web/.
 * Each scan carries its real-world tiling (physicalSize from the Quixel
 * JSON) and a rib profile measured from its normal map, so the modeled
 * corrugation period matches the texture exactly — no beating.
 */

import * as THREE from './vendor/three/three.module.js';

/* ------------------------------------------------------------------ utils */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const DEG = Math.PI / 180;

/**
 * Per-scan physical profile. `tile` is the Quixel physicalSize in metres;
 * `ribPeriod`/`ribAmp` were measured from each normal map's autocorrelation
 * (fundamental peak converted through the tile size). null = flat sheet.
 */
const SET_PROFILE = {
  corrugated_sin: { tile: 1.0, ribPeriod: 0.0553, ribAmp: 0.0075 },
  corrugated_rib: { tile: 1.0, ribPeriod: 0.252, ribAmp: 0.019 },
  standing_seam: { tile: 1.0, ribPeriod: 0.125, ribAmp: 0.011 },
  corten: { tile: 2.0, ribPeriod: 0.105, ribAmp: 0.009 },
  rust_galv: { tile: 2.0, ribPeriod: null, ribAmp: 0 },
  painted_peel: { tileU: 2.0, tileV: 1.0, ribPeriod: null, ribAmp: 0 },
  green_blister: { tile: 1.0, ribPeriod: null, ribAmp: 0 },
};

const SET_KEYS = Object.keys(SET_PROFILE);

/* ------------------------------------------------------- material library */

/**
 * Build the shared material library from loaded textures.
 * `tex` maps setKey -> { albedo, normal, rough, ao, metal } (THREE.Texture)
 * for the seven scans plus { ground, timber, procedural sets }.
 */
export function makeMatLib(tex) {
  const cache = new Map();

  function cloneTex(t, rot, repU, repV) {
    const c = t.clone();
    c.needsUpdate = true;
    if (rot) { c.rotation = rot; c.center.set(0.5, 0.5); }
    if (repU !== 1 || repV !== 1) c.repeat.set(repU, repV);
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    return c;
  }

  /** PBR panel material from one of the seven Drive scan sets. */
  function metal(key, opts = {}) {
    const { rot = 0, repU = 1, repV = 1, tint = 0xffffff, roughMul = 1,
      metalOverride = null, normalScale = 1.15, envInt = 0.85 } = opts;
    const ck = `m|${key}|${rot}|${repU}|${repV}|${tint}|${roughMul}|`
      + `${metalOverride}|${normalScale}|${envInt}`;
    if (cache.has(ck)) return cache.get(ck);
    const s = tex[key];
    const m = new THREE.MeshStandardMaterial({
      color: tint,
      map: cloneTex(s.albedo, rot, repU, repV),
      normalMap: cloneTex(s.normal, rot, repU, repV),
      roughnessMap: cloneTex(s.rough, rot, repU, repV),
      roughness: roughMul,
      metalness: metalOverride != null ? metalOverride : 0.0,
      metalnessMap: (metalOverride == null && s.metal)
        ? cloneTex(s.metal, rot, repU, repV) : null,
      aoMap: s.ao ? cloneTex(s.ao, rot, repU, repV) : null,
      aoMapIntensity: 0.9,
      normalScale: new THREE.Vector2(normalScale, normalScale),
      envMapIntensity: envInt,
      side: THREE.FrontSide,
    });
    if (m.aoMap) m.aoMap.channel = 0;
    m.name = ck;
    m.userData.profile = SET_PROFILE[key];
    m.userData.setKey = key;
    cache.set(ck, m);
    return m;
  }

  /** Two-sided sheet (interior faces visible under eaves). */
  function sheet(key, opts = {}) {
    const base = metal(key, opts);
    const dblKey = `${base.name}|dbl`;
    if (cache.has(dblKey)) return cache.get(dblKey);
    const c = base.clone();
    c.side = THREE.DoubleSide;
    c.name = dblKey;
    c.userData = base.userData;
    cache.set(dblKey, c);
    return c;
  }

  function std(name, params) {
    if (cache.has(name)) return cache.get(name);
    const m = new THREE.MeshStandardMaterial(params);
    m.name = name;
    cache.set(name, m);
    return m;
  }

  const M = {
    metal, sheet, std, cache, profile: SET_PROFILE,

    wallSin: (o) => sheet('corrugated_sin', o),
    wallRib: (o) => sheet('corrugated_rib', o),
    wallSeam: (o) => sheet('standing_seam', o),
    wallGalv: (o) => sheet('rust_galv', o),
    wallCorten: (o) => sheet('corten', o),
    wallPeel: (o) => sheet('painted_peel', o),
    wallGreen: (o) => sheet('green_blister', o),

    get wood() {
      return std('wood', {
        map: tex.timber.albedo, normalMap: tex.timber.normal,
        roughnessMap: tex.timber.rough, roughness: 1.0, metalness: 0.0,
        normalScale: new THREE.Vector2(0.9, 0.9), envMapIntensity: 0.55,
      });
    },
    get woodDark() {
      return std('woodDark', {
        map: tex.timber.albedo, normalMap: tex.timber.normal,
        roughnessMap: tex.timber.rough, roughness: 1.0, metalness: 0.0,
        color: 0x9a8f80, normalScale: new THREE.Vector2(0.9, 0.9),
        envMapIntensity: 0.5,
      });
    },
    get concrete() {
      return std('concrete', {
        map: tex.concrete.albedo, normalMap: tex.concrete.normal,
        roughnessMap: tex.concrete.rough, roughness: 1.0, metalness: 0.0,
        normalScale: new THREE.Vector2(0.8, 0.8), envMapIntensity: 0.5,
      });
    },
    get ground() {
      return std('ground', {
        map: tex.ground.albedo, normalMap: tex.ground.normal,
        roughnessMap: tex.ground.rough, roughness: 1.0, metalness: 0.0,
        normalScale: new THREE.Vector2(1.4, 1.4), envMapIntensity: 0.45,
      });
    },
    get steel() {
      return std('steel', {
        color: 0x464b50, roughness: 0.55, metalness: 0.85,
        envMapIntensity: 0.9,
      });
    },
    get steelBare() {
      return std('steelBare', {
        color: 0x9aa2a8, roughness: 0.42, metalness: 0.95,
        envMapIntensity: 1.0,
      });
    },
    get steelRust() {
      return std('steelRust', {
        color: 0x6e4a33, roughness: 0.78, metalness: 0.55,
        envMapIntensity: 0.7,
      });
    },
    get glass() {
      return std('glass', {
        color: 0x101418, roughness: 0.12, metalness: 0.0,
        envMapIntensity: 1.6,
      });
    },
    get interior() {
      return std('interior', {
        color: 0x070605, roughness: 1.0, metalness: 0.0,
        envMapIntensity: 0.12,
      });
    },
    get rubber() {
      return std('rubber', {
        color: 0x17181a, roughness: 0.92, metalness: 0.0,
        envMapIntensity: 0.4,
      });
    },
    get hub() {
      return std('hub', {
        color: 0x81878c, roughness: 0.45, metalness: 0.9,
        envMapIntensity: 0.9,
      });
    },
  };
  return M;
}

export { SET_PROFILE, SET_KEYS };

/* ------------------------------------------------------- geometry helpers */

/** Axis-aligned box convenience. */
function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function profileOf(mat) {
  return (mat && mat.userData && mat.userData.profile) || null;
}

/**
 * Corrugated wall panel in the XY plane: ribs run along Y (texture image-Y),
 * displacement varies with X. Phase-locked to the UV origin so modeled
 * crests land exactly on the normal-map crests.
 */
function sinSheet(w, h, mat, opts = {}) {
  const prof = profileOf(mat);
  const tileU = (prof && (prof.tileU || prof.tile)) || 1.6;
  const tileV = (prof && (prof.tileV || prof.tile)) || 1.6;
  const period = (opts.period != null) ? opts.period
    : (prof && prof.ribPeriod) || 0.108;
  const amp = (opts.amp != null) ? opts.amp
    : (prof && prof.ribAmp) || 0.011;
  const segPerPeriod = opts.segPerPeriod || 6;
  const n = Math.max(10, Math.round(w / period) * segPerPeriod);
  const pos = new Float32Array((n + 1) * 2 * 3);
  const nor = new Float32Array((n + 1) * 2 * 3);
  const uv = new Float32Array((n + 1) * 2 * 2);
  const idx = [];
  const k = (Math.PI * 2) / period;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = -w / 2 + t * w;
    const phase = x + w / 2;                 // 0 at the left edge (matches UV)
    const z = amp * Math.sin(k * phase);
    const dz = amp * k * Math.cos(k * phase);
    const nl = Math.hypot(1, dz);
    for (let r = 0; r < 2; r++) {
      const vi = i * 2 + r;
      pos[vi * 3] = x;
      pos[vi * 3 + 1] = r ? h / 2 : -h / 2;
      pos[vi * 3 + 2] = z;
      nor[vi * 3] = dz / nl;
      nor[vi * 3 + 1] = 0;
      nor[vi * 3 + 2] = 1 / nl;
      uv[vi * 2] = (x + w / 2) / tileU;
      uv[vi * 2 + 1] = (r ? h : 0) / tileV;
    }
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Corrugated cylinder (silo drum). Ribs run vertically, phase-locked. */
function sinCylinder(r, h, mat, opts = {}) {
  const prof = profileOf(mat);
  const tile = (prof && (prof.tileU || prof.tile)) || 1.6;
  const period = (opts.period != null) ? opts.period
    : (prof && prof.ribPeriod) || 0.108;
  const amp = (opts.amp != null) ? opts.amp
    : (prof && prof.ribAmp) || 0.011;
  const circ = 2 * Math.PI * r;
  const ribs = Math.max(8, Math.round(circ / period));
  const n = Math.min(960, ribs * 4);
  const pos = new Float32Array((n + 1) * 2 * 3);
  const nor = new Float32Array((n + 1) * 2 * 3);
  const uv = new Float32Array((n + 1) * 2 * 2);
  const idx = [];
  const k = (Math.PI * 2) / period;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const th = t * Math.PI * 2;
    const arc = r * th;                       // distance along circumference
    const dr = amp * Math.sin(k * arc);
    const ddr = amp * k * Math.cos(k * arc);
    const rr = r + dr;
    const cx = Math.cos(th), cz = Math.sin(th);
    const tx = -Math.sin(th), tz = Math.cos(th);
    // normal of radius-modulated cylinder: radial + tilt along tangent
    let ax = cx + (ddr / rr) * tx;
    let az = cz + (ddr / rr) * tz;
    const L = Math.hypot(ax, az);
    ax /= L; az /= L;
    for (let rrow = 0; rrow < 2; rrow++) {
      const vi = i * 2 + rrow;
      pos[vi * 3] = rr * cx;
      pos[vi * 3 + 1] = rrow ? h / 2 : -h / 2;
      pos[vi * 3 + 2] = rr * cz;
      nor[vi * 3] = ax;
      nor[vi * 3 + 1] = 0;
      nor[vi * 3 + 2] = az;
      uv[vi * 2] = arc / tile;
      uv[vi * 2 + 1] = (rrow ? h : 0) / tile;
    }
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Corrugated cone (silo roof). Ribs run down-slope from apex to eave. */
function sinCone(rBase, h, mat, opts = {}) {
  const prof = profileOf(mat);
  const tile = (prof && (prof.tileU || prof.tile)) || 1.6;
  const period = (opts.period != null) ? opts.period
    : (prof && prof.ribPeriod) || 0.108;
  const amp = (opts.amp != null) ? opts.amp
    : (prof && prof.ribAmp) || 0.011;
  const circ = 2 * Math.PI * rBase;
  const ribs = Math.max(8, Math.round(circ / period));
  const n = Math.min(960, ribs * 4);
  const slope = Math.atan2(h, rBase);
  const pos = [], nor = [], uv = [], idx = [];
  const k = (Math.PI * 2) / period;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const th = t * Math.PI * 2;
    const arc = rBase * th;
    const dr = amp * Math.sin(k * arc);
    const ddr = amp * k * Math.cos(k * arc);
    const rr = rBase + dr;
    const cx = Math.cos(th), cz = Math.sin(th);
    const tx = -Math.sin(th), tz = Math.cos(th);
    const ca = Math.cos(slope), sa = Math.sin(slope);
    let ax = sa * cx, ay = ca, az = sa * cz;
    const tilt = (ddr / Math.max(rr, 1e-4)) * ca;
    ax += tilt * tx; az += tilt * tz;
    const L = Math.hypot(ax, ay, az);
    const rows = [{ y: 0, r: rr, v: 1 }, { y: h, r: 0.001, v: 0 }];
    for (let ri = 0; ri < 2; ri++) {
      const row = rows[ri];
      pos.push(row.r * cx, row.y, row.r * cz);
      nor.push(ax / L, ay / L, az / L);
      uv.push(arc / tile, row.v * (Math.hypot(rBase, h) / tile));
    }
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Ribbed quad sheet from four corners: A,B form the cross-rib edge (UV u),
 * A,D runs with the ribs (UV v). Displacement is phase-locked to u=0.
 * Used for every roof slope so ribs run down-slope like real sheeting.
 */
function ribbedQuad(A, B, C, D, mat, opts = {}) {
  const prof = profileOf(mat);
  const tileU = (prof && (prof.tileU || prof.tile)) || 1.6;
  const tileV = (prof && (prof.tileV || prof.tile)) || 1.6;
  const period = (opts.period != null) ? opts.period
    : (prof && prof.ribPeriod) || 0.108;
  const amp = (opts.amp != null) ? opts.amp
    : (prof && prof.ribAmp) || 0.011;
  const alongLen = A.distanceTo(B);
  const ribLen = A.distanceTo(D);
  const segU = Math.max(8, Math.round(alongLen / period) * 6);
  const segV = Math.max(2, Math.round(ribLen / 0.6));
  const e1 = new THREE.Vector3().subVectors(B, A);      // across ribs
  const e2 = new THREE.Vector3().subVectors(D, A);      // with ribs
  const nrm = new THREE.Vector3().crossVectors(e1, e2).normalize();
  if (opts.outward && nrm.dot(opts.outward) < 0) {
    // flip so the face points at `outward`
    return ribbedQuad(A, D, C, B, mat, { ...opts, outward: null });
  }
  const tang = e1.clone().normalize();                   // along A->B
  const k = (Math.PI * 2) / period;
  const pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= segU; i++) {
    const u = i / segU;
    const base = A.clone().addScaledVector(e1, u);
    const phase = u * alongLen;                          // 0 at A edge
    const disp = amp * Math.sin(k * phase);
    const slope = amp * k * Math.cos(k * phase);
    for (let j = 0; j <= segV; j++) {
      const v = j / segV;
      const p = base.clone().addScaledVector(e2, v).addScaledVector(nrm, disp);
      pos.push(p.x, p.y, p.z);
      // normal: face normal tilted by d(disp)/d(along)
      const nn = nrm.clone().addScaledVector(tang, -slope).normalize();
      nor.push(nn.x, nn.y, nn.z);
      uv.push((u * alongLen) / tileU, (v * ribLen) / tileV);
    }
  }
  const row = segV + 1;
  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const a = i * row + j, b = a + row, c = a + 1, d = b + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Box beam spanning two points (stringers, braces, rails). */
function beam(p1, p2, w, h, mat, round = false) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  if (len < 1e-6) return new THREE.Group();
  const geo = round
    ? new THREE.CylinderGeometry(w / 2, w / 2, len, 10)
    : new THREE.BoxGeometry(w, h, len);
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(p1).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(V3(0, 0, 1), dir.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Concrete footing pier. */
function footing(x, z, mat, s = 0.42, h = 0.24, rot = 0) {
  const m = box(s, h, s, mat, x, h / 2, z);
  m.rotation.y = rot;
  return m;
}

/** Deck of parallel planks spanning a rectangle (walkways, porches). */
function plankDeck(g, { x, y, z, w, d, mat, along = 'x', gap = 0.022, th = 0.055 }) {
  const span = along === 'x' ? w : d;
  const n = Math.max(2, Math.round(span / 0.34));
  const step = span / n;
  for (let i = 0; i < n; i++) {
    const t = -span / 2 + step * (i + 0.5);
    const jitter = Math.sin(i * 12.9898) * 0.01;
    if (along === 'x') {
      const plank = box(step - gap, th, d, mat, x + t, y, z);
      plank.rotation.y = jitter;
      g.add(plank);
    } else {
      const plank = box(w, th, step - gap, mat, x, y, z + t);
      plank.rotation.y = jitter;
      g.add(plank);
    }
  }
}

/** Railing along a polyline of [x,z] points. */
function railing(g, pts, { y, h = 1.0, mat, postEvery = 0.72, mid = true, postSec = 0.05 }) {
  const path = pts.map((p) => V3(p[0], y, p[1]));
  for (let s = 0; s < path.length - 1; s++) {
    const a = path[s], b = path[s + 1];
    const seg = new THREE.Vector3().subVectors(b, a);
    const len = seg.length();
    if (len < 1e-5) continue;
    const nPost = Math.max(1, Math.round(len / postEvery));
    for (let i = 0; i <= nPost; i++) {
      if (s > 0 && i === 0) continue;
      const p = a.clone().addScaledVector(seg, i / nPost);
      g.add(box(postSec, h, postSec, mat, p.x, y + h / 2, p.z));
    }
    g.add(beam(a.clone().setY(y + h), b.clone().setY(y + h), 0.05, 0.05, mat));
    if (mid) {
      g.add(beam(a.clone().setY(y + h * 0.52), b.clone().setY(y + h * 0.52),
        0.03, 0.03, mat));
    }
  }
}

/** Open-tread shanty stair flight between two points. */
function stairFlight(p1, p2, opts = {}) {
  const { width = 0.95, steps = 12, treadMat, railMat, rail = true,
    railSide = 1, stringerMat } = opts;
  const g = new THREE.Group();
  const a = V3(...p1), b = V3(...p2);
  const dir = new THREE.Vector3().subVectors(b, a);
  const runLen = Math.hypot(dir.x, dir.z);
  const rise = dir.y;
  if (runLen < 1e-4 || rise < 1e-4) return g;
  const yaw = Math.atan2(dir.x, dir.z);
  const perp = V3(Math.cos(yaw), 0, -Math.sin(yaw));
  const sm = stringerMat || railMat;
  for (const s of [-1, 1]) {
    const off = perp.clone().multiplyScalar(s * (width / 2 - 0.05));
    g.add(beam(a.clone().add(off).setY(a.y + 0.06),
      b.clone().add(off).setY(b.y + 0.06), 0.07, 0.16, sm));
  }
  const riseStep = rise / steps;
  const runStep = runLen / steps;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = a.x + dir.x * t;
    const pz = a.z + dir.z * t;
    const py = a.y + rise * t - 0.02;
    const tread = box(width, 0.05, runStep + 0.05, treadMat, px, py, pz);
    tread.rotation.y = yaw;
    g.add(tread);
  }
  if (rail) {
    const side = perp.clone().multiplyScalar(railSide * (width / 2 - 0.03));
    const ra = a.clone().add(side), rb = b.clone().add(side);
    const nPost = Math.max(2, Math.round(runLen / 0.9));
    for (let i = 0; i <= nPost; i++) {
      const t = i / nPost;
      const p = ra.clone().lerp(rb, t);
      g.add(box(0.045, 1.0, 0.045, railMat, p.x, p.y + 0.56, p.z));
    }
    g.add(beam(ra.clone().setY(ra.y + 1.06), rb.clone().setY(rb.y + 1.06),
      0.045, 0.045, railMat));
  }
  return g;
}

/** Window unit: frame + dark reveal + glass, optional bars or boards. */
function windowUnit(w, h, M, opts = {}) {
  const { bars = 0, boarded = false, frameMat, sillOut = true } = opts;
  const g = new THREE.Group();
  const fm = frameMat || M.woodDark;
  const t = 0.07, d = 0.09;
  g.add(box(w, h, 0.04, M.interior, 0, 0, -0.035));
  const glass = box(w - 0.05, h - 0.05, 0.015, M.glass, 0, 0, -0.012);
  glass.castShadow = false;
  g.add(glass);
  g.add(box(w + t * 2, t, d, fm, 0, h / 2 + t / 2, 0));
  g.add(box(w + t * 2, t, d, fm, 0, -h / 2 - t / 2, 0));
  g.add(box(t, h, d, fm, -w / 2 - t / 2, 0, 0));
  g.add(box(t, h, d, fm, w / 2 + t / 2, 0, 0));
  if (sillOut) g.add(box(w + t * 2 + 0.06, 0.045, 0.16, fm, 0, -h / 2 - t - 0.01, 0.05));
  if (bars) {
    for (let i = 1; i <= bars; i++) {
      const bx = -w / 2 + (w * i) / (bars + 1);
      const bar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.016, h, 8), M.steelBare);
      bar.position.set(bx, 0, 0.03);
      bar.castShadow = true;
      g.add(bar);
    }
    const mid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, w, 8), M.steelBare);
    mid.rotation.z = Math.PI / 2;
    mid.position.set(0, h * 0.18, 0.03);
    g.add(mid);
  }
  if (boarded) {
    for (let i = 0; i < 3; i++) {
      const p = box(w + 0.14, 0.2, 0.03, M.wood,
        0, -h / 3 + i * (h / 3), 0.055);
      p.rotation.z = (i % 2 ? -1 : 1) * (0.045 + i * 0.02);
      g.add(p);
    }
  }
  return g;
}

/** Door leaf + jamb; `ajar` swings the leaf around its hinge. */
function doorUnit(w, h, M, opts = {}) {
  const { leafMat, ajar = 0, frameMat, handle = true } = opts;
  const g = new THREE.Group();
  const fm = frameMat || M.steel;
  const lm = leafMat || M.wood;
  g.add(box(w + 0.14, 0.09, 0.12, fm, 0, h / 2 + 0.045, 0));
  g.add(box(0.09, h + 0.09, 0.12, fm, -w / 2 - 0.045, 0, 0));
  g.add(box(0.09, h + 0.09, 0.12, fm, w / 2 + 0.045, 0, 0));
  g.add(box(w, h, 0.03, M.interior, 0, 0, -0.05));
  const pivot = new THREE.Group();
  pivot.position.set(-w / 2, 0, 0);
  pivot.add(box(w, h, 0.055, lm, w / 2, 0, 0.03));
  pivot.add(box(w * 0.9, 0.09, 0.02, M.woodDark, w / 2, h * 0.3, 0.065));
  pivot.add(box(w * 0.9, 0.09, 0.02, M.woodDark, w / 2, -h * 0.3, 0.065));
  const diag = box(Math.hypot(w, h * 0.6), 0.08, 0.02, M.woodDark, w / 2, 0, 0.065);
  diag.rotation.z = Math.atan2(h * 0.6, w);
  pivot.add(diag);
  if (handle) {
    const knob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.07, 8), M.steelBare);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(w - 0.12, 0, 0.08);
    pivot.add(knob);
  }
  pivot.rotation.y = -ajar;
  g.add(pivot);
  return g;
}

/**
 * Gable roof pair from ribbedQuad: ridges along Z at (cx, cy+rise),
 * eaves overhanging by `eave`. Adds ridge caps, fascia and rafter tails.
 */
function gableRoof(g, { cx, cy, cz, w, len, pitch, mat, trimMat, eave = 0.24,
  rafters = true, rafterMat }) {
  const rise = (w / 2) * Math.tan(pitch);
  const half = w / 2 + eave;
  const eaveY = cy - eave * Math.tan(pitch);
  const out = [];
  for (const s of [-1, 1]) {
    const A = V3(cx, cy + rise, cz - len / 2);       // ridge near
    const B = V3(cx, cy + rise, cz + len / 2);       // ridge far
    const D = V3(cx + s * half, eaveY, cz - len / 2);
    const C = V3(cx + s * half, eaveY, cz + len / 2);
    const outward = V3(s * Math.sin(pitch), Math.cos(pitch), 0);
    g.add(ribbedQuad(A, B, C, D, mat, { outward }));
    if (rafterMat || trimMat) {
      const rm = rafterMat || trimMat;
      const nR = Math.max(3, Math.round(len / 0.55));
      for (let i = 0; i < nR; i++) {
        const z = cz - len / 2 + (len * (i + 0.5)) / nR;
        const raf = box(0.5, 0.07, 0.07, rm,
          cx + s * (w / 2 + eave * 0.4), cy - 0.04, z);
        raf.rotation.z = -s * pitch;
        g.add(raf);
      }
      g.add(box(0.06, 0.17, len + 0.02, rm,
        cx + s * (w / 2 + eave * 0.7), cy - 0.06, cz));
    }
  }
  if (trimMat) {
    for (const s of [-1, 1]) {
      const cap = box(0.34, 0.02, len + 0.1, trimMat,
        cx + s * 0.14, cy + rise + 0.05, cz);
      cap.rotation.z = (s > 0 ? -1 : 1) * (Math.PI / 2 - pitch);
      g.add(cap);
    }
  }
  out.push({ rise, ridgeY: cy + rise });
  return out[0];
}

/** Mono-pitch (shed) roof quad from ribbedQuad + edge trims. */
function shedRoof(g, { cx, cy, cz, w, d, rise, mat, trimMat, dir = 1, rafters = false,
  rafterMat }) {
  // high edge at cz - dir*d/2, low edge at cz + dir*d/2
  const zHigh = cz - dir * (d / 2 + 0.15);
  const zLow = cz + dir * (d / 2 + 0.15);
  const A = V3(cx - w / 2, cy + rise, zHigh);
  const B = V3(cx + w / 2, cy + rise, zHigh);
  const D = V3(cx - w / 2, cy, zLow);
  const C = V3(cx + w / 2, cy, zLow);
  const slope = Math.atan2(rise, d + 0.3);
  const outward = V3(0, Math.cos(slope), dir * Math.sin(slope));
  // ensure outward points along +dir on z and up
  if (dir > 0 && outward.z < 0) outward.negate();
  g.add(ribbedQuad(A, B, C, D, mat, { outward }));
  if (trimMat) {
    g.add(box(w + 0.06, 0.05, 0.07, trimMat, cx, cy + 0.01, zLow));
    g.add(box(w + 0.06, 0.05, 0.07, trimMat, cx, cy + rise + 0.01, zHigh));
  }
  if (rafters) {
    const rm = rafterMat || trimMat;
    const nR = Math.max(3, Math.round(w / 0.55));
    for (let i = 0; i < nR; i++) {
      const x = cx - w / 2 + (w * (i + 0.5)) / nR;
      const raf = box(0.07, 0.07, d + 0.4, rm, x, cy + rise / 2, cz);
      raf.rotation.x = -dir * slope;
      g.add(raf);
    }
  }
  return { slope, highY: cy + rise, lowY: cy };
}

/** Small patch sheet pinned proud of a wall (patchwork cladding). */
function patch(g, { x, y, z, w, h, mat, rotZ = 0, rotY = 0, th = 0.016, normal }) {
  const p = box(w, h, th, mat, x, y, z);
  if (normal) {
    p.lookAt(V3(x, y, z).add(normal));
  }
  p.rotateZ(rotZ);
  if (!normal) p.rotation.y = rotY;
  g.add(p);
  return p;
}

/** Vertical ladder with two rails and rungs. */
function ladder(g, { x, y0, y1, z, mat, w = 0.42, rotY = 0, rungEvery = 0.3 }) {
  const grp = new THREE.Group();
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, y1 - y0, 8), mat);
    rail.position.set(s * w / 2, (y0 + y1) / 2, 0);
    rail.castShadow = true;
    grp.add(rail);
  }
  const n = Math.max(2, Math.round((y1 - y0) / rungEvery));
  for (let i = 1; i < n; i++) {
    const rung = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, w, 8), mat);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, y0 + ((y1 - y0) * i) / n, 0);
    rung.castShadow = true;
    grp.add(rung);
  }
  grp.position.set(x, 0, z);
  grp.rotation.y = rotY;
  g.add(grp);
  return grp;
}

/** Stove pipe with rain cap. */
function flue(g, { x, y0, y1, z, mat, r = 0.07 }) {
  const p = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r, y1 - y0, 12), mat);
  p.position.set(x, (y0 + y1) / 2, z);
  p.castShadow = true;
  g.add(p);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 2.1, r * 1.6, 12), mat);
  cap.position.set(x, y1 + r * 1.4, z);
  cap.castShadow = true;
  g.add(cap);
}

/* ------------------------------------------------------------- variants */

export const VARIANTS = [
  {
    id: 'silo',
    chip: 'A · Silo House',
    name: 'SiloHouse',
    blurb: 'Corrugated grain silo cut into a wrap-around stilt deck dwelling '
      + 'with lean-to annex, conical cap and exterior stair.',
    camera: { target: [0.4, 2.7, 0.3], dist: 15.5, azimuth: 40, elevation: 11 },
  },
  {
    id: 'gantry',
    chip: 'B · Gantry Lift',
    name: 'GantryLift',
    blurb: 'A 20-foot container slung on chains under a salvaged gantry frame, '
      + 'with a piers-mounted bunk container and maintenance walkway.',
    camera: { target: [0, 2.7, 0.8], dist: 17.5, azimuth: -34, elevation: 10 },
  },
  {
    id: 'bus',
    chip: 'C · Bus Dweller',
    name: 'BusDweller',
    blurb: 'Retired transit bus propped on cinder blocks with a roof deck, '
      + 'corrugated roof shack and switchback access stair.',
    camera: { target: [0, 2.1, -0.3], dist: 14.5, azimuth: 46, elevation: 10 },
  },
  {
    id: 'chapel',
    chip: 'D · Scrap Chapel',
    name: 'ScrapChapel',
    blurb: 'Salvaged-sheet nave with a steep gable, belfry steeple, arched '
      + 'entry porch and buttressed flanks.',
    camera: { target: [0, 3.6, 1.2], dist: 19.5, azimuth: 29, elevation: 9 },
  },
  {
    id: 'terrace',
    chip: 'E · Terraced Switchback',
    name: 'TerracedSwitchback',
    blurb: 'Three cascading floor levels on stilt piers, linked by switchback '
      + 'stairs and railed walkways.',
    camera: { target: [0, 2.4, 0], dist: 18.0, azimuth: -44, elevation: 13 },
  },
];

/* --------------------------------------------------- A · SiloHouse */

function buildSilo(M, assets) {
  const g = new THREE.Group();
  const rnd = mulberry32(78101);
  const R = 2.05, BASE = 0.34, H = 4.45;
  const topY = BASE + H;

  for (let i = 0; i < 8; i++) {
    const th = (i / 8) * Math.PI * 2 + 0.2;
    g.add(footing(Math.cos(th) * (R - 0.1), Math.sin(th) * (R - 0.1),
      M.concrete, 0.5, 0.34, th));
  }
  const drum = sinCylinder(R, H, M.wallSin());
  drum.position.y = BASE + H / 2;
  g.add(drum);
  for (let i = 0; i < 12; i++) {
    const th = (i / 12) * Math.PI * 2;
    const seam = box(0.055, H - 0.1, 0.02, M.steelBare,
      Math.cos(th) * (R + 0.02), BASE + H / 2, Math.sin(th) * (R + 0.02));
    seam.rotation.y = -th;
    g.add(seam);
  }
  const skirt = sinCylinder(R + 0.05, 0.3, M.wallCorten());
  skirt.position.y = BASE - 0.02;
  g.add(skirt);

  // ground-floor door on a welded backer plate (flat frame on curved skin)
  g.add(box(1.4, 2.3, 0.14, M.wallCorten(), 0, BASE + 1.1, R - 0.06));
  const doorG = doorUnit(1.0, 1.95, M, { leafMat: M.wood, ajar: 0.32 });
  doorG.position.set(0, BASE + 1.0, R + 0.035);
  g.add(doorG);
  const win1 = windowUnit(0.8, 0.7, M, { bars: 3, frameMat: M.woodDark });
  win1.position.set(-1.45, BASE + 1.5, R * 0.86);
  win1.rotation.y = -0.62;
  g.add(win1);
  const win2 = windowUnit(0.66, 0.6, M, { boarded: true, frameMat: M.woodDark });
  win2.position.set(1.5, BASE + 1.42, R * 0.84);
  win2.rotation.y = 0.66;
  g.add(win2);

  // wrap-around deck
  const D = 2.62;
  const deckR = R + 1.05;
  const nP = 30;
  for (let i = 0; i < nP; i++) {
    const th = (i / nP) * Math.PI * 2;
    if (Math.abs(th - 0.35) < 0.42) continue;         // stair gap
    const rm = (R + 0.02 + deckR) / 2;
    const pl = box(deckR - R, 0.055, (2 * Math.PI * rm) / nP - 0.02, M.wood,
      Math.cos(th) * rm, D, Math.sin(th) * rm);
    pl.rotation.y = -th;
    g.add(pl);
  }
  for (let i = 0; i < 10; i++) {
    const th = (i / 10) * Math.PI * 2 + 0.1;
    const c = Math.cos(th), s = Math.sin(th);
    g.add(beam(V3(c * (R - 0.02), D - 0.62, s * (R - 0.02)),
      V3(c * (deckR - 0.05), D - 0.03, s * (deckR - 0.05)),
      0.08, 0.11, M.steelRust));
  }
  const railPts = [];
  const th0 = 0.78, th1 = Math.PI * 2 - 0.07;
  for (let i = 0; i <= 22; i++) {
    const th = th0 + ((th1 - th0) * i) / 22;
    railPts.push([Math.cos(th) * (deckR - 0.06), Math.sin(th) * (deckR - 0.06)]);
  }
  railing(g, railPts, { y: D + 0.03, h: 1.0, mat: M.steel });

  // exterior stair ground -> deck (44°, shanty-steep)
  const landX = Math.cos(0.36) * (deckR + 0.12);
  const landZ = Math.sin(0.36) * (deckR + 0.12);
  g.add(stairFlight([5.5, 0, 2.15], [landX, D, landZ],
    { width: 1.0, steps: 14, treadMat: M.wood, railMat: M.steel, railSide: -1 }));
  g.add(footing(5.5, 2.15, M.concrete, 0.5, 0.16));

  // conical roof
  const roof = sinCone(R + 0.34, 1.55, M.wallSeam());
  roof.position.y = topY;
  g.add(roof);
  const eaveRing = new THREE.Mesh(
    new THREE.TorusGeometry(R + 0.33, 0.035, 8, 60), M.steelBare);
  eaveRing.rotation.x = Math.PI / 2;
  eaveRing.position.y = topY + 0.02;
  eaveRing.castShadow = true;
  g.add(eaveRing);
  flue(g, { x: 0.9, y0: topY + 0.5, y1: topY + 1.35, z: 0.4, mat: M.steelBare, r: 0.075 });
  const cup = box(0.5, 0.42, 0.5, M.wallPeel(), 0, topY + 1.21, 0);
  g.add(cup);
  const cupRoof = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.34, 4), M.wallCorten());
  cupRoof.rotation.y = Math.PI / 4;
  cupRoof.position.y = topY + 1.59;
  cupRoof.castShadow = true;
  g.add(cupRoof);

  // ladder deck -> eave, against the drum
  ladder(g, { x: 0, y0: D + 0.1, y1: topY + 0.2, z: -(R + 0.17), mat: M.steelBare });

  // lean-to annex (rear-left)
  const aTh = 3.9;
  const ac = Math.cos(aTh), as = Math.sin(aTh);
  const aR = R + 1.35;
  const annex = new THREE.Group();
  annex.position.set(ac * aR, 0, as * aR);
  annex.rotation.y = -aTh + Math.PI / 2;
  annex.add(box(2.5, 0.18, 2.2, M.concrete, 0, 0.09, 0));
  const aw = 2.4, ad = 2.1, ah = 1.85;
  const backW = sinSheet(aw, ah, M.wallRib());
  backW.position.set(0, 0.18 + ah / 2, -ad / 2); annex.add(backW);
  const sideW1 = sinSheet(ad, ah, M.wallRib());
  sideW1.rotation.y = Math.PI / 2;
  sideW1.position.set(-aw / 2, 0.18 + ah / 2, 0); annex.add(sideW1);
  const sideW2 = sinSheet(ad, ah, M.wallGalv());
  sideW2.rotation.y = Math.PI / 2;
  sideW2.position.set(aw / 2, 0.18 + ah / 2, 0); annex.add(sideW2);
  const frontW = sinSheet(aw, ah, M.wallGalv());
  frontW.position.set(0, 0.18 + ah / 2, ad / 2); annex.add(frontW);
  const aDoor = doorUnit(0.85, 1.7, M, { leafMat: M.woodDark, ajar: 0.5 });
  aDoor.position.set(0.5, 0.18 + 0.87, ad / 2 + 0.03);
  annex.add(aDoor);
  const aWin = windowUnit(0.6, 0.55, M, { bars: 2, frameMat: M.woodDark });
  aWin.position.set(-0.62, 0.18 + 1.15, ad / 2 + 0.03);
  annex.add(aWin);
  // annex roof: high edge at back wall, low edge at front
  shedRoof(annex, {
    cx: 0, cy: 0.18 + ah, cz: 0, w: aw + 0.3, d: ad + 0.2, rise: 0.6,
    mat: M.wallCorten(), trimMat: M.steelBare, dir: -1,
  });
  for (let i = 0; i < 5; i++) {
    const zz = -ad / 2 + 0.25 + i * (ad / 4.4);
    annex.add(box(aw + 0.34, 0.06, 0.06, M.woodDark, 0, 0.18 + ah + 0.02, zz));
  }
  g.add(annex);

  // patchwork on the drum
  const patchMats = [M.wallCorten(), M.wallPeel(), M.wallGreen()];
  for (let i = 0; i < 4; i++) {
    const th = 1.2 + i * 1.35 + rnd() * 0.3;
    const pw = 0.75 + rnd() * 0.5, ph = 0.55 + rnd() * 0.4;
    const p = box(pw, ph, 0.016, patchMats[i % 3],
      Math.cos(th) * (R + 0.03), BASE + 1.2 + rnd() * 2.6, Math.sin(th) * (R + 0.03));
    p.rotation.y = -th;
    p.rotation.z = (rnd() - 0.5) * 0.09;
    g.add(p);
  }

  // downspout
  const dsTh = 1.9;
  const ds = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, topY - 0.1, 10),
    M.steelBare);
  ds.position.set(Math.cos(dsTh) * (R + 0.1), (topY - 0.1) / 2 + 0.05,
    Math.sin(dsTh) * (R + 0.1));
  ds.castShadow = true;
  g.add(ds);

  return { group: g, focus: [0, 2.7, 0] };
}

/* --------------------------------------------------- B · GantryLift */

function buildGantry(M, assets) {
  const g = new THREE.Group();
  const H = 4.15;                        // leg height to beam underside
  const lx = 3.5, lz = 1.55;

  const pad = box(11.5, 0.16, 7.6, M.concrete, 0, 0.08, 0.4);
  pad.receiveShadow = true;
  g.add(pad);

  const legPos = [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]];
  for (const [x, z] of legPos) {
    g.add(footing(x, z, M.concrete, 0.7, 0.3));
    g.add(box(0.3, H, 0.3, M.steel, x, 0.3 + H / 2, z));
    g.add(box(0.46, 0.05, 0.46, M.steelBare, x, 0.33, z));
  }
  for (const zs of [-lz, lz]) {
    g.add(beam(V3(-lx, 0.5, zs), V3(lx, H + 0.15, zs), 0.09, 0.05, M.steelRust));
    g.add(beam(V3(lx, 0.5, zs), V3(-lx, H + 0.15, zs), 0.09, 0.05, M.steelRust));
  }
  for (const xs of [-lx, lx]) {
    g.add(beam(V3(xs, 0.5, -lz), V3(xs, H + 0.15, lz), 0.09, 0.05, M.steelRust));
  }
  for (const zs of [-lz, lz]) {
    g.add(box(7.9, 0.36, 0.26, M.steel, 0, 0.3 + H + 0.18, zs));
  }
  for (const xs of [-3.4, 0, 3.4]) {
    g.add(box(0.22, 0.24, 3.5, M.steel, xs, 0.3 + H + 0.42, 0));
  }
  const beamTopY = 0.3 + H + 0.36;       // 4.81

  // trolley + hoist chain on the far beam
  g.add(box(0.55, 0.3, 0.5, M.steelBare, -1.4, beamTopY + 0.15, -lz));
  const chain = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 1.1, 8), M.steelBare);
  chain.position.set(-1.4, beamTopY - 0.55, -lz);
  chain.castShadow = true;
  g.add(chain);
  const hook = new THREE.Mesh(
    new THREE.TorusGeometry(0.09, 0.025, 8, 16, Math.PI * 1.5), M.steelBare);
  hook.position.set(-1.4, beamTopY - 1.16, -lz);
  hook.rotation.z = Math.PI;
  g.add(hook);

  // ---- suspended red container (GLB) between the beams
  const contY = 1.05;                    // container bottom
  const contCx = 0.4, contCz = 0.15;
  let container;
  if (assets && assets.containerRed) {
    container = assets.containerRed.clone(true);
    container.position.set(contCx, contY, contCz);
    container.rotation.y = 0.04;
    container.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
  } else {
    container = box(6.06, 2.59, 2.44, M.wallPeel(),
      contCx, contY + 2.59 / 2, contCz);
  }
  g.add(container);

  // chains from beam tops to the four corner castings
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const cx = contCx + sx * 2.9, cz = contCz + sz * 1.15;
    const top = V3(cx, beamTopY - 0.05, sz > 0 ? lz : -lz);
    const bot = V3(cx, contY + 2.59, cz);
    g.add(beam(top, bot, 0.035, 0.035, M.steelBare, true));
  }

  // ---- maintenance walkway over the left beam + caged ladder
  const walkY = 0.3 + H + 0.55;          // 5.0
  plankDeck(g, { x: -3.75, y: walkY, z: 0, w: 1.15, d: 3.2, mat: M.woodDark, along: 'z' });
  railing(g, [[-4.3, -1.6], [-4.3, 1.6]], { y: walkY + 0.03, h: 1.0, mat: M.steel });
  railing(g, [[-3.2, -1.6], [-3.2, 1.6]], { y: walkY + 0.03, h: 1.0, mat: M.steel });
  ladder(g, { x: -3.86, y0: 0.3, y1: walkY, z: 1.35, mat: M.steelBare });

  // ---- ground-level bunk container (blue GLB) on concrete piers
  const bunkY = 0.9;
  const bunkCx = -1.1, bunkCz = 3.35;
  for (const [px, pz] of [[-3.9, 2.3], [1.7, 2.3], [-3.9, 4.4], [1.7, 4.4]]) {
    g.add(box(0.45, bunkY, 0.45, M.concrete, px, bunkY / 2, pz));
  }
  let bunk;
  if (assets && assets.containerBlue) {
    bunk = assets.containerBlue.clone(true);
    bunk.position.set(bunkCx, bunkY, bunkCz);
    bunk.rotation.y = -0.05;
    bunk.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
  } else {
    bunk = box(6.06, 2.59, 2.44, M.wallRib(),
      bunkCx, bunkY + 2.59 / 2, bunkCz);
  }
  g.add(bunk);

  // step deck + stair to the bunk door (container +x end)
  const deckY = bunkY + 0.12;            // ~1.02
  const deckX = 2.78, deckZ = bunkCz;
  plankDeck(g, { x: deckX, y: deckY, z: deckZ, w: 1.6, d: 0.9, mat: M.wood });
  railing(g, [[2.0, deckZ - 0.42], [3.5, deckZ - 0.42]],
    { y: deckY + 0.03, h: 0.95, mat: M.steel });
  railing(g, [[3.5, deckZ - 0.42], [3.5, deckZ + 0.2]],
    { y: deckY + 0.03, h: 0.95, mat: M.steel });
  g.add(stairFlight([4.4, 0, 2.2], [3.45, deckY, 3.05],
    { width: 0.85, steps: 7, treadMat: M.wood, railMat: M.steel, railSide: 1 }));
  flue(g, { x: -2.6, y0: bunkY + 2.5, y1: bunkY + 3.7, z: 3.6, mat: M.steelBare });

  // ---- rear storage screen bay + lean-to roof
  const screen = sinSheet(6.4, 2.3, M.wallCorten());
  screen.position.set(0, 0.3 + 1.15, -lz - 0.02);
  g.add(screen);
  for (const xs of [-3.2, -1.1, 1.1, 3.2]) {
    g.add(box(0.07, 2.35, 0.1, M.steelRust, xs, 0.3 + 1.15, -lz - 0.06));
  }
  shedRoof(g, {
    cx: 0, cy: 0.3 + 2.3, cz: -lz - 0.7, w: 6.6, d: 1.4, rise: 0.5,
    mat: M.wallGalv(), trimMat: M.steelBare, dir: -1,
  });

  // flue from the hung container roof
  flue(g, { x: 2.1, y0: contY + 2.5, y1: contY + 3.5, z: -0.5, mat: M.steelBare, r: 0.06 });

  // service pole + guy cable
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 4.6, 8), M.woodDark);
  pole.position.set(5.2, 2.3, -2.6);
  pole.castShadow = true;
  g.add(pole);
  g.add(beam(V3(contCx + 2.9, contY + 2.45, contCz - 1.1), V3(5.2, 4.4, -2.6),
    0.02, 0.02, M.steelBare, true));

  return { group: g, focus: [0, 2.7, 0.8] };
}

/* --------------------------------------------------- C · BusDweller */

function buildBus(M, assets) {
  const g = new THREE.Group();
  const rnd = mulberry32(78103);
  const bus = new THREE.Group();

  const L = 7.6, W = 2.4;
  const bodyBot = 0.56, bodyTop = 2.02;
  const roofRise = 0.19;
  const roofTop = bodyTop + roofRise;     // 2.21

  // lower body
  bus.add(box(W, bodyTop - bodyBot, L, M.wallGreen(), 0, (bodyBot + bodyTop) / 2, 0));
  // shallow arched roof (squashed half cylinder, axis along z)
  const roofGeo = new THREE.CylinderGeometry(W / 2, W / 2, L, 24, 1, false,
    Math.PI / 2, Math.PI);
  const roof = new THREE.Mesh(roofGeo, M.wallGreen());
  roof.rotation.x = Math.PI / 2;
  roof.scale.z = roofRise / (W / 2);     // squash cross-section to 19 cm rise
  roof.position.y = bodyTop;
  roof.castShadow = true; roof.receiveShadow = true;
  bus.add(roof);
  bus.add(box(0.5, 0.05, L - 0.1, M.steelBare, 0, roofTop - 0.01, 0));

  // window band both sides
  const winZ0 = -L / 2 + 0.75;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = winZ0 + i * 1.18;
      const boarded = (side === 1 && (i === 1 || i === 4))
        || (side === -1 && i === 3);
      const w = windowUnit(0.95, 0.62, M, { boarded, frameMat: M.steelBare });
      w.position.set(side * (W / 2 + 0.03), 1.68, z);
      w.rotation.y = side * Math.PI / 2;
      bus.add(w);
    }
  }
  // windscreen (two panes) at +z
  for (const s of [-1, 1]) {
    const ws = box(0.95, 0.75, 0.05, M.glass, s * 0.56, 1.72, L / 2 - 0.04);
    ws.rotation.x = -0.16;
    ws.castShadow = false;
    bus.add(ws);
  }
  bus.add(box(0.1, 0.8, 0.1, M.steelBare, 0, 1.7, L / 2 - 0.02));
  bus.add(box(1.9, 0.3, 0.1, M.wallPeel(), 0, 2.18, L / 2 - 0.02));
  // rear panel + emergency door outline
  bus.add(box(W - 0.1, 1.0, 0.06, M.wallGreen(), 0, 1.3, -L / 2 - 0.02));
  bus.add(box(1.2, 0.5, 0.05, M.glass, 0, 1.75, -L / 2 - 0.03));
  bus.add(box(0.7, 1.5, 0.04, M.steelBare, 0.7, 1.3, -L / 2 - 0.05));
  // side door near the front
  const sideDoor = doorUnit(0.85, 1.42, M, { leafMat: M.steel, ajar: 0.55, frameMat: M.steelBare });
  sideDoor.position.set(W / 2 + 0.03, bodyBot + 0.73, 2.6);
  sideDoor.rotation.y = Math.PI / 2;
  bus.add(sideDoor);
  // livery stripe
  for (const side of [-1, 1]) {
    bus.add(box(0.03, 0.16, L - 0.4, M.wallPeel(), side * (W / 2 + 0.017), 1.06, 0));
  }
  // chassis rails + partial skirting
  for (const s of [-1, 1]) {
    bus.add(box(0.12, 0.2, L - 1.4, M.steelRust, s * 0.7, bodyBot - 0.06, 0));
  }
  for (const [z0, len] of [[-1.9, 2.0], [1.15, 1.7]]) {
    for (const s of [-1, 1]) {
      bus.add(box(0.05, 0.34, len, M.wallGalv, s * (W / 2 - 0.06), bodyBot - 0.2, z0));
    }
  }
  // wheels
  function wheel(x, z) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.3, 20), M.rubber);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.52, z);
    w.castShadow = true;
    bus.add(w);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.32, 14), M.hub);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(x, 0.52, z);
    bus.add(hub);
  }
  wheel(-1.12, 2.55); wheel(1.12, 2.55);
  for (const s of [-1, 1]) { wheel(s * 1.0, -2.25); wheel(s * 1.3, -2.25); }
  // cinder blocks under the frame (rotate with the bus)
  for (const [x, z] of [[-0.8, 1.1], [0.8, 1.1], [-0.8, -1.0], [0.8, -1.0], [0, -3.0]]) {
    bus.add(box(0.42, bodyBot - 0.02, 0.36, M.concrete, x, (bodyBot - 0.02) / 2, z));
  }
  // front cowling + bumper + side step
  bus.add(box(2.3, 0.3, 0.5, M.wallGreen(), 0, 0.72, L / 2 + 0.1));
  bus.add(box(2.44, 0.16, 0.2, M.steelBare, 0, 0.5, L / 2 + 0.24));
  bus.add(box(0.9, 0.09, 0.5, M.steelBare, 1.75, 0.3, 2.6));

  bus.rotation.y = -0.5;
  g.add(bus);

  // ---- roof deck on the bus
  const deckY = roofTop + 0.02;          // 2.23
  const deck = new THREE.Group();
  deck.rotation.y = -0.5;
  // cradle beams hugging the arch
  for (const z of [-2.3, -0.4, 1.5]) {
    deck.add(box(W - 0.1, 0.07, 0.14, M.woodDark, 0, roofTop - 0.05, z));
  }
  plankDeck(deck, { x: 0, y: deckY, z: -0.4, w: W - 0.15, d: 4.4, mat: M.wood, along: 'z' });
  const rw = W / 2 - 0.12;
  railing(deck, [
    [-rw, -2.55], [-rw, 1.85], [rw, 1.85], [rw, -1.4], [rw * 0.2, -1.4],
  ], { y: deckY + 0.03, h: 0.98, mat: M.steel });

  // roof shack on the deck (rear)
  const sw = 1.7, sd = 1.5, sh = 1.72;
  const shack = new THREE.Group();
  shack.position.set(0.0, deckY + 0.03, -1.55);
  shack.add(box(sw, 0.06, sd, M.woodDark, 0, 0.03, 0));
  const sBack = sinSheet(sw, sh, M.wallRib());
  sBack.position.set(0, sh / 2 + 0.05, -sd / 2); shack.add(sBack);
  const sFront = sinSheet(sw, sh, M.wallGalv());
  sFront.position.set(0, sh / 2 + 0.05, sd / 2); shack.add(sFront);
  const sL = sinSheet(sd, sh, M.wallRib());
  sL.rotation.y = Math.PI / 2; sL.position.set(-sw / 2, sh / 2 + 0.05, 0); shack.add(sL);
  const sR = sinSheet(sd, sh, M.wallGalv());
  sR.rotation.y = Math.PI / 2; sR.position.set(sw / 2, sh / 2 + 0.05, 0); shack.add(sR);
  const skDoor = doorUnit(0.7, 1.55, M, { leafMat: M.wood, ajar: 0.7 });
  skDoor.position.set(0.3, 0.05 + 0.8, sd / 2 + 0.03);
  shack.add(skDoor);
  const skWin = windowUnit(0.5, 0.5, M, { bars: 2, frameMat: M.woodDark });
  skWin.position.set(-sw / 2 - 0.03, 1.15, 0.2);
  skWin.rotation.y = -Math.PI / 2;
  shack.add(skWin);
  shedRoof(shack, {
    cx: 0, cy: sh + 0.05, cz: -0.05, w: sw + 0.3, d: sd + 0.3, rise: 0.5,
    mat: M.wallCorten(), trimMat: M.steelBare, dir: -1,
  });
  flue(shack, { x: -0.5, y0: sh + 0.15, y1: sh + 1.1, z: -0.3, mat: M.steelBare, r: 0.055 });
  deck.add(shack);

  // stair ground -> deck along the bus flank
  deck.add(stairFlight([1.8, 0, -4.6], [rw + 0.05, deckY, -1.75],
    { width: 0.9, steps: 13, treadMat: M.wood, railMat: M.steel, railSide: 1 }));
  g.add(deck);

  return { group: g, focus: [0, 2.1, -0.3] };
}

/* --------------------------------------------------- D · ScrapChapel */

function buildChapel(M, assets) {
  const g = new THREE.Group();
  const rnd = mulberry32(78104);

  const W = 4.3, L = 8.6, PLINTH = 0.36, WALL = 3.05;
  const wallTop = PLINTH + WALL;
  const pitch = 40 * DEG;

  g.add(box(W + 0.3, PLINTH, L + 0.3, M.concrete, 0, PLINTH / 2, 0));

  // nave walls
  const nFront = sinSheet(W, WALL, M.wallSeam());
  nFront.position.set(0, PLINTH + WALL / 2, L / 2); g.add(nFront);
  const nBack = sinSheet(W, WALL, M.wallSeam());
  nBack.position.set(0, PLINTH + WALL / 2, -L / 2); g.add(nBack);
  for (const s of [-1, 1]) {
    const side = sinSheet(L, WALL, M.wallSeam());
    side.rotation.y = Math.PI / 2;
    side.position.set(s * W / 2, PLINTH + WALL / 2, 0);
    g.add(side);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.add(box(0.1, WALL + 0.05, 0.1, M.steelBare,
      sx * (W / 2 + 0.01), PLINTH + WALL / 2, sz * (L / 2 + 0.01)));
  }

  // gable end infill + cross beams
  const tri = new THREE.Shape();
  tri.moveTo(-W / 2, 0); tri.lineTo(W / 2, 0); tri.lineTo(0, (W / 2) * Math.tan(pitch)); tri.closePath();
  const triGeo = new THREE.ShapeGeometry(tri);
  const gableRise = (W / 2) * Math.tan(pitch);
  for (const sz of [-1, 1]) {
    const gm = new THREE.Mesh(triGeo, M.woodDark);
    gm.position.set(0, wallTop, sz * (L / 2 - 0.02));
    gm.rotation.y = sz > 0 ? 0 : Math.PI;
    gm.castShadow = true; gm.receiveShadow = true;
    g.add(gm);
    g.add(box(W - 0.3, 0.1, 0.1, M.wood, 0, wallTop + 0.35, sz * (L / 2 + 0.02)));
    g.add(beam(V3(-W / 2 + 0.2, wallTop + 0.05, sz * (L / 2 + 0.04)),
      V3(0, wallTop + gableRise - 0.1, sz * (L / 2 + 0.04)), 0.09, 0.09, M.wood));
    g.add(beam(V3(W / 2 - 0.2, wallTop + 0.05, sz * (L / 2 + 0.04)),
      V3(0, wallTop + gableRise - 0.1, sz * (L / 2 + 0.04)), 0.09, 0.09, M.wood));
  }

  // steep gable roof
  const roofInfo = gableRoof(g, {
    cx: 0, cy: wallTop, cz: 0, w: W, len: L + 0.5, pitch,
    mat: M.wallCorten(), trimMat: M.steelBare, rafterMat: M.wood,
  });
  const ridgeY = roofInfo.ridgeY;

  // roof patch on the left slope (oriented to the slope normal)
  {
    const s = -1;
    const nrm = V3(s * Math.sin(pitch), Math.cos(pitch), 0);
    const p = V3(s * (W / 4 + 0.1), wallTop + gableRise * 0.55, 1.4);
    patch(g, {
      x: p.x, y: p.y, z: p.z, w: 1.0, h: 0.7, mat: M.wallPeel(),
      normal: nrm, rotZ: 0.06,
    });
  }

  // ---- steeple tower at the front (+z)
  const TW = 1.75, TZ0 = L / 2 - 0.15, TZ1 = TZ0 + TW;
  const belfryY = wallTop + 1.9, towerTop = belfryY + 1.5;
  const tFront = sinSheet(TW, towerTop - PLINTH, M.wallSeam());
  tFront.position.set(0, (PLINTH + towerTop) / 2, TZ1); g.add(tFront);
  const tBack = sinSheet(TW, towerTop - PLINTH, M.wallSeam());
  tBack.position.set(0, (PLINTH + towerTop) / 2, TZ0); g.add(tBack);
  for (const s of [-1, 1]) {
    const side = sinSheet(TW, towerTop - PLINTH, M.wallPeel());
    side.rotation.y = Math.PI / 2;
    side.position.set(s * TW / 2, (PLINTH + towerTop) / 2, (TZ0 + TZ1) / 2);
    g.add(side);
  }
  for (const sx of [-1, 1]) for (const sz of [TZ0, TZ1]) {
    g.add(box(0.09, towerTop - PLINTH + 0.05, 0.09, M.steelBare,
      sx * (TW / 2 + 0.01), (PLINTH + towerTop) / 2, sz));
  }

  // arched entry: dark recess + concrete surround + door
  const archShape = new THREE.Shape();
  {
    const aw = 1.15, ah = 1.05, ar = aw / 2;
    archShape.moveTo(-aw / 2, 0);
    archShape.lineTo(-aw / 2, ah);
    archShape.absarc(0, ah, ar, Math.PI, 0, true);
    archShape.lineTo(aw / 2, 0);
    archShape.closePath();
  }
  const archDark = new THREE.Mesh(new THREE.ShapeGeometry(archShape, 24), M.interior);
  archDark.position.set(0, PLINTH + 0.02, TZ1 + 0.035);
  g.add(archDark);
  const ringShape = new THREE.Shape();
  {
    const aw = 1.15, ah = 1.05, ar = aw / 2, t = 0.13;
    ringShape.moveTo(-aw / 2 - t, 0);
    ringShape.lineTo(-aw / 2 - t, ah);
    ringShape.absarc(0, ah, ar + t, Math.PI, 0, true);
    ringShape.lineTo(aw / 2 + t, 0);
    ringShape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-aw / 2, 0);
    hole.lineTo(-aw / 2, ah);
    hole.absarc(0, ah, ar, Math.PI, 0, true);
    hole.lineTo(aw / 2, 0);
    hole.closePath();
    ringShape.holes.push(hole);
  }
  const ring = new THREE.Mesh(
    new THREE.ExtrudeGeometry(ringShape, { depth: 0.1, bevelEnabled: false }),
    M.concrete);
  ring.position.set(0, PLINTH + 0.02, TZ1 + 0.02);
  ring.castShadow = true;
  g.add(ring);
  const chDoor = doorUnit(0.95, 1.55, M, { leafMat: M.wood, ajar: 0.42 });
  chDoor.position.set(0, PLINTH + 0.8, TZ1 + 0.06);
  g.add(chDoor);

  // porch canopy + posts
  shedRoof(g, {
    cx: 0, cy: PLINTH + 2.45, cz: TZ1 + 0.5, w: 2.3, d: 1.1, rise: 0.5,
    mat: M.wallSin(), trimMat: M.steelBare, dir: 1,
  });
  for (const s of [-1, 1]) {
    g.add(box(0.09, 2.3, 0.09, M.steelRust, s * 1.0, PLINTH + 1.15, TZ1 + 1.0));
  }

  // belfry openings with louvers + bell
  const belfH = 1.1;
  for (const [dx, dz, ry] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]]) {
    const openW = 0.95;
    const dark = box(openW, belfH, 0.05, M.interior,
      dx * (TW / 2 + 0.03), belfryY + 0.17,
      (TZ0 + TZ1) / 2 + dz * (TW / 2 + 0.03));
    dark.rotation.y = ry;
    g.add(dark);
    const fr = new THREE.Group();
    fr.add(box(openW + 0.16, 0.09, 0.1, M.steelBare, 0, belfH / 2 + 0.06, 0));
    fr.add(box(0.09, belfH + 0.1, 0.1, M.steelBare, -openW / 2 - 0.05, 0.05, 0));
    fr.add(box(0.09, belfH + 0.1, 0.1, M.steelBare, openW / 2 + 0.05, 0.05, 0));
    for (let i = 0; i < 4; i++) {
      const lv = box(openW - 0.08, 0.07, 0.03, M.steelBare,
        0, -belfH / 2 + 0.18 + i * 0.24, 0.035);
      lv.rotation.x = 0.5;
      fr.add(lv);
    }
    fr.position.set(dx * (TW / 2 + 0.05), belfryY + 0.17,
      (TZ0 + TZ1) / 2 + dz * (TW / 2 + 0.05));
    fr.rotation.y = ry;
    g.add(fr);
  }
  const bell = new THREE.Group();
  const bellBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    M.steelRust);
  bellBody.rotation.x = Math.PI;
  bell.add(bellBody);
  const bellRim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.03, 8, 18), M.steelRust);
  bellRim.rotation.x = Math.PI / 2;
  bellRim.position.y = -0.02;
  bell.add(bellRim);
  bell.add(box(0.07, 0.5, 0.07, M.woodDark, 0, 0.3, 0));
  bell.position.set(0, belfryY + 0.4, TZ1 + 0.075);
  g.add(bell);

  // spire + finial
  const spire = new THREE.Mesh(new THREE.ConeGeometry(TW * 0.78, 2.35, 4), M.wallCorten());
  spire.rotation.y = Math.PI / 4;
  spire.position.set(0, towerTop + 2.35 / 2, (TZ0 + TZ1) / 2);
  spire.castShadow = true;
  g.add(spire);
  const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 8), M.steelBare);
  fin.position.set(0, towerTop + 2.35 + 0.4, (TZ0 + TZ1) / 2);
  g.add(fin);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), M.steelBare);
  orb.position.set(0, towerTop + 2.35 + 0.85, (TZ0 + TZ1) / 2);
  g.add(orb);

  // side windows
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const z = -L / 2 + 1.4 + i * 1.9;
      const boarded = (side === -1 && i === 2);
      const w = windowUnit(0.55, 1.4, M,
        { bars: boarded ? 0 : 2, boarded, frameMat: M.woodDark });
      w.position.set(side * (W / 2 + 0.04), PLINTH + 1.35, z);
      w.rotation.y = side * Math.PI / 2;
      g.add(w);
    }
  }
  const rearW = windowUnit(0.8, 1.1, M, { boarded: true, frameMat: M.woodDark });
  rearW.position.set(0, PLINTH + 1.7, -L / 2 - 0.04);
  rearW.rotation.y = Math.PI;
  g.add(rearW);

  // buttresses
  for (const side of [-1, 1]) {
    for (const z of [-2.7, -0.4, 1.9]) {
      const pierX = side * (W / 2 + 1.0);
      g.add(footing(pierX, z, M.concrete, 0.44, 0.5));
      g.add(box(0.34, 0.9, 0.34, M.concrete, pierX, 0.5 + 0.45, z));
      g.add(beam(V3(side * (W / 2 + 0.05), PLINTH + 2.3, z),
        V3(pierX, 0.95, z), 0.16, 0.13, M.woodDark));
    }
  }

  // patchwork
  patch(g, {
    x: W / 2 + 0.05, y: PLINTH + 2.5, z: -1.6, w: 1.1, h: 0.8,
    mat: M.wallPeel(), rotY: Math.PI / 2, rotZ: 0.05,
  });
  patch(g, {
    x: -W / 2 - 0.05, y: PLINTH + 0.9, z: 2.8, w: 0.9, h: 0.7,
    mat: M.wallGreen(), rotY: -Math.PI / 2, rotZ: -0.04,
  });
  patch(g, {
    x: 1.1, y: wallTop + gableRise * 0.45, z: L / 2 + 0.07, w: 0.9, h: 0.6,
    mat: M.wallSin(), rotZ: 0.06,
  });

  // small rear porch roof
  shedRoof(g, {
    cx: 0, cy: PLINTH + 2.3, cz: -L / 2 - 0.45, w: 1.9, d: 0.9, rise: 0.35,
    mat: M.wallGalv(), trimMat: M.steelBare, dir: -1,
  });

  return { group: g, focus: [0, 3.6, 1.2] };
}

/* -------------------------------------------- E · TerracedSwitchback */

function buildTerrace(M, assets) {
  const g = new THREE.Group();
  const rnd = mulberry32(78105);

  const T1 = { w: 3.4, d: 2.8, floor: 2.9, wall: 2.3, z: 3.7 };
  const T2 = { w: 3.9, d: 3.1, floor: 1.9, wall: 2.45, z: 0.15 };
  const T3 = { w: 4.5, d: 3.3, floor: 0.95, wall: 2.5, z: -3.5 };

  function stilts(V, matPost, { xBrace = true, nX = 2 } = {}) {
    const xs = [-V.w / 2 + 0.2, V.w / 2 - 0.2];
    const zs = [-V.d / 2 + 0.2, V.d / 2 - 0.2];
    for (const x of xs) for (const z of zs) {
      g.add(footing(x, z + V.z, M.concrete, 0.46, 0.26));
      g.add(box(0.17, V.floor - 0.13, 0.17, matPost,
        x, (V.floor - 0.13) / 2 + 0.13, z + V.z));
    }
    for (const z of zs) {
      g.add(footing(0, z + V.z, M.concrete, 0.4, 0.22));
      g.add(box(0.15, V.floor - 0.11, 0.15, matPost,
        0, (V.floor - 0.11) / 2 + 0.11, z + V.z));
    }
    if (xBrace) {
      for (const z of zs) {
        for (let i = 0; i < nX; i++) {
          const x0 = xs[i], x1 = (i + 1 < xs.length) ? xs[i + 1] : 0;
          g.add(beam(V3(x0, 0.3, z + V.z), V3(x1, V.floor - 0.25, z + V.z),
            0.09, 0.05, M.steelRust));
          g.add(beam(V3(x1, 0.3, z + V.z), V3(x0, V.floor - 0.25, z + V.z),
            0.09, 0.05, M.steelRust));
        }
      }
      for (const x of xs) {
        g.add(beam(V3(x, 0.3, zs[0] + V.z), V3(x, V.floor - 0.25, zs[1] + V.z),
          0.08, 0.05, M.steelRust));
      }
    }
    g.add(box(V.w + 0.2, 0.16, 0.14, M.woodDark, 0, V.floor - 0.08, zs[0] + V.z));
    g.add(box(V.w + 0.2, 0.16, 0.14, M.woodDark, 0, V.floor - 0.08, zs[1] + V.z));
    for (let i = 0; i < 6; i++) {
      const x = -V.w / 2 + 0.3 + i * ((V.w - 0.6) / 5);
      g.add(box(0.1, 0.13, V.d + 0.16, M.woodDark, x, V.floor - 0.075, V.z));
    }
  }

  function shell(V, wallMat, roofMat, { roof = 'gable', pitch = 24, doorSide = 1, boardedWin = false } = {}) {
    const { w, d, floor, wall, z } = V;
    const y0 = floor + 0.1;
    const front = sinSheet(w, wall, wallMat);
    front.position.set(0, y0 + wall / 2, z + d / 2); g.add(front);
    const back = sinSheet(w, wall, wallMat);
    back.position.set(0, y0 + wall / 2, z - d / 2); g.add(back);
    for (const s of [-1, 1]) {
      const side = sinSheet(d, wall, wallMat);
      side.rotation.y = Math.PI / 2;
      side.position.set(s * w / 2, y0 + wall / 2, z);
      g.add(side);
    }
    const wallTopY = y0 + wall;
    let ridgeY = wallTopY;
    if (roof === 'gable') {
      const info = gableRoof(g, {
        cx: 0, cy: wallTopY, cz: z, w, len: d + 0.5, pitch: pitch * DEG,
        mat: roofMat, trimMat: M.steelBare, rafterMat: M.woodDark,
      });
      ridgeY = info.ridgeY;
      // gable end infill
      const rise = (w / 2) * Math.tan(pitch * DEG);
      const tri = new THREE.Shape();
      tri.moveTo(-w / 2, 0); tri.lineTo(w / 2, 0); tri.lineTo(0, rise); tri.closePath();
      const tg = new THREE.ShapeGeometry(tri);
      for (const sz of [-1, 1]) {
        const m = new THREE.Mesh(tg, M.woodDark);
        m.position.set(0, wallTopY, z + sz * (d / 2 - 0.02));
        m.rotation.y = sz > 0 ? 0 : Math.PI;
        m.castShadow = true; m.receiveShadow = true;
        g.add(m);
      }
    } else {
      const info = shedRoof(g, {
        cx: 0, cy: wallTopY, cz: z, w: w + 0.4, d: d + 0.3, rise: 0.75,
        mat: roofMat, trimMat: M.steelBare, dir: 1,
      });
      ridgeY = info.highY;
    }
    const door = doorUnit(0.92, 1.85, M,
      { leafMat: M.wood, ajar: 0.45 + rnd() * 0.3 });
    door.position.set(doorSide * (w * 0.22), y0 + 0.95, z + d / 2 + 0.04);
    g.add(door);
    const win = windowUnit(0.78, 0.68, M,
      { bars: 2, boarded: boardedWin, frameMat: M.woodDark });
    win.position.set(-doorSide * (w * 0.26), y0 + wall * 0.62, z + d / 2 + 0.04);
    g.add(win);
    const winB = windowUnit(0.7, 0.6, M,
      { boarded: !boardedWin, frameMat: M.woodDark });
    winB.position.set(w / 2 + 0.04, y0 + wall * 0.6, z - d * 0.15);
    winB.rotation.y = Math.PI / 2;
    g.add(winB);
    plankDeck(g, { x: 0, y: floor + 0.03, z: z + d / 2 + 0.5, w, d: 1.0, mat: M.wood });
    patch(g, {
      x: -w / 2 - 0.05, y: y0 + wall * 0.42, z: z + d * 0.2, w: 0.9, h: 0.75,
      mat: M.wallCorten(), rotY: -Math.PI / 2, rotZ: (rnd() - 0.5) * 0.2,
    });
    return { wallTopY, ridgeY };
  }

  // T3 (low, front)
  stilts(T3, M.woodDark, { nX: 2 });
  const r3 = shell(T3, M.wallPeel(), M.wallSeam(),
    { roof: 'gable', pitch: 26, doorSide: 1, boardedWin: false });
  railing(g, [
    [-T3.w / 2, T3.z + T3.d / 2 + 0.98], [T3.w / 2, T3.z + T3.d / 2 + 0.98],
    [T3.w / 2, T3.z + T3.d / 2 + 0.05],
  ], { y: T3.floor + 0.05, h: 0.98, mat: M.steel });

  // T2 (mid)
  stilts(T2, M.steelRust, { nX: 2 });
  const r2 = shell(T2, M.wallGalv(), M.wallSin(),
    { roof: 'shed', doorSide: -1, boardedWin: true });
  railing(g, [
    [-T2.w / 2, T2.z + T2.d / 2 + 0.98], [-T2.w / 2, T2.z + T2.d / 2 + 0.05],
  ], { y: T2.floor + 0.05, h: 0.98, mat: M.steel });
  railing(g, [
    [T2.w / 2, T2.z + T2.d / 2 + 0.98], [T2.w / 2, T2.z - T2.d / 2 - 0.02],
  ], { y: T2.floor + 0.05, h: 0.98, mat: M.steel });

  // T1 (high, rear)
  stilts(T1, M.woodDark, { nX: 1 });
  const r1 = shell(T1, M.wallRib(), M.wallCorten(),
    { roof: 'gable', pitch: 30, doorSide: 1, boardedWin: true });
  railing(g, [
    [-T1.w / 2, T1.z + T1.d / 2 + 0.98], [T1.w / 2, T1.z + T1.d / 2 + 0.98],
  ], { y: T1.floor + 0.05, h: 0.98, mat: M.steel });

  // switchback stairs
  g.add(stairFlight([T3.w / 2 + 1.7, 0, T3.z - 1.6],
    [T3.w / 2 + 0.15, T3.floor + 0.05, T3.z - 0.6],
    { width: 0.9, steps: 6, treadMat: M.wood, railMat: M.steel, railSide: 1 }));
  g.add(stairFlight([T3.w / 2 + 0.45, T3.floor + 0.05, T3.z + 0.9],
    [T2.w / 2 + 0.45, T2.floor + 0.05, T2.z - 1.15],
    { width: 0.9, steps: 8, treadMat: M.wood, railMat: M.steel, railSide: -1 }));
  g.add(stairFlight([-T2.w / 2 - 0.5, T2.floor + 0.05, T2.z + 1.1],
    [-T1.w / 2 - 0.5, T1.floor + 0.05, T1.z - 1.05],
    { width: 0.9, steps: 8, treadMat: M.wood, railMat: M.steel, railSide: 1 }));

  // landings
  g.add(box(1.0, 0.07, 1.0, M.wood, T3.w / 2 + 0.5, T3.floor + 0.03, T3.z + 1.0));
  g.add(box(1.0, 0.07, 1.0, M.wood, -T2.w / 2 - 0.5, T2.floor + 0.03, T2.z + 1.15));
  railing(g, [[T3.w / 2 + 0.95, T3.z + 0.5], [T3.w / 2 + 0.95, T3.z + 1.5]],
    { y: T3.floor + 0.05, h: 0.98, mat: M.steel });

  // shared roof details + undercroft screen
  flue(g, {
    x: T1.w / 2 - 0.7, y0: r1.ridgeY - 0.1, y1: r1.ridgeY + 1.0,
    z: T1.z + 0.5, mat: M.steelBare,
  });
  flue(g, {
    x: -T3.w / 2 + 0.8, y0: r3.ridgeY - 0.2, y1: r3.ridgeY + 0.9,
    z: T3.z - 0.4, mat: M.steelBare, r: 0.06,
  });
  const scr = sinSheet(T2.w - 0.4, 1.5, M.wallRib());
  scr.position.set(0, 0.85, T2.z - T2.d / 2 + 0.08);
  g.add(scr);

  return { group: g, focus: [0, 2.4, 0] };
}

/* ------------------------------------------------------------ registry */

const BUILDERS = {
  silo: buildSilo,
  gantry: buildGantry,
  bus: buildBus,
  chapel: buildChapel,
  terrace: buildTerrace,
};

/**
 * Build one variant. `assets` may provide { containerRed, containerBlue }
 * (cloned into the scene); builders fall back to proxy boxes in Node.
 */
export function buildVariant(id, M, assets = null) {
  const fn = BUILDERS[id];
  if (!fn) throw new Error(`unknown variant ${id}`);
  return fn(M, assets);
}
