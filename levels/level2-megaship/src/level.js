// Static level construction: tunnels, rooms (with real wall openings), exterior modules.
// Returns "sites" that the dynamic systems (airlocks, crates, swings, explosions...) use.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GeoBuilder, offsetPoly, ringGeometry, wallWithHoles, trackHoles } from './builder.js';
import { newFrame } from './track.js';
import { rng } from './textures.js';

export const TUNNEL = [[-8, 0], [8, 0], [10.5, 2.5], [10.5, 7], [7, 10.5], [-7, 10.5], [-10.5, 7], [-10.5, 2.5]];
export const GALLERY = [[-11, 0], [11, 0], [14, 3], [14, 12], [10, 16], [-10, 16], [-14, 12], [-14, 3]];
const TUBE_R = 10, TUBE_C = 4.5;

class BuilderSet {
  constructor() { this.map = new Map(); }
  get(name) { if (!this.map.has(name)) this.map.set(name, new GeoBuilder()); return this.map.get(name); }
  toGroup(M, group, { castShadow = false } = {}) {
    for (const [name, b] of this.map) {
      if (b.vcount === 0) continue;
      const mat = M[name] || (name.startsWith('container') ? M.containers[+name.slice(9)] : null);
      if (!mat) { console.warn('missing material', name); continue; }
      const mesh = new THREE.Mesh(b.build(), mat);
      mesh.name = name;
      mesh.castShadow = castShadow;
      if (name === 'glass' || name === 'barrier' || name === 'chevron') mesh.renderOrder = 2;
      group.add(mesh);
    }
    return group;
  }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _fr = newFrame();

function boxGeo(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
function addBox(b, cx, cy, cz, w, h, d, rot = null, uvScale = 8) {
  const g = boxGeo(w, h, d);
  // world-ish uv scale so textures don't stretch
  const uv = g.attributes.uv, nor = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    const su = nx > 0.5 ? d : w, sv = ny > 0.5 ? d : h;
    uv.setXY(i, uv.getX(i) * su / uvScale, uv.getY(i) * sv / uvScale);
  }
  _q.identity(); if (rot) _q.setFromEuler(rot);
  _m.compose(_p.set(cx, cy, cz), _q, _s.set(1, 1, 1));
  b.addGeometry(g, _m);
}

export function buildLevel(track, M, shipRoot) {
  const R = rng(2024);
  const S = new BuilderSet();          // static, rigid with ship
  const BR = new BuilderSet();         // detachable bridge tube
  const sites = {
    airlocks: [], shutters: [], swings: [], beams: [], fires: [], sparks: [], crateZones: [],
    breaches: [], racks: [], explosionSpots: [], bridge: null, hangarDoor: null, bayDoors: null,
    core: null, finishS: track.finishS, startS: track.startS, signs: [], lightsFlicker: [],
    exteriorBoxes: [], greebleBoxes: [],
  };
  const ribInst = { tunnel: [], tunnelHeavy: [], gallery: [], galleryHeavy: [], tube: [], skel: [] };

  // ------------------------------------------------------------ tunnel-like segments
  const winPattern = (s, side, kind) => {
    const bay = Math.floor(s / 24);
    const h = Math.abs(Math.sin(bay * 91.7 + (side > 0 ? 3.1 : 7.9)) * 1000) % 1;
    if (kind === 'gallery') return h > 0.08;
    if (kind === 'corkscrew') return h > 0.25;
    return h > 0.3;
  };

  function sweepProfileEdges(set, s0, s1, prof, edgeMat, step, opts = {}) {
    const n = prof.length;
    for (let k = 0; k < n; k++) {
      const mat = edgeMat(k);
      if (!mat) continue;
      const a = prof[k], b = prof[(k + 1) % n];
      set.get(mat).sweep(track, s0, s1, [a, b], { step, center: opts.center || [0, 5], inward: opts.inward !== false, uTile: opts.uTile || 8, vTile: opts.vTile || 8 });
    }
  }

  function tunnelSegment(set, s0, s1, kind) {
    const prof = kind === 'gallery' ? GALLERY : TUNNEL;
    const H = kind === 'gallery' ? 16 : 10.5;
    const center = [0, H / 2];
    const outer = offsetPoly(prof, 0.9);
    const n = prof.length;
    // edge roles: 0 floor,1 lowR,2 wallR,3 upR,4 ceil,5 upL,6 wallL,7 lowL
    const step = 2;
    const bay = 24;
    for (let b0 = s0; b0 < s1 - 0.01; b0 = Math.min(s1, (Math.floor(b0 / bay) + 1) * bay)) {
      const b1 = Math.min(s1, (Math.floor(b0 / bay) + 1) * bay);
      if (b1 - b0 < 0.05) continue;
      const wr = winPattern(b0, 1, kind), wl = winPattern(b0, -1, kind);
      const role = (k) => {
        if (k === 0) return 'floor';
        if (k === 4) return 'wallDark';
        if (k === 1 || k === 7) return 'wallDark';
        if (k === 2 || k === 3) return wr ? 'glass' : 'wall';
        return wl ? 'glass' : 'wall';
      };
      sweepProfileEdges(set, b0, b1, prof, role, step, { center, uTile: kind === 'gallery' ? 10 : 8 });
      // outer hull skin (skip where windows are)
      for (let k = 0; k < n; k++) {
        const r = role(k);
        if (r === 'glass') continue;
        set.get('hull').sweep(track, b0, b1, [outer[k], outer[(k + 1) % n]], { step, center, inward: false, uTile: 12, vTile: 12 });
      }
    }
    // lights & trims
    const W = prof[1][0];
    set.get('stripCyan').sweep(track, s0, s1, [[W - 0.9, 0.03], [W - 0.35, 0.03]], { step, center, uTile: 0.55, vTile: 12 });
    set.get('stripCyan').sweep(track, s0, s1, [[-W + 0.35, 0.03], [-W + 0.9, 0.03]], { step, center, uTile: 0.55, vTile: 12 });
    set.get('stripWhite').sweep(track, s0, s1, [[-1.3, H - 0.06], [1.3, H - 0.06]], { step, center, uTile: 2.6, vTile: 9 });
    set.get('chevron').sweep(track, s0, s1, [[-0.8, 0.025], [0.8, 0.025]], { step, center, uTile: 1.6, vTile: 7 });
    const wx = prof[2][0] - 0.06;
    set.get(kind === 'gallery' ? 'stripWarm' : 'stripCyan').sweep(track, s0, s1, [[wx, 1.6], [wx, 2.0]], { step, center, uTile: 0.4, vTile: 6 });
    set.get(kind === 'gallery' ? 'stripWarm' : 'stripCyan').sweep(track, s0, s1, [[-wx, 2.0], [-wx, 1.6]], { step, center, uTile: 0.4, vTile: 6 });
    // pipes along the low slopes
    const circ = (cx, cy, r, segs = 10) => Array.from({ length: segs + 1 }, (_, i) => [cx + Math.cos(i / segs * Math.PI * 2) * r, cy + Math.sin(i / segs * Math.PI * 2) * r]);
    const px = prof[1][0] + 0.9, py = 1.1;
    for (const sx of [1, -1]) {
      set.get('pipe').sweep(track, s0, s1, circ(sx * px, py, 0.32), { step, smooth: true, inward: false, center: [sx * px, py], uTile: 2, vTile: 4 });
      set.get('pipeBlue').sweep(track, s0, s1, circ(sx * (px + 0.15), py + 0.85, 0.22), { step, smooth: true, inward: false, center: [sx * (px + 0.15), py + 0.85], uTile: 2, vTile: 4 });
    }
    // ribs
    const rs = kind === 'gallery' ? 8 : 6;
    for (let s = Math.ceil(s0 / rs) * rs; s < s1; s += rs) {
      const heavy = Math.round(s / rs) % 4 === 0;
      const key = (kind === 'gallery' ? 'gallery' : 'tunnel') + (heavy ? 'Heavy' : '');
      ribInst[key].push(track.matrix(s, new THREE.Matrix4()));
      if (heavy && kind !== 'gallery') {
        // little emergency light on heavy ribs
        sites.lightsFlicker.push({ s, kind });
      }
    }
  }

  function skeletonSegment(set, s0, s1, front) {
    const step = 2;
    const center = [0, 5];
    // floor deck (with underside) – the only continuous surface
    set.get('floor').sweep(track, s0, s1, [[-8, 0], [8, 0]], { step, center, uTile: 8, vTile: 8 });
    set.get('burnt').sweep(track, s0, s1, [[8, 0], [8, -1.4]], { step, center: [0, -0.7], inward: false });
    set.get('burnt').sweep(track, s0, s1, [[-8, -1.4], [-8, 0]], { step, center: [0, -0.7], inward: false });
    set.get('hull').sweep(track, s0, s1, [[8, -1.4], [-8, -1.4]], { step, center: [0, 0], inward: false, uTile: 12, vTile: 12 });
    set.get('stripRed').sweep(track, s0, s1, [[7.3, 0.03], [7.8, 0.03]], { step, center, uTile: 0.5, vTile: 10 });
    set.get('stripRed').sweep(track, s0, s1, [[-7.8, 0.03], [-7.3, 0.03]], { step, center, uTile: 0.5, vTile: 10 });
    set.get('chevron').sweep(track, s0, s1, [[-0.8, 0.025], [0.8, 0.025]], { step, center, uTile: 1.6, vTile: 7 });
    set.get('barrier').sweep(track, s0, s1, [[8, 0], [8, 1.3]], { step, center, uTile: 1.3, vTile: 10 });
    set.get('barrier').sweep(track, s0, s1, [[-8, 1.3], [-8, 0]], { step, center, uTile: 1.3, vTile: 10 });
    // surviving wall panels in some 6m bays, bent ribs
    for (let s = Math.ceil(s0 / 6) * 6; s < s1 - 6; s += 6) {
      const r = R();
      if (r < 0.75) ribInst.skel.push(track.matrix(s, new THREE.Matrix4()));
      if (r < 0.35) {
        const side = R() < 0.5 ? 1 : -1;
        const prof = [[side * 8, 0], [side * 10.5, 2.5], [side * 10.5, 7]];
        set.get('wall').sweep(track, s, s + 6, prof, { step: 3, center });
        set.get('hull').sweep(track, s, s + 6, offsetPoly(TUNNEL, 0.9).slice(side > 0 ? 1 : 6, side > 0 ? 4 : 8), { step: 3, center, inward: false });
      }
      if (r > 0.6) sites.sparks.push({ s: s + 3, d: (R() < 0.5 ? -1 : 1) * 9.5, h: 6 + R() * 3 });
      if (r > 0.85) sites.fires.push({ s: s + 3, d: (R() < 0.5 ? -1 : 1) * 9, h: 0.5, scale: 2 });
    }
    sites.explosionSpots.push({ s: (s0 + s1) / 2, spread: (s1 - s0) / 2 });
  }

  function bridgeSegment(set, s0, s1) {
    const step = 2;
    const center = [0, TUBE_C];
    const yF = 0, xF = Math.sqrt(TUBE_R * TUBE_R - TUBE_C * TUBE_C);
    set.get('floor').sweep(track, s0, s1, [[-xF, yF], [xF, yF]], { step, center, uTile: 8, vTile: 8 });
    const a0 = Math.asin(-TUBE_C / TUBE_R), a1 = Math.PI - a0;
    const arc = [];
    const segs = 16;
    for (let i = 0; i <= segs; i++) { const a = a0 + (a1 - a0) * i / segs; arc.push([Math.cos(a) * TUBE_R, TUBE_C + Math.sin(a) * TUBE_R]); }
    for (let i = 0; i < segs; i++) set.get('glass').sweep(track, s0, s1, [arc[i], arc[i + 1]], { step, center, uTile: 6, vTile: 6 });
    const belly = [];
    for (let i = 0; i <= 8; i++) { const a = a1 + (Math.PI * 2 + a0 - a1) * i / 8; belly.push([Math.cos(a) * (TUBE_R + 0.6), TUBE_C + Math.sin(a) * (TUBE_R + 0.6)]); }
    set.get('hull').sweep(track, s0, s1, belly, { step, center, inward: false, smooth: true, uTile: 12, vTile: 12 });
    set.get('stripCyan').sweep(track, s0, s1, [[xF - 0.9, 0.03], [xF - 0.35, 0.03]], { step, center, uTile: 0.55, vTile: 12 });
    set.get('stripCyan').sweep(track, s0, s1, [[-xF + 0.35, 0.03], [-xF + 0.9, 0.03]], { step, center, uTile: 0.55, vTile: 12 });
    set.get('chevron').sweep(track, s0, s1, [[-0.8, 0.025], [0.8, 0.025]], { step, center, uTile: 1.6, vTile: 7 });
    for (let s = s0 + 3; s < s1 - 2; s += 5) ribInst.tube.push({ s, set: 'bridge' });
  }

  function deckSegment(set, s0, s1, roomFloorY) {
    const step = 2;
    const center = [0, -0.6];
    set.get('floor').sweep(track, s0, s1, [[-10, 0], [10, 0]], { step, center: [0, 5], uTile: 8, vTile: 8 });
    set.get('rib').sweep(track, s0, s1, [[10, 0], [10.6, -1.6]], { step, center, inward: false, uTile: 2, vTile: 8 });
    set.get('rib').sweep(track, s0, s1, [[-10.6, -1.6], [-10, 0]], { step, center, inward: false, uTile: 2, vTile: 8 });
    set.get('darkMetal').sweep(track, s0, s1, [[10.6, -1.6], [-10.6, -1.6]], { step, center, inward: false });
    set.get('barrier').sweep(track, s0, s1, [[10, 0], [10, 1.4]], { step, center: [0, 5], uTile: 1.4, vTile: 10 });
    set.get('barrier').sweep(track, s0, s1, [[-10, 1.4], [-10, 0]], { step, center: [0, 5], uTile: 1.4, vTile: 10 });
    set.get('stripCyan').sweep(track, s0, s1, [[9.2, 0.03], [9.8, 0.03]], { step, center: [0, 5], uTile: 0.6, vTile: 12 });
    set.get('stripCyan').sweep(track, s0, s1, [[-9.8, 0.03], [-9.2, 0.03]], { step, center: [0, 5], uTile: 0.6, vTile: 12 });
    set.get('chevron').sweep(track, s0, s1, [[-0.8, 0.025], [0.8, 0.025]], { step, center: [0, 5], uTile: 1.6, vTile: 7 });
    // rail posts + support pylons
    const postGeo = boxGeo(0.25, 1.5, 0.25);
    for (let s = s0 + 2; s < s1; s += 4) {
      for (const d of [-10.05, 10.05]) {
        track.matrix(s, _m, d, 0.75);
        S.get('metal').addGeometry(postGeo, _m);
      }
    }
    for (let s = s0 + 12; s < s1 - 6; s += 34) {
      track.frame(s, _fr);
      const top = _fr.P.y - 1.6, len = top - roomFloorY;
      if (len < 2) continue;
      const g = boxGeo(2.2, len, 2.2);
      _m.makeTranslation(_fr.P.x, roomFloorY + len / 2, _fr.P.z);
      S.get('rib').addGeometry(g, _m);
      const cap = boxGeo(6, 1.2, 3);
      _m.makeTranslation(_fr.P.x, top - 0.4, _fr.P.z);
      S.get('darkMetal').addGeometry(cap, _m);
      // hazard collar
      const col = boxGeo(2.5, 1.5, 2.5);
      _m.makeTranslation(_fr.P.x, roomFloorY + 0.75, _fr.P.z);
      S.get('hazard').addGeometry(col, _m);
    }
  }

  for (const seg of track.segments) {
    const { kind, s0, s1 } = seg;
    if (kind === 'tunnel' || kind === 'corkscrew' || kind === 'gallery') tunnelSegment(S, s0, s1, kind);
    else if (kind === 'skeleton') skeletonSegment(S, s0, s1, s0 > track.length / 2);
    else if (kind === 'bridge') bridgeSegment(BR, s0, s1);
    else if (kind === 'hangar') deckSegment(S, s0, s1, -14);
    else if (kind === 'hold') deckSegment(S, s0, s1, -40);
    else if (kind === 'bow') deckSegment(S, s0, s1, -12);
  }

  // ------------------------------------------------------------ rib instancing
  const ribGeos = {
    tunnel: ringGeometry(offsetPoly(TUNNEL, 1.25), clampFloor(offsetPoly(TUNNEL, -0.3)), 0.7),
    tunnelHeavy: ringGeometry(offsetPoly(TUNNEL, 1.8), clampFloor(offsetPoly(TUNNEL, -0.75)), 1.6),
    gallery: ringGeometry(offsetPoly(GALLERY, 1.3), clampFloor(offsetPoly(GALLERY, -0.35)), 0.9),
    galleryHeavy: ringGeometry(offsetPoly(GALLERY, 2.0), clampFloor(offsetPoly(GALLERY, -0.9)), 2.0),
    skel: ringGeometry(offsetPoly(TUNNEL, 1.1), clampFloor(offsetPoly(TUNNEL, -0.25)), 0.6),
  };
  function clampFloor(poly) { return poly.map(([x, y]) => [x, y < 0.3 ? -0.05 : y]); }
  const ribGroup = new THREE.Group();
  for (const key of Object.keys(ribGeos)) {
    const list = ribInst[key];
    if (!list.length) continue;
    const mat = key.includes('Heavy') ? M.rib : M.darkMetal;
    const im = new THREE.InstancedMesh(ribGeos[key], mat, list.length);
    list.forEach((m, i) => {
      if (key === 'skel') { // bent / sheared ribs
        const tw = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((R() - 0.5) * 0.25, (R() - 0.5) * 0.2, (R() - 0.5) * 0.35));
        m.multiply(tw);
      }
      im.setMatrixAt(i, m);
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    ribGroup.add(im);
  }
  shipRoot.add(ribGroup);

  // ------------------------------------------------------------ rooms
  const T = 3; // wall thickness
  function boxRoom(box, opts = {}) {
    const { x0, x1, y0, y1, z0, z1 } = box;
    const walls = {
      zmin: { o: [x0, y0, z0], u: [1, 0, 0], v: [0, 1, 0], w: x1 - x0, h: y1 - y0, oo: [x1, y0, z0 - T], ou: [-1, 0, 0], ov: [0, 1, 0] },
      zmax: { o: [x1, y0, z1], u: [-1, 0, 0], v: [0, 1, 0], w: x1 - x0, h: y1 - y0, oo: [x0, y0, z1 + T], ou: [1, 0, 0], ov: [0, 1, 0] },
      xmin: { o: [x0, y0, z1], u: [0, 0, -1], v: [0, 1, 0], w: z1 - z0, h: y1 - y0, oo: [x0 - T, y0, z0], ou: [0, 0, 1], ov: [0, 1, 0] },
      xmax: { o: [x1, y0, z0], u: [0, 0, 1], v: [0, 1, 0], w: z1 - z0, h: y1 - y0, oo: [x1 + T, y0, z1], ou: [0, 0, -1], ov: [0, 1, 0] },
      floor: { o: [x0, y0, z1], u: [1, 0, 0], v: [0, 0, -1], w: x1 - x0, h: z1 - z0, oo: [x0, y0 - T, z0], ou: [1, 0, 0], ov: [0, 0, 1] },
      ceil: { o: [x0, y1, z0], u: [1, 0, 0], v: [0, 0, 1], w: x1 - x0, h: z1 - z0, oo: [x0, y1 + T, z1], ou: [1, 0, 0], ov: [0, 0, -1] },
    };
    const res = {};
    for (const [name, wdef] of Object.entries(walls)) {
      const V = (a) => new THREE.Vector3(...a);
      for (const side of ['in', 'out']) {
        const o = V(side === 'in' ? wdef.o : wdef.oo), u = V(side === 'in' ? wdef.u : wdef.ou), v = V(side === 'in' ? wdef.v : wdef.ov);
        const hs = opts.holeSize || [24, 13];
        let holes = (name === 'floor' || name === 'ceil') ? [] : trackHoles(track, o, u, v, wdef.w, wdef.h, ...(opts.holeSizeFor?.(name) || hs));
        for (const ex of (opts.extraHoles || [])) {
          if (ex.wall !== name) continue;
          const c = V(ex.center).sub(o);
          holes.push({ u: c.dot(u), v: c.dot(v), w: ex.w, h: ex.h, ragged: ex.ragged });
        }
        const g = wallWithHoles(o, u, v, wdef.w, wdef.h, holes, side === 'in' ? 10 : 14);
        const mat = side === 'in' ? (name === 'floor' ? 'floor' : name === 'ceil' ? 'wallDark' : (opts.inMat || 'wall')) : (opts.outMat || 'hull');
        S.get(mat).addGeometry(g, _m.identity());
        if (side === 'in') res[name] = holes;
      }
    }
    sites.exteriorBoxes.push({ box, outMat: opts.outMat || 'hull' });
    // ceiling light panels
    const lp = new THREE.PlaneGeometry(6, 1.4);
    lp.rotateX(Math.PI / 2);
    for (let x = x0 + 15; x < x1 - 10; x += 22) for (let z = z0 + 12; z < z1 - 8; z += 16) {
      _m.makeTranslation(x, y1 - 0.15, z);
      S.get('lightPanel').addGeometry(lp, _m);
    }
    return res;
  }

  // Z1 Hangar
  const hangar = { x0: -90, x1: 90, y0: -14, y1: 46, z0: -1185, z1: -965 };
  boxRoom(hangar, {
    extraHoles: [{ wall: 'xmax', center: [90, 14, -1080], w: 150, h: 46 }],
    holeSize: [24, 13],
  });
  sites.hangarDoor = { center: new THREE.Vector3(90, 14, -1080), w: 150, h: 46 };
  hangarDecor(S, hangar);

  // Z3 Cargo hold with hull breaches
  const hold = { x0: -110, x1: 110, y0: -40, y1: 60, z0: -612, z1: -258 };
  const breaches = [
    { wall: 'xmin', center: [-110, 6, -505], w: 34, h: 26, ragged: true },
    { wall: 'xmin', center: [-110, 30, -350], w: 26, h: 22, ragged: true },
    { wall: 'ceil', center: [40, 60, -440], w: 30, h: 24, ragged: true },
  ];
  boxRoom(hold, { extraHoles: breaches, inMat: 'wallDark', holeSize: [24, 13] });
  for (const b of breaches) {
    const n = b.wall === 'xmin' ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 1, 0);
    sites.breaches.push({ pos: new THREE.Vector3(...b.center), normal: n, size: Math.max(b.w, b.h), zone: 'hold' });
    breachRim(S, new THREE.Vector3(...b.center), n, b.w, b.h);
  }
  holdDecor(S, hold);

  // Z5 Reactor module – octagonal prism around the corkscrew
  const reactor = { cx: 0, cz: 80, apo: 95, y0: -68, y1: 22 };
  octRoom(reactor);
  reactorDecor(S, reactor);

  // Z7 Bow escape bay
  const bow = { x0: -70, x1: 70, y0: -12, y1: 42, z0: 562, z1: 770 };
  boxRoom(bow, {
    extraHoles: [{ wall: 'zmax', center: [0, 14, 770], w: 96, h: 38 }],
    holeSizeFor: (name) => name === 'zmin' ? [32, 19.5] : [24, 13],
    outMat: 'hullWarm',
  });
  sites.bayDoors = { center: new THREE.Vector3(0, 14, 770), w: 96, h: 38 };
  bowDecor(S, bow);

  // ------------------------------------------------------------ octagon room
  function octRoom(o) {
    const Rc = o.apo / Math.cos(Math.PI / 8);
    const corners = [];
    for (let k = 0; k < 8; k++) {
      const a = (22.5 + 45 * k) * Math.PI / 180;
      corners.push(new THREE.Vector3(o.cx + Math.cos(a) * Rc, o.y0, o.cz + Math.sin(a) * Rc));
    }
    const h = o.y1 - o.y0;
    for (let k = 0; k < 8; k++) {
      const a = corners[k], b = corners[(k + 1) % 8];
      const u = b.clone().sub(a); const w = u.length(); u.normalize();
      const v = new THREE.Vector3(0, 1, 0);
      const nIn = new THREE.Vector3().crossVectors(u, v);
      const holeFor = (oo, uu) => {
        const holes = trackHoles(track, oo, uu, v, w, h, 24, 13);
        // gallery side gets the bigger opening
        return holes.map((ho) => (ho.s > track.length * 0.5 && track.kind[track.idx(ho.s + 4)] === 'gallery') ? { ...ho, w: Math.max(ho.w, 32), h: 19.5, v: ho.v + 3.25 } : ho);
      };
      S.get('wallDark').addGeometry(wallWithHoles(a, u, v, w, h, holeFor(a, u), 10), _m.identity());
      const oo = b.clone().addScaledVector(nIn, -T), ou = u.clone().negate();
      S.get('hull').addGeometry(wallWithHoles(oo, ou, v, w, h, holeFor(oo, ou), 14), _m.identity());
    }
    const pts = corners.map((c) => new THREE.Vector2(c.x, c.z));
    for (const [y, up, mat] of [[o.y0, true, 'floor'], [o.y1, false, 'wallDark'], [o.y0 - T, false, 'hull'], [o.y1 + T, true, 'hull']]) {
      S.get(mat).addGeometry(polyFace(pts, y, up), _m.identity());
    }
    sites.exteriorBoxes.push({ oct: o, outMat: 'hullWarm' });
  }

  function polyFace(pts, y, up) {
    const tris = THREE.ShapeUtils.triangulateShape(pts, []);
    const pos = [], nor = [], uv = [];
    for (const t of tris) {
      let [a, b, c] = t;
      // ensure winding matches requested normal
      const A = pts[a], B = pts[b], C = pts[c];
      const cross = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x); // in x-z (z as y)
      // in 3D (x, y, z) with z=pt.y: normal y-component = -cross
      const ny = -cross;
      if ((ny > 0) !== up) [b, c] = [c, b];
      for (const i of [a, b, c]) { pos.push(pts[i].x, y, pts[i].y); nor.push(0, up ? 1 : -1, 0); uv.push(pts[i].x / 12, pts[i].y / 12); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  }

  // ------------------------------------------------------------ decor
  function breachRim(set, c, n, w, h) {
    // jagged bent plates around the breach, pointing outward (blown out)
    const t1 = Math.abs(n.y) > 0.5 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const t2 = new THREE.Vector3().crossVectors(n, t1);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const p = c.clone().addScaledVector(t1, Math.cos(a) * w * 0.42).addScaledVector(t2, Math.sin(a) * h * 0.42).addScaledVector(n, 1 + R() * 2);
      const g = boxGeo(3 + R() * 4, 0.4, 2 + R() * 3);
      const look = new THREE.Matrix4().lookAt(new THREE.Vector3(), n.clone().add(new THREE.Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(0.8)), t2);
      _q.setFromRotationMatrix(look).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(R() - 0.5, R() * 3, R() - 0.5)));
      _m.compose(p, _q, _s.set(1, 1, 1));
      set.get(R() < 0.5 ? 'burnt' : 'hull').addGeometry(g, _m);
      if (i % 3 === 0) set.get('glowEdge').addGeometry(boxGeo(1.6, 0.5, 0.5), _m);
    }
  }

  function shuttleGeo(set, x, y, z, rotY, scale = 1) {
    const g = new THREE.Group();
    const parts = [];
    const add = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0) => parts.push({ geo, mat, px, py, pz, rx, ry, rz });
    add(boxGeo(7, 4, 20), 'hull', 0, 3, 0);
    add(new THREE.ConeGeometry(3.4, 8, 4, 1), 'hull', 0, 3, 13.5, Math.PI / 2, 0, Math.PI / 4);
    add(boxGeo(22, 0.6, 7), 'wallDark', 0, 2.2, -3);
    add(boxGeo(0.6, 5, 5), 'wallDark', 0, 6.5, -7);
    add(boxGeo(4, 1, 6), 'glass', 0, 5.2, 6);
    add(new THREE.CylinderGeometry(1.2, 1.6, 3, 10), 'darkMetal', -2, 3, -11, Math.PI / 2);
    add(new THREE.CylinderGeometry(1.2, 1.6, 3, 10), 'darkMetal', 2, 3, -11, Math.PI / 2);
    add(new THREE.CircleGeometry(1.1, 10), 'cyan', -2, 3, -12.55, 0, Math.PI);
    add(new THREE.CircleGeometry(1.1, 10), 'cyan', 2, 3, -12.55, 0, Math.PI);
    for (const sx of [-3, 3]) add(boxGeo(0.4, 2, 0.4), 'metal', sx, 0.6, 4);
    add(boxGeo(0.4, 2, 0.4), 'metal', 0, 0.6, -7);
    const base = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), new THREE.Vector3(scale, scale, scale));
    for (const p of parts) {
      const lm = new THREE.Matrix4().compose(new THREE.Vector3(p.px, p.py, p.pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx, p.ry, p.rz)), new THREE.Vector3(1, 1, 1));
      set.get(p.mat).addGeometry(p.geo, base.clone().multiply(lm));
    }
  }

  function farFromTrack(x, y, z, minD) {
    let best = Infinity;
    for (let i = 0; i < track.n; i += 3) {
      const dx = track.P[i * 3] - x, dy = track.P[i * 3 + 1] - y, dz = track.P[i * 3 + 2] - z;
      const d = dx * dx + dy * dy * 0.3 + dz * dz;
      if (d < best) best = d;
    }
    return Math.sqrt(best) > minD;
  }

  function hangarDecor(set, b) {
    shuttleGeo(set, -58, b.y0, -1120, 0.4, 1.3);
    shuttleGeo(set, -62, b.y0, -1030, 0.2, 1.1);
    shuttleGeo(set, 50, b.y0, -1010, -2.6, 1.2);
    // crate stacks along the back wall
    for (let i = 0; i < 26; i++) {
      const x = -80 + R() * 160, z = -1180 + R() * 30;
      const n = 1 + (R() * 3) | 0;
      for (let k = 0; k < n; k++) addBox(set.get('crate'), x, b.y0 + 1.6 + k * 3.2, z, 3.2, 3.2, 3.2, new THREE.Euler(0, R() * 0.4, 0), 3.2);
    }
    // overhead gantry
    for (const z of [-1150, -1060, -990]) {
      addBox(set.get('rib'), 0, b.y1 - 4, z, 178, 2.5, 3, null, 6);
      addBox(set.get('darkMetal'), (R() - 0.5) * 100, b.y1 - 6.5, z, 6, 3, 5);
    }
    // wall signage
    const sg = new THREE.PlaneGeometry(60, 15);
    const sm = M.sign(['HANGAR BAY 07', 'LEVIATHAN-CLASS · DECK 12'], { fg: '#5ff6ff' });
    const sign = new THREE.Mesh(sg, sm);
    sign.position.set(0, 30, b.z0 + 0.5);
    shipRoot.add(sign);
    // start grid stripe
    const s0 = track.startS + 12;
    const cg = new THREE.PlaneGeometry(20, 2);
    cg.rotateX(-Math.PI / 2);
    track.matrix(s0, _m, 0, 0.04);
    const start = new THREE.Mesh(cg, M.checker);
    start.applyMatrix4(_m);
    shipRoot.add(start);
    sites.signs.push(sign);
  }

  function holdDecor(set, b) {
    const cont = new THREE.BoxGeometry(14, 4.2, 4.2);
    // stacked containers in rows on the hold floor
    const lists = M.containers.map(() => []);
    for (let row = 0; row < 14; row++) {
      for (let col = 0; col < 9; col++) {
        const x = b.x0 + 12 + col * 24 + (R() - 0.5) * 2;
        const z = b.z0 + 14 + row * 24 + (R() - 0.5) * 2;
        const hmax = 1 + (R() * 6) | 0;
        for (let k = 0; k < hmax; k++) {
          const y = b.y0 + 2.1 + k * 4.2;
          if (!farFromTrack(x, y, z, 16)) break;
          const ry = (row % 2 ? Math.PI / 2 : 0) + (R() - 0.5) * 0.1;
          const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1));
          lists[(R() * lists.length) | 0].push(m);
        }
      }
    }
    lists.forEach((l, i) => {
      if (!l.length) return;
      const im = new THREE.InstancedMesh(cont, M.containers[i], l.length);
      l.forEach((m, k) => im.setMatrixAt(k, m));
      im.computeBoundingSphere();
      shipRoot.add(im);
    });
    // ceiling crane rails
    for (const x of [-60, 0, 60]) addBox(set.get('rib'), x, b.y1 - 3, (b.z0 + b.z1) / 2, 3, 3, b.z1 - b.z0 - 4, null, 6);
    for (let z = b.z0 + 40; z < b.z1; z += 70) addBox(set.get('darkMetal'), 0, b.y1 - 6, z, b.x1 - b.x0 - 6, 3.2, 4);
    // swinging containers hang from points above the deck
    for (const f of [0.18, 0.34, 0.52, 0.7, 0.86]) {
      const seg = track.segments.find((g) => g.kind === 'hold');
      const s = seg.s0 + (seg.s1 - seg.s0) * f;
      track.frame(s, _fr);
      sites.swings.push({ s, pivot: _fr.P.clone().add(new THREE.Vector3(0, b.y1 - 4 - _fr.P.y, 0)), deckY: _fr.P.y });
    }
    const seg = track.segments.find((g) => g.kind === 'hold');
    sites.crateZones.push({ s0: seg.s0 + 10, s1: seg.s1 - 10, count: 14, half: 9, top: 6, kind: 'hold' });
    const sm = M.sign(['CARGO HOLD C', '⚠ HULL BREACH · DECOMPRESSION'], { fg: '#ffb43a' });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(50, 12.5), sm);
    sign.position.set(0, 40, b.z0 + 0.5);
    shipRoot.add(sign);
    sites.explosionSpots.push({ s: (seg.s0 + seg.s1) / 2, spread: (seg.s1 - seg.s0) / 2 });
  }

  function reactorDecor(set, o) {
    // the core column
    const core = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, o.y1 - o.y0, 32, 1, true), M.core);
    core.position.set(o.cx, (o.y0 + o.y1) / 2, o.cz);
    shipRoot.add(core);
    sites.core = { mesh: core, center: new THREE.Vector3(o.cx, (o.y0 + o.y1) / 2, o.cz), r: 9, y0: o.y0, y1: o.y1 };
    // containment rings
    for (let y = o.y0 + 6; y < o.y1; y += 9) {
      const ring = new THREE.TorusGeometry(11, 1.2, 8, 32);
      ring.rotateX(Math.PI / 2);
      _m.makeTranslation(o.cx, y, o.cz);
      set.get('rib').addGeometry(ring, _m);
    }
    // support struts inside (r<46) and outside (r>74) the helix
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + 0.2;
      for (const [r0, r1] of [[12, 44], [76, 93]]) {
        const rm = (r0 + r1) / 2, len = r1 - r0;
        for (const y of [o.y0 + 4, o.y1 - 4]) {
          const g = boxGeo(len, 2, 2);
          _m.compose(new THREE.Vector3(o.cx + Math.cos(a) * rm, y, o.cz + Math.sin(a) * rm), _q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a), _s.set(1, 1, 1));
          set.get('darkMetal').addGeometry(g, _m);
        }
      }
    }
    const seg = track.segments.find((g) => g.kind === 'corkscrew');
    sites.explosionSpots.push({ s: (seg.s0 + seg.s1) / 2, spread: (seg.s1 - seg.s0) / 2 });
    sites.crateZones.push({ s0: seg.s0 + 20, s1: seg.s1 - 30, count: 10, half: 7.2, top: 9, kind: 'tunnel' });
  }

  function bowDecor(set, b) {
    // escape pods along the walls
    const pod = new THREE.CapsuleGeometry(2.4, 5, 4, 12);
    const ring = new THREE.TorusGeometry(2.6, 0.25, 6, 16);
    for (let i = 0; i < 9; i++) {
      for (const x of [b.x0 + 5, b.x1 - 5]) {
        const z = b.z0 + 20 + i * 20;
        _m.compose(new THREE.Vector3(x, 10, z), _q.setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)), _s.set(1, 1, 1));
        set.get('wall').addGeometry(pod, _m);
        _m.compose(new THREE.Vector3(x + (x < 0 ? 2 : -2), 10, z), _q.setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), _s.set(1, 1, 1));
        set.get(i % 3 === 0 ? 'red' : 'amber').addGeometry(ring, _m);
      }
    }
    // finish arch
    const fs = track.finishS;
    track.matrix(fs, _m);
    const arch = new THREE.Group();
    const leg = boxGeo(2, 16, 2);
    const archMat = M.rib;
    for (const x of [-12, 12]) { const l = new THREE.Mesh(leg, archMat); l.position.set(x, 8, 0); arch.add(l); }
    const top = new THREE.Mesh(boxGeo(26, 3, 2), archMat); top.position.set(0, 16, 0); arch.add(top);
    const chk = new THREE.Mesh(new THREE.PlaneGeometry(24, 2.2), M.checker); chk.position.set(0, 16, -1.05); chk.rotation.y = Math.PI; arch.add(chk);
    const fsign = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.5), M.sign(['FINISH'], { fg: '#ffffff', bg: '#c4101a' }));
    fsign.position.set(0, 19.5, -1.05); fsign.rotation.y = Math.PI; arch.add(fsign);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(20, 2.5).rotateX(-Math.PI / 2), M.checker); line.position.set(0, 0.05, 0); arch.add(line);
    arch.applyMatrix4(_m);
    shipRoot.add(arch);
    const sm = M.sign(['BOW ESCAPE BAY', 'LAUNCH DOORS · ATMOSPHERIC ENTRY'], { fg: '#ff8a3a' });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(50, 12.5), sm);
    sign.position.set(-b.x0 * 0 - 0, 33, b.z0 + 0.5);
    shipRoot.add(sign);
  }

  // ------------------------------------------------------------ zone signs at tunnel entries
  const zoneSign = (s, lines, fg) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(13, 3.2), M.sign(lines, { fg, w: 1024, h: 256 }));
    track.matrix(s, _m, 0, 8.6);
    m.applyMatrix4(_m);
    m.rotateY(Math.PI);
    shipRoot.add(m);
  };
  const segK = (k) => track.segments.find((g) => g.kind === k);
  zoneSign(segK('tunnel').s0 + 14, ['ENGINE SPINE', 'GRAV PLATING UNSTABLE'], '#5ff6ff');
  zoneSign(segK('corkscrew').s0 + 14, ['REACTOR CORKSCREW', 'CORE CONTAINMENT 31%'], '#ff6a3a');
  zoneSign(segK('gallery').s0 + 16, ['RE-ENTRY GALLERY', 'HULL TEMP CRITICAL'], '#ffb43a');

  // ------------------------------------------------------------ exterior structures
  buildExterior();

  function buildExterior() {
    // engine block behind the hangar
    addBox(S.get('hull'), 0, 12, -1250, 210, 90, 124, null, 14);
    const nozzleGeo = new THREE.CylinderGeometry(14, 19, 26, 20, 1, true);
    const glowGeo = new THREE.CircleGeometry(13.5, 20);
    sites.nozzles = [];
    for (const [x, y] of [[-60, -10], [0, -10], [60, -10], [-30, 35], [30, 35]]) {
      _m.compose(new THREE.Vector3(x, y, -1325), _q.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), _s.set(1, 1, 1));
      S.get('darkMetal').addGeometry(nozzleGeo, _m);
      const glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.4, 3.0) }));
      glow.position.set(x, y, -1314); glow.rotation.y = Math.PI;
      shipRoot.add(glow);
      sites.nozzles.push(glow);
    }
    // spine truss around the engine-spine tunnel + cargo racks
    const segT = segK('tunnel');
    const zA = -962, zB = -615;
    for (const [x, y] of [[-75, -30], [75, -30], [-75, 48], [75, 48]]) addBox(S.get('rib'), x, y, (zA + zB) / 2, 4, 4, zB - zA, null, 6);
    for (let z = zA + 10; z < zB; z += 40) {
      addBox(S.get('darkMetal'), -75, 9, z, 3, 78, 3);
      addBox(S.get('darkMetal'), 75, 9, z, 3, 78, 3);
      addBox(S.get('darkMetal'), 0, -30, z, 150, 3, 3);
      addBox(S.get('darkMetal'), 0, 48, z, 150, 3, 3);
      // racks for exterior cargo (dynamic containers are clamped onto these)
      for (const x of [-92, 92]) for (const y of [-14, 4, 22, 40]) {
        if (R() < 0.85) sites.racks.push({ pos: new THREE.Vector3(x, y, z + 20), side: Math.sign(x) });
      }
    }
    // hull plating "keel" under the spine so the windows frame structure
    addBox(S.get('hull'), 0, -46, (zA + zB) / 2, 120, 10, zB - zA, null, 14);

    // torn rear edge (behind the hold) and torn front stub
    const tornGirders = (zFrom, zTo, dir, count) => {
      for (let i = 0; i < count; i++) {
        const x = (R() - 0.5) * 200, y = -30 + R() * 80;
        const len = 20 + R() * Math.abs(zTo - zFrom);
        const z = zFrom + dir * len / 2;
        let clear = true; // keep the race line clear
        for (let k = 0; k <= 6 && clear; k++) clear = farFromTrack(x, y, zFrom + dir * len * k / 6, 18);
        if (!clear) continue;
        const rot = new THREE.Euler((R() - 0.5) * 0.4, (R() - 0.5) * 0.4, R());
        addBox(S.get(R() < 0.4 ? 'burnt' : 'rib'), x, y, z, 2.5 + R() * 2, 2.5 + R() * 2, len, rot, 6);
        if (R() < 0.3) sites.sparks.push({ world: new THREE.Vector3(x, y, zFrom + dir * len) });
      }
      // ragged hull plates
      for (let i = 0; i < count * 0.8; i++) {
        const x = (R() - 0.5) * 220, y = -40 + R() * 100;
        const z = zFrom + dir * R() * 25;
        if (!farFromTrack(x, y, z, 22)) continue;
        addBox(S.get(R() < 0.5 ? 'hull' : 'burnt'), x, y, z, 6 + R() * 18, 0.8, 6 + R() * 14, new THREE.Euler(R() * 3, R() * 3, R() * 3), 10);
      }
    };
    tornGirders(-258, -196, 1, 46);
    tornGirders(-15, -128, -1, 46);
    sites.explosionSpots.push({ world: true, z0: -260, z1: -10 });

    // front half: burning hull blocks flanking the gallery
    addBox(S.get('hullWarm'), 140, -40, 370, 110, 90, 380, null, 14);
    addBox(S.get('hullWarm'), -120, -60, 380, 90, 70, 360, null, 14);
    addBox(S.get('hullWarm'), 10, -110, 370, 220, 30, 400, null, 14);
    sites.exteriorBoxes.push({ box: { x0: 85, x1: 195, y0: -85, y1: 5, z0: 180, z1: 560 }, outMat: 'hullWarm', solid: true });
    sites.exteriorBoxes.push({ box: { x0: -165, x1: -75, y0: -95, y1: -25, z0: 200, z1: 560 }, outMat: 'hullWarm', solid: true });
    // bridge tower on top of the bow
    addBox(S.get('hullWarm'), 0, 62, 690, 60, 34, 70, null, 14);
    addBox(S.get('glowEdge'), 0, 66, 726, 50, 3, 0.6);
    addBox(S.get('hull'), 0, 92, 700, 6, 30, 6);

    // greebles on all exterior boxes (instanced)
    const gList = [];
    const addG = (x, y, z, sx, sy, sz) => gList.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)));
    for (const eb of sites.exteriorBoxes) {
      if (!eb.box) continue;
      const b = eb.box;
      const area = (b.x1 - b.x0) * (b.z1 - b.z0);
      const n = Math.min(400, area / 260) | 0;
      for (let i = 0; i < n; i++) {
        const x = b.x0 + R() * (b.x1 - b.x0), z = b.z0 + R() * (b.z1 - b.z0);
        const sx = 2 + R() * 9, sy = 0.6 + R() * 3, sz = 2 + R() * 9;
        const top = eb.solid ? b.y1 : b.y1 + T;
        addG(x, top + sy / 2, z, sx, sy, sz);
        if (R() < 0.6) {
          const bottom = eb.solid ? b.y0 : b.y0 - T;
          addG(x, bottom - sy / 2, z, sx, sy, sz);
        }
      }
      const sideN = Math.min(200, ((b.z1 - b.z0) * (b.y1 - b.y0)) / 300) | 0;
      for (let i = 0; i < sideN; i++) {
        const y = b.y0 + R() * (b.y1 - b.y0), z = b.z0 + R() * (b.z1 - b.z0);
        const sx = 0.6 + R() * 2.5, sy = 2 + R() * 6, sz = 2 + R() * 10;
        const off = eb.solid ? 0 : T;
        if (R() < 0.5) addG(b.x0 - off - sx / 2, y, z, sx, sy, sz); else addG(b.x1 + off + sx / 2, y, z, sx, sy, sz);
      }
    }
    const gm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.hull, gList.length);
    gList.forEach((m, i) => gm.setMatrixAt(i, m));
    gm.computeBoundingSphere();
    shipRoot.add(gm);
  }

  // ------------------------------------------------------------ airlock sites
  const doorTypes = ['slideH', 'slideV', 'quad'];
  let dt = 0;
  for (const b of track.bounds) {
    if (b.to === 'bridge' || b.from === 'bridge') continue; // docking collars handled by the bridge
    const big = b.to === 'gallery' || b.from === 'gallery';
    const roomWall = ['hangar', 'hold', 'bow'].includes(b.to) || ['hangar', 'hold'].includes(b.from) || b.to === 'corkscrew' || b.from === 'corkscrew';
    sites.airlocks.push({ s: b.s + (roomWall ? (['hangar', 'hold', 'bow'].includes(b.to) ? -2.2 : 2.2) : 0), profile: big ? 'gallery' : 'tunnel', type: doorTypes[dt++ % 3], wall: roomWall, label: b.to.toUpperCase() });
  }
  // mid-tunnel pressure doors (some malfunctioning)
  const addMid = (kind, fracs, type, faulty = false) => {
    const g = segK(kind);
    for (const f of fracs) sites.airlocks.push({ s: g.s0 + (g.s1 - g.s0) * f, profile: kind === 'gallery' ? 'gallery' : 'tunnel', type, wall: false, faulty });
  };
  addMid('tunnel', [0.36], 'slideV');
  addMid('tunnel', [0.72], 'quad', true);
  addMid('corkscrew', [0.5], 'quad');
  addMid('gallery', [0.3], 'slideH', true);
  addMid('gallery', [0.68], 'slideV');

  // shutters (corridor sections closing from one side)
  const tseg = segK('tunnel');
  sites.shutters.push({ s: tseg.s0 + (tseg.s1 - tseg.s0) * 0.18, side: 1, period: 5.2, phase: 0 });
  sites.shutters.push({ s: tseg.s0 + (tseg.s1 - tseg.s0) * 0.55, side: -1, period: 4.6, phase: 1.7 });
  const gseg = segK('gallery');
  sites.shutters.push({ s: gseg.s0 + (gseg.s1 - gseg.s0) * 0.5, side: 1, period: 4.0, phase: 0.6 });
  // collapsing beams in the gallery
  for (const f of [0.14, 0.42, 0.58, 0.84]) sites.beams.push({ s: gseg.s0 + (gseg.s1 - gseg.s0) * f });
  for (let i = 0; i < 9; i++) sites.fires.push({ s: gseg.s0 + 20 + R() * (gseg.s1 - gseg.s0 - 40), d: (R() < 0.5 ? -1 : 1) * (11 + R() * 2), h: 0.5, scale: 3 });
  sites.crateZones.push({ s0: tseg.s0 + 15, s1: tseg.s1 - 15, count: 12, half: 7.2, top: 9, kind: 'tunnel' });
  sites.crateZones.push({ s0: gseg.s0 + 15, s1: gseg.s1 - 15, count: 12, half: 10, top: 14, kind: 'tunnel' });
  sites.explosionSpots.push({ s: (tseg.s0 + tseg.s1) / 2, spread: (tseg.s1 - tseg.s0) / 2 });
  sites.explosionSpots.push({ s: (gseg.s0 + gseg.s1) / 2, spread: (gseg.s1 - gseg.s0) / 2 });
  for (let s = tseg.s0 + 30; s < tseg.s1; s += 70) sites.sparks.push({ s, d: 9.6, h: 7.5 });
  for (let s = gseg.s0 + 20; s < gseg.s1; s += 45) sites.sparks.push({ s, d: -13, h: 11 });

  // ------------------------------------------------------------ build meshes
  const staticGroup = new THREE.Group();
  staticGroup.name = 'static';
  S.toGroup(M, staticGroup);
  shipRoot.add(staticGroup);

  // bridge: geometry re-centred on its pivot so it can swing free
  const bseg = segK('bridge');
  const pivot = new THREE.Vector3();
  track.frame((bseg.s0 + bseg.s1) / 2, _fr); pivot.copy(_fr.P);
  const bridgeGroup = new THREE.Group();
  BR.toGroup(M, bridgeGroup);
  // bridge ribs
  const tubeRing = ringGeometry(circlePoly(TUBE_R + 1.0, TUBE_C, 20), circlePoly(TUBE_R - 0.25, TUBE_C, 20), 0.8);
  const collar = ringGeometry(circlePoly(TUBE_R + 2.6, TUBE_C, 20), circlePoly(TUBE_R - 0.4, TUBE_C, 20), 3.0);
  for (const r of ribInst.tube) {
    const mesh = new THREE.Mesh(tubeRing, M.darkMetal);
    mesh.applyMatrix4(track.matrix(r.s, new THREE.Matrix4()));
    bridgeGroup.add(mesh);
  }
  for (const s of [bseg.s0 + 1.5, bseg.s1 - 1.5]) {
    const mesh = new THREE.Mesh(collar, M.rib);
    mesh.applyMatrix4(track.matrix(s, new THREE.Matrix4()));
    bridgeGroup.add(mesh);
  }
  for (const c of bridgeGroup.children) c.geometry = c.geometry.clone().translate(-pivot.x, -pivot.y, -pivot.z);
  // ribs were added as meshes with matrices; bake & translate
  for (const c of bridgeGroup.children) {
    c.updateMatrix();
    if (!c.matrix.equals(new THREE.Matrix4())) {
      c.geometry.translate(pivot.x, pivot.y, pivot.z); // undo
      c.geometry.applyMatrix4(c.matrix);
      c.geometry.translate(-pivot.x, -pivot.y, -pivot.z);
      c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.scale.set(1, 1, 1);
      c.updateMatrix();
    }
  }
  bridgeGroup.position.copy(pivot);
  shipRoot.add(bridgeGroup);
  // static docking collars on the stubs
  for (const s of [bseg.s0 - 1.6, bseg.s1 + 1.6]) {
    const mesh = new THREE.Mesh(ringGeometry(circlePoly(TUBE_R + 3.4, TUBE_C, 20), offsetPoly(TUNNEL, -0.2).map(([x, y]) => [x, y < 0.3 ? -0.05 : y]), 3.0), M.hazard);
    mesh.applyMatrix4(track.matrix(s, new THREE.Matrix4()));
    shipRoot.add(mesh);
  }
  sites.bridge = { group: bridgeGroup, pivot, s0: bseg.s0, s1: bseg.s1 };
  return sites;
}

function circlePoly(r, cy, n) {
  const out = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push([Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return out;
}
