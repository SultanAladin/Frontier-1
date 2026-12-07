// GL3D — a compact WebGL2 forward renderer for stylised 3D scenes (used by Glimmer Legends 3D).
//   • meshes: interleaved [pos3 nor3 col4] where col.a > 0 = wind-sway weight, col.a < 0 = emissive
//   • one directional sun with a PCF shadow map, hemisphere ambient, wrap diffuse, Blinn spec, rim light
//   • distance fog + soft highlight shoulder, a gradient sky with a sun disc
//   • inverted-hull ink outlines (cartoon look), fresnel "bubble" material, additive glow meshes
//   • instanced billboard particles (soft glows, dots, streaks)
// C++ port: one forward pass in Vulkan — the same uniforms map to a per-frame UBO + per-draw push
// constants; MeshBuilder geometry is API-agnostic (Float32 vertices + Uint32 indices).

/* --------------------------------- math ---------------------------------- */
export const M4 = {
  I() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  mul(a, b, o = new Float32Array(16)) {
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  persp(fovy, asp, n, f) { const t = 1 / Math.tan(fovy / 2), m = new Float32Array(16); m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = (2 * f * n) / (n - f); return m; },
  ortho(l, r, b, t, n, f) { const m = M4.I(); m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[10] = -2 / (f - n); m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[14] = -(f + n) / (f - n); return m; },
  lookAt(e, c, up = [0, 1, 0]) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx; l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    const m = new Float32Array(16);
    m[0] = xx; m[1] = yx; m[2] = zx; m[4] = xy; m[5] = yy; m[6] = zy; m[8] = xz; m[9] = yz; m[10] = zz;
    m[12] = -(xx * e[0] + xy * e[1] + xz * e[2]); m[13] = -(yx * e[0] + yy * e[1] + yz * e[2]); m[14] = -(zx * e[0] + zy * e[1] + zz * e[2]); m[15] = 1;
    return m;
  },
  // in-place post-multiplication (matrix-stack style: M = M · X)
  T(m, x, y, z) { m[12] += m[0] * x + m[4] * y + m[8] * z; m[13] += m[1] * x + m[5] * y + m[9] * z; m[14] += m[2] * x + m[6] * y + m[10] * z; m[15] += m[3] * x + m[7] * y + m[11] * z; return m; },
  S(m, x, y = x, z = x) { for (let i = 0; i < 4; i++) { m[i] *= x; m[4 + i] *= y; m[8 + i] *= z; } return m; },
  RX(m, a) { const c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < 4; i++) { const y = m[4 + i], z = m[8 + i]; m[4 + i] = y * c + z * s; m[8 + i] = -y * s + z * c; } return m; },
  RY(m, a) { const c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < 4; i++) { const x = m[i], z = m[8 + i]; m[i] = x * c - z * s; m[8 + i] = x * s + z * c; } return m; },
  RZ(m, a) { const c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < 4; i++) { const x = m[i], y = m[4 + i]; m[i] = x * c + y * s; m[4 + i] = -x * s + y * c; } return m; },
  at(x, y, z) { return M4.T(M4.I(), x, y, z); },
  clone(m) { return new Float32Array(m); },
  /** Inverse-transpose of the upper 3×3 (column-major) and its determinant sign. */
  normal(m, o = new Float32Array(9)) {
    const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10];
    const C00 = e * i - f * h, C01 = -(d * i - f * g), C02 = d * h - e * g;
    const C10 = -(b * i - c * h), C11 = a * i - c * g, C12 = -(a * h - b * g);
    const C20 = b * f - c * e, C21 = -(a * f - c * d), C22 = a * e - b * d;
    const det = a * C00 + b * C01 + c * C02 || 1e-9;
    o[0] = C00 / det; o[1] = C10 / det; o[2] = C20 / det; o[3] = C01 / det; o[4] = C11 / det; o[5] = C21 / det; o[6] = C02 / det; o[7] = C12 / det; o[8] = C22 / det;
    o.det = det; return o;
  },
};

/* ------------------------------- geometry -------------------------------- */
// A geometry is { p: number[], n: number[], i: number[] } in local space. Generators fix winding so
// every triangle is counter-clockwise seen from the side its normals point to (needed for outlines).
function fixWinding(g) {
  const { p, n, i } = g;
  for (let k = 0; k < i.length; k += 3) {
    const a = i[k] * 3, b = i[k + 1] * 3, c = i[k + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const nx = n[a] + n[b] + n[c], ny = n[a + 1] + n[b + 1] + n[c + 1], nz = n[a + 2] + n[b + 2] + n[c + 2];
    if (fx * nx + fy * ny + fz * nz < 0) { const t = i[k + 1]; i[k + 1] = i[k + 2]; i[k + 2] = t; }
  }
  return g;
}
const cache = new Map();
const memo = (key, f) => { if (!cache.has(key)) cache.set(key, f()); return cache.get(key); };

export const Geo = {
  sphere(seg = 16, rings = 12) {
    return memo(`s${seg},${rings}`, () => {
      const p = [], n = [], i = [];
      for (let r = 0; r <= rings; r++) {
        const ph = (r / rings) * Math.PI;
        for (let s = 0; s <= seg; s++) { const th = (s / seg) * Math.PI * 2; const x = Math.sin(ph) * Math.cos(th), y = Math.cos(ph), z = Math.sin(ph) * Math.sin(th); p.push(x, y, z); n.push(x, y, z); }
      }
      for (let r = 0; r < rings; r++) for (let s = 0; s < seg; s++) { const a = r * (seg + 1) + s, b = a + seg + 1; i.push(a, a + 1, b, b, a + 1, b + 1); }
      return fixWinding({ p, n, i });
    });
  },
  /** Cylinder / cone from y=0 to y=h. */
  cyl(rt = 1, rb = 1, h = 1, seg = 14, caps = true) {
    return memo(`c${rt},${rb},${h},${seg},${caps}`, () => {
      const p = [], n = [], i = [], sl = (rb - rt) / h;
      for (let s = 0; s <= seg; s++) {
        const th = (s / seg) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th), l = Math.hypot(1, sl);
        p.push(c * rb, 0, sn * rb, c * rt, h, sn * rt); n.push(c / l, sl / l, sn / l, c / l, sl / l, sn / l);
      }
      for (let s = 0; s < seg; s++) { const a = s * 2; i.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
      if (caps) for (const [y, r, ny] of [[0, rb, -1], [h, rt, 1]]) {
        if (r <= 0) continue; const c0 = p.length / 3; p.push(0, y, 0); n.push(0, ny, 0);
        for (let s = 0; s <= seg; s++) { const th = (s / seg) * Math.PI * 2; p.push(Math.cos(th) * r, y, Math.sin(th) * r); n.push(0, ny, 0); }
        for (let s = 0; s < seg; s++) i.push(c0, c0 + 1 + s, c0 + 2 + s);
      }
      return fixWinding({ p, n, i });
    });
  },
  /** Rounded box centred on the origin (edge radius r). */
  rbox(w, h, d, r = 4, step = 28, useMemo = true) {
    const make = () => {
      r = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01);
      const hw = w / 2, hh = h / 2, hd = d / 2, p = [], n = [], i = [];
      const axis = (half) => { const ed = [0, 0.332, 0.586, 0.801, 1].map((s) => -half + r * s); const inner = []; const L = 2 * (half - r), k = Math.max(1, Math.ceil(L / step)); for (let j = 1; j < k; j++) inner.push(-half + r + (L * j) / k); return [...ed, ...inner, ...ed.slice().reverse().map((v) => -v)]; };
      const AX = axis(hw), AY = axis(hh), AZ = axis(hd);
      const faces = [
        [[1, 0, 0], AZ, AY, (u, v) => [hw, v, u]], [[-1, 0, 0], AZ, AY, (u, v) => [-hw, v, u]],
        [[0, 1, 0], AX, AZ, (u, v) => [u, hh, v]], [[0, -1, 0], AX, AZ, (u, v) => [u, -hh, v]],
        [[0, 0, 1], AX, AY, (u, v) => [u, v, hd]], [[0, 0, -1], AX, AY, (u, v) => [u, v, -hd]],
      ];
      for (const [fn, U, V, pos] of faces) {
        const base = p.length / 3;
        for (const v of V) for (const u of U) {
          const q = pos(u, v), ix = Math.max(-(hw - r), Math.min(hw - r, q[0])), iy = Math.max(-(hh - r), Math.min(hh - r, q[1])), iz = Math.max(-(hd - r), Math.min(hd - r, q[2]));
          let dx = q[0] - ix, dy = q[1] - iy, dz = q[2] - iz; const l = Math.hypot(dx, dy, dz);
          if (l < 1e-6) { dx = fn[0]; dy = fn[1]; dz = fn[2]; } else { dx /= l; dy /= l; dz /= l; }
          p.push(ix + dx * r, iy + dy * r, iz + dz * r); n.push(dx, dy, dz);
        }
        const nu = U.length;
        for (let b = 0; b < V.length - 1; b++) for (let a = 0; a < nu - 1; a++) { const q = base + b * nu + a; i.push(q, q + 1, q + nu, q + nu, q + 1, q + nu + 1); }
      }
      return fixWinding({ p, n, i });
    };
    return useMemo ? memo(`r${w},${h},${d},${r},${step}`, make) : make();
  },
  torus(R = 1, r = 0.3, seg = 20, tseg = 8, arc = Math.PI * 2) {
    return memo(`t${R},${r},${seg},${tseg},${arc}`, () => {
      const p = [], n = [], i = [];
      for (let s = 0; s <= seg; s++) {
        const u = (s / seg) * arc, cu = Math.cos(u), su = Math.sin(u);
        for (let t = 0; t <= tseg; t++) { const v = (t / tseg) * Math.PI * 2, cv = Math.cos(v), sv = Math.sin(v); p.push((R + r * cv) * cu, r * sv, (R + r * cv) * su); n.push(cv * cu, sv, cv * su); }
      }
      for (let s = 0; s < seg; s++) for (let t = 0; t < tseg; t++) { const a = s * (tseg + 1) + t, b = a + tseg + 1; i.push(a, b, a + 1, a + 1, b, b + 1); }
      return fixWinding({ p, n, i });
    });
  },
  /** Surface of revolution around Y from a profile [[radius, y], …]. */
  lathe(profile, seg = 20, key = null) {
    const f = () => {
      const p = [], n = [], i = [], m = profile.length;
      for (let s = 0; s <= seg; s++) {
        const th = (s / seg) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
        for (let k = 0; k < m; k++) {
          const a = profile[Math.max(0, k - 1)], b = profile[Math.min(m - 1, k + 1)];
          let tr = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tr, ty) || 1; tr /= l; ty /= l;
          const nr = ty, ny = -tr;          // perpendicular to the profile tangent
          p.push(profile[k][0] * c, profile[k][1], profile[k][0] * sn); n.push(nr * c, ny, nr * sn);
        }
      }
      for (let s = 0; s < seg; s++) for (let k = 0; k < m - 1; k++) { const a = s * m + k, b = a + m; i.push(a, b, a + 1, a + 1, b, b + 1); }
      return fixWinding({ p, n, i });
    };
    return key ? memo('l' + key, f) : f();
  },
  /** Extrude a star-shaped 2D outline [[x,y],…] along Z (centred), flat sides. */
  extrude(shape, depth, key = null) {
    const f = () => {
      const p = [], n = [], i = [], hd = depth / 2, m = shape.length;
      const cx = shape.reduce((s, q) => s + q[0], 0) / m, cy = shape.reduce((s, q) => s + q[1], 0) / m;
      for (const [z, nz] of [[hd, 1], [-hd, -1]]) { const c0 = p.length / 3; p.push(cx, cy, z); n.push(0, 0, nz); for (const q of shape) { p.push(q[0], q[1], z); n.push(0, 0, nz); } for (let k = 0; k < m; k++) i.push(c0, c0 + 1 + k, c0 + 1 + ((k + 1) % m)); }
      for (let k = 0; k < m; k++) {
        const a = shape[k], b = shape[(k + 1) % m]; let nx = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
        // outward = away from the centroid
        if ((a[0] - cx) * nx + (a[1] - cy) * ny < 0) { nx = -nx; ny = -ny; }
        const q = p.length / 3; p.push(a[0], a[1], hd, b[0], b[1], hd, a[0], a[1], -hd, b[0], b[1], -hd); for (let j = 0; j < 4; j++) n.push(nx, ny, 0); i.push(q, q + 1, q + 2, q + 2, q + 1, q + 3);
      }
      return fixWinding({ p, n, i });
    };
    return key ? memo('e' + key, f) : f();
  },
  /** Tube along a 3D path with radius rad(t∈[0,1]). */
  tube(path, rad, seg = 8) {
    const p = [], n = [], i = [], m = path.length;
    let prevN = null;
    for (let k = 0; k < m; k++) {
      const a = path[Math.max(0, k - 1)], b = path[Math.min(m - 1, k + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      let ref = prevN || (Math.abs(ty) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
      // binormal = t × ref, normal = binormal × t (parallel transport-ish)
      let bx = ty * ref[2] - tz * ref[1], by = tz * ref[0] - tx * ref[2], bz = tx * ref[1] - ty * ref[0]; let bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
      const nx = by * tz - bz * ty, ny = bz * tx - bx * tz, nz = bx * ty - by * tx; prevN = [nx, ny, nz];
      const r = typeof rad === 'function' ? rad(k / (m - 1)) : rad;
      for (let s = 0; s <= seg; s++) { const th = (s / seg) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th); const ox = nx * c + bx * sn, oy = ny * c + by * sn, oz = nz * c + bz * sn; p.push(path[k][0] + ox * r, path[k][1] + oy * r, path[k][2] + oz * r); n.push(ox, oy, oz); }
    }
    for (let k = 0; k < m - 1; k++) for (let s = 0; s < seg; s++) { const a = k * (seg + 1) + s, b = a + seg + 1; i.push(a, b, a + 1, a + 1, b, b + 1); }
    return fixWinding({ p, n, i });
  },
  /** Icosphere, optionally noise-displaced and flat-shaded (rocks, foliage clumps). */
  ico(sub = 1, amp = 0, seed = 1, flat = false) {
    return memo(`i${sub},${amp},${seed},${flat}`, () => {
      const t = (1 + Math.sqrt(5)) / 2; let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((v) => { const l = Math.hypot(...v); return v.map((c) => c / l); });
      let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
      for (let s = 0; s < sub; s++) {
        const mid = new Map(), nf = [];
        const m = (a, b) => { const k = a < b ? a + ',' + b : b + ',' + a; if (mid.has(k)) return mid.get(k); const v = V[a].map((c, j) => (c + V[b][j]) / 2), l = Math.hypot(...v); V.push(v.map((c) => c / l)); mid.set(k, V.length - 1); return V.length - 1; };
        for (const [a, b, c] of F) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
        F = nf;
      }
      const hsh = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 4.1) * 43758.5453; return s - Math.floor(s); };
      if (amp) V = V.map((v) => { const k = 1 + (hsh(v[0], v[1], v[2]) - 0.5) * 2 * amp; return v.map((c) => c * k); });
      const p = [], n = [], i = [];
      if (flat) {
        for (const [a, b, c] of F) {
          const A = V[a], B = V[b], C = V[c]; const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
          let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
          if (nx * (A[0] + B[0] + C[0]) + ny * (A[1] + B[1] + C[1]) + nz * (A[2] + B[2] + C[2]) < 0) { nx = -nx; ny = -ny; nz = -nz; }
          const q = p.length / 3; p.push(...A, ...B, ...C); n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz); i.push(q, q + 1, q + 2);
        }
      } else {
        const acc = V.map(() => [0, 0, 0]);
        for (const [a, b, c] of F) { const A = V[a], B = V[b], C = V[c]; const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * A[0] + ny * A[1] + nz * A[2] < 0) { nx = -nx; ny = -ny; nz = -nz; } for (const q of [a, b, c]) { acc[q][0] += nx; acc[q][1] += ny; acc[q][2] += nz; } }
        V.forEach((v, k) => { const a = acc[k], l = Math.hypot(...a) || 1; p.push(...v); n.push(a[0] / l, a[1] / l, a[2] / l); });
        for (const f of F) i.push(...f);
      }
      return fixWinding({ p, n, i });
    });
  },
  /** Raw geometry from arrays (normals required). */
  raw(p, n, i) { return fixWinding({ p, n, i }); },
};

/* ----------------------------- mesh builder ------------------------------ */
export class MeshBuilder {
  constructor() { this.v = []; this.ix = []; }
  get empty() { return this.ix.length === 0; }
  /** Append geometry transformed by m. col: [r,g,b] or (x,y,z,nx,ny,nz,lx,ly,lz)=>[r,g,b]; a: sway (>0) / emissive (<0) number or (lx,ly,lz,x,y,z)=>a. */
  add(geo, m, col, a = 0) {
    const base = this.v.length / 10, N = m ? M4.normal(m) : null, P = geo.p, Nn = geo.n;
    for (let k = 0; k < P.length; k += 3) {
      const lx = P[k], ly = P[k + 1], lz = P[k + 2];
      let x = lx, y = ly, z = lz, nx = Nn[k], ny = Nn[k + 1], nz = Nn[k + 2];
      if (m) {
        x = m[0] * lx + m[4] * ly + m[8] * lz + m[12]; y = m[1] * lx + m[5] * ly + m[9] * lz + m[13]; z = m[2] * lx + m[6] * ly + m[10] * lz + m[14];
        const tx = N[0] * nx + N[3] * ny + N[6] * nz, ty = N[1] * nx + N[4] * ny + N[7] * nz, tz = N[2] * nx + N[5] * ny + N[8] * nz, l = Math.hypot(tx, ty, tz) || 1;
        nx = tx / l; ny = ty / l; nz = tz / l;
      }
      const c = typeof col === 'function' ? col(x, y, z, nx, ny, nz, lx, ly, lz) : col;
      const aa = typeof a === 'function' ? a(lx, ly, lz, x, y, z) : a;
      this.v.push(x, y, z, nx, ny, nz, c[0], c[1], c[2], aa);
    }
    const flip = m && N.det < 0, I = geo.i;
    for (let k = 0; k < I.length; k += 3) { if (flip) this.ix.push(base + I[k], base + I[k + 2], base + I[k + 1]); else this.ix.push(base + I[k], base + I[k + 1], base + I[k + 2]); }
    return this;
  }
  /** Append a single triangle / quad with explicit normal(s) and colours (blades, ribbons…). */
  tri(a, b, c, n, ca, cb = ca, cc = ca, sa = 0, sb = 0, sc = 0) {
    const q = this.v.length / 10;
    this.v.push(...a, ...n, ...ca, sa, ...b, ...n, ...cb, sb, ...c, ...n, ...cc, sc); this.ix.push(q, q + 1, q + 2);
  }
}

/* ------------------------------- shaders --------------------------------- */
const MAIN_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec4 aCol;
uniform mat4 uVP; uniform mat4 uM; uniform mat3 uN; uniform mat4 uLVP;
uniform float uTime; uniform float uOutline; uniform float uWind;
out vec3 vW; out vec3 vN; out vec4 vC; out vec4 vL;
void main() {
  vec4 w = uM * vec4(aPos, 1.0);
  float sw = max(aCol.a, 0.0);
  if (sw > 0.0) { float ph = uTime * 1.7 + w.x * 0.0045 + w.z * 0.003; w.x += (sin(ph) + 0.45 * sin(ph * 2.3 + 1.3)) * sw * uWind; w.z += cos(ph * 0.8) * sw * uWind * 0.35; }
  vec3 n = normalize(uN * aNor);
  if (uOutline > 0.0) w.xyz += n * uOutline;
  vW = w.xyz; vN = n; vC = aCol; vL = uLVP * w;
  gl_Position = uVP * w;
}`;
const MAIN_FS = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vW; in vec3 vN; in vec4 vC; in vec4 vL;
uniform vec3 uTint; uniform float uEmit; uniform float uSpec; uniform float uAlpha; uniform float uOutline; uniform float uFres; uniform float uTwo; uniform float uMirror;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSky; uniform vec3 uGround; uniform vec3 uFog; uniform vec3 uCam; uniform vec3 uInk;
uniform vec2 uFogR; uniform float uShadowOn; uniform float uTexel; uniform sampler2DShadow uShadow;
out vec4 o;
float shadowF() {
  if (uShadowOn < 0.5) return 1.0;
  vec3 p = vL.xyz / vL.w * 0.5 + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
  float s = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += texture(uShadow, vec3(p.xy + vec2(float(i), float(j)) * uTexel * 1.35, p.z - 0.0012));
  return s / 9.0;
}
vec3 shoulder(vec3 c) { vec3 x = max(c - 0.82, 0.0); return min(c, 0.82) + x / (1.0 + x * 5.5); }
void main() {
  float d = length(uCam - vW);
  float f = smoothstep(uFogR.x, uFogR.y, d);
  if (uOutline > 0.0) { o = vec4(mix(uInk, uFog, f * 0.92), 1.0); return; }
  vec3 base = vC.rgb * uTint;
  float emit = max(-vC.a, 0.0) + uEmit;
  vec3 N = normalize(vN);
  bool ff = gl_FrontFacing; if (uMirror > 0.5) ff = !ff;
  if (uTwo > 0.5 && !ff) N = -N;
  vec3 V = normalize(uCam - vW);
  float ndl = dot(N, uSunDir);
  float sh = shadowF();
  float diff = clamp((ndl + 0.3) / 1.3, 0.0, 1.0);
  vec3 hemi = mix(uGround, uSky, N.y * 0.5 + 0.5);
  float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  vec3 H = normalize(V + uSunDir);
  float spec = pow(max(dot(N, H), 0.0), 56.0) * uSpec;
  vec3 col = base * (hemi * 0.6 + uSunCol * diff * (0.3 + 0.7 * sh) * 0.82) + uSunCol * spec * sh + uSky * rim * 0.3 * (0.5 + 0.5 * sh);
  col = mix(col, base * (1.0 + emit * 0.55), clamp(emit, 0.0, 1.0));
  float alpha = uAlpha;
  if (uFres > 0.0) { alpha = mix(0.07, 0.7, rim) * uFres + spec * 0.6; col = mix(vec3(0.72, 0.9, 1.0), vec3(1.0), rim) + spec; }
  col = mix(col, uFog, f * 0.92);
  o = vec4(shoulder(col), alpha);
}`;
const DEPTH_FS = `#version 300 es
precision mediump float;
void main() {}`;
const SKY_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() { vec2 c = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vUv = c; gl_Position = vec4(c * 2.0 - 1.0, 0.9999, 1.0); }`;
const SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBot; uniform vec3 uSunC; uniform vec2 uSunP; uniform float uAsp; uniform float uHor;
out vec4 o;
void main() {
  float y = vUv.y;
  vec3 c = y > uHor ? mix(uMid, uTop, smoothstep(uHor, 1.05, y)) : mix(uBot, uMid, smoothstep(uHor - 0.55, uHor, y));
  float d = length((vUv - uSunP) * vec2(uAsp, 1.0));
  c += uSunC * (exp(-d * 15.0) * 0.9 + exp(-d * 3.6) * 0.32);
  c = mix(c, vec3(1.0), smoothstep(0.034, 0.028, d));
  o = vec4(c, 1.0);
}`;
const PART_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aPS;
layout(location=2) in vec4 aC;
layout(location=3) in float aK;
uniform mat4 uVP; uniform vec3 uR; uniform vec3 uU;
out vec2 vUv; out vec4 vC; out float vK;
void main() {
  float sy = aK > 1.5 ? 4.0 : 1.0;
  vec3 p = aPS.xyz + (uR * aCorner.x + uU * aCorner.y * sy) * aPS.w;
  vUv = aCorner; vC = aC; vK = aK; gl_Position = uVP * vec4(p, 1.0);
}`;
const PART_FS = `#version 300 es
precision highp float;
in vec2 vUv; in vec4 vC; in float vK;
out vec4 o;
void main() {
  float r = length(vUv), a;
  if (vK < 0.5) a = exp(-r * r * 4.2);
  else if (vK < 1.5) a = smoothstep(1.0, 0.72, r);
  else a = smoothstep(1.0, 0.0, abs(vUv.x)) * smoothstep(1.0, 0.2, abs(vUv.y));
  if (a < 0.004) discard;
  o = vec4(vC.rgb, vC.a * a);
}`;

/* ------------------------------- renderer -------------------------------- */
function compile(gl, vs, fs) {
  const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let k = 0; k < n; k++) { const info = gl.getActiveUniform(p, k); u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}

export class Mesh {
  constructor(gl, mb) {
    this.gl = gl; this.count = mb.ix.length;
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    this.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mb.v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 40, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 40, 24);
    this.ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mb.ix), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }
  dispose() { const gl = this.gl; gl.deleteVertexArray(this.vao); gl.deleteBuffer(this.vb); gl.deleteBuffer(this.ib); }
}

const ONE3 = [1, 1, 1];
export class GL3D {
  constructor(canvas) {
    this.canvas = canvas; this.ok = false; this.err = null;
    try {
      const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, premultipliedAlpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
      if (!gl) throw new Error('WebGL2 unavailable');
      this.gl = gl;
      this.main = compile(gl, MAIN_VS, MAIN_FS);
      this.depth = compile(gl, MAIN_VS, DEPTH_FS);
      this.sky = compile(gl, SKY_VS, SKY_FS);
      this.part = compile(gl, PART_VS, PART_FS);
      this.emptyVao = gl.createVertexArray();
      // particles
      this.pMax = 2048; this.pData = new Float32Array(this.pMax * 9);
      this.pVao = gl.createVertexArray(); gl.bindVertexArray(this.pVao);
      const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.pBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.pBuf); gl.bufferData(gl.ARRAY_BUFFER, this.pData.byteLength, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 36, 0); gl.vertexAttribDivisor(1, 1);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 36, 16); gl.vertexAttribDivisor(2, 1);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 36, 32); gl.vertexAttribDivisor(3, 1);
      gl.bindVertexArray(null);
      this.shadowRes = 0; this.N = new Float32Array(9);
      this.ok = true;
    } catch (e) { this.err = e; console.warn('[GL3D]', e); }
  }
  mesh(mb) { return new Mesh(this.gl, mb); }
  ensureShadow(res) {
    const gl = this.gl; if (this.shadowRes === res) return;
    if (this.sTex) { gl.deleteTexture(this.sTex); gl.deleteFramebuffer(this.sFbo); }
    this.shadowRes = res; if (!res) return;
    this.sTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.sTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, res, res);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.sFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.sFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.sTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** World → CSS pixel coordinates using the last rendered camera. */
  project(x, y, z) {
    const m = this.VP; if (!m) return [0, 0];
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [((cx / cw) * 0.5 + 0.5) * this.cssW, (0.5 - (cy / cw) * 0.5) * this.cssH];
  }
  _item(prog, it, depthOnly) {
    const gl = this.gl, u = prog.u, N = M4.normal(it.m, this.N);
    gl.uniformMatrix4fv(u.uM, false, it.m); gl.uniformMatrix3fv(u.uN, false, N);
    gl.uniform1f(u.uOutline, it.ol || 0);
    if (!depthOnly) {
      gl.uniform3fv(u.uTint, it.tint || ONE3); gl.uniform1f(u.uEmit, it.emit || 0); gl.uniform1f(u.uSpec, it.spec || 0);
      gl.uniform1f(u.uAlpha, it.alpha ?? 1); gl.uniform1f(u.uFres, it.fres || 0); gl.uniform1f(u.uTwo, it.two ? 1 : 0); gl.uniform1f(u.uMirror, N.det < 0 ? 1 : 0);
      if (this._shOn) gl.uniform1f(u.uShadowOn, it.recv === false ? 0 : 1);
    }
    gl.bindVertexArray(it.mesh.vao); gl.drawElements(gl.TRIANGLES, it.mesh.count, gl.UNSIGNED_INT, 0);
    return N.det < 0;
  }
  /**
   * Render one frame. f = { w, h, ratio, eye, target, fov, near, far, time, wind, sunDir, sunCol, sky:[top,mid,bot],
   *   sunScreen:[u,v], horizon, hemiSky, hemiGround, fog, fogRange:[n,f], ink, shadow:{ res, center, half:[x,y], depth },
   *   items:[{ mesh, m, tint, emit, spec, alpha, ol, fres, two, add, trans, cast }], particles:[x,y,z,size,r,g,b,a,kind,…], pCount }
   */
  render(f) {
    const gl = this.gl; if (!gl) return;
    const W = Math.max(1, Math.round(f.w * f.ratio)), H = Math.max(1, Math.round(f.h * f.ratio));
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    this.cssW = f.w; this.cssH = f.h;
    const P = M4.persp(f.fov, f.w / f.h, f.near, f.far), V = M4.lookAt(f.eye, f.target);
    if (f.shiftX) P[8] = -f.shiftX; if (f.shiftY) P[9] = -f.shiftY;   // off-centre lens (frame the subject away from the middle)
    const VP = M4.mul(P, V); this.VP = VP; this.V = V;
    // ---- shadow pass
    const res = f.shadow?.res || 0; this.ensureShadow(res);
    let LVP = M4.I();
    if (res) {
      const s = f.shadow, sd = f.sunDir, texW = (s.half[0] * 2) / res;
      const cx = Math.round(s.center[0] / texW) * texW, cy = Math.round(s.center[1] / texW) * texW, cz = s.center[2];
      const LV = M4.lookAt([cx + sd[0] * s.depth * 0.5, cy + sd[1] * s.depth * 0.5, cz + sd[2] * s.depth * 0.5], [cx, cy, cz], Math.abs(sd[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]);
      LVP = M4.mul(M4.ortho(-s.half[0], s.half[0], -s.half[1], s.half[1], 1, s.depth), LV);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sFbo); gl.viewport(0, 0, res, res);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 2.5); gl.disable(gl.CULL_FACE);
      gl.useProgram(this.depth.p); const u = this.depth.u;
      gl.uniformMatrix4fv(u.uVP, false, LVP); gl.uniformMatrix4fv(u.uLVP, false, LVP); gl.uniform1f(u.uTime, f.time); gl.uniform1f(u.uWind, f.wind);
      for (const it of f.items) if (it.cast && !it.trans && !it.add) this._item(this.depth, it, true);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    // ---- main pass
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // sky
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.useProgram(this.sky.p); const su = this.sky.u;
    gl.uniform3fv(su.uTop, f.sky[0]); gl.uniform3fv(su.uMid, f.sky[1]); gl.uniform3fv(su.uBot, f.sky[2]); gl.uniform3fv(su.uSunC, f.sunGlow || f.sunCol);
    gl.uniform2fv(su.uSunP, f.sunScreen); gl.uniform1f(su.uAsp, f.w / f.h); gl.uniform1f(su.uHor, f.horizon ?? 0.45);
    gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    // geometry
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const m = this.main, u = m.u; gl.useProgram(m.p);
    gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uLVP, false, LVP);
    gl.uniform1f(u.uTime, f.time); gl.uniform1f(u.uWind, f.wind);
    gl.uniform3fv(u.uSunDir, f.sunDir); gl.uniform3fv(u.uSunCol, f.sunCol); gl.uniform3fv(u.uSky, f.hemiSky); gl.uniform3fv(u.uGround, f.hemiGround);
    gl.uniform3fv(u.uFog, f.fog); gl.uniform2fv(u.uFogR, f.fogRange); gl.uniform3fv(u.uCam, f.eye); gl.uniform3fv(u.uInk, f.ink || [0.11, 0.07, 0.2]);
    gl.uniform1f(u.uShadowOn, res ? 1 : 0); this._shOn = !!res; gl.uniform1f(u.uTexel, res ? 1 / res : 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, res ? this.sTex : null); gl.uniform1i(u.uShadow, 0);
    const opaque = [], outl = [], trans = [];
    for (const it of f.items) { if (it.trans || it.add) trans.push(it); else { opaque.push(it); if (it.ol) outl.push(it); } }
    for (const it of opaque) { const ol = it.ol; it.ol = 0; this._item(m, it, false); it.ol = ol; }
    // ink outlines: back faces of the normal-inflated hull
    if (outl.length) {
      gl.enable(gl.CULL_FACE);
      for (const it of outl) { const N = M4.normal(it.m, this.N); gl.cullFace(N.det < 0 ? gl.BACK : gl.FRONT); this._item(m, it, false); }
      gl.disable(gl.CULL_FACE);
    }
    // transparent (sorted far → near), no depth writes
    if (trans.length) {
      const e = f.eye; for (const it of trans) { const mm = it.m; it._d = (mm[12] - e[0]) ** 2 + (mm[13] - e[1]) ** 2 + (mm[14] - e[2]) ** 2; }
      trans.sort((a, b) => b._d - a._d);
      gl.enable(gl.BLEND); gl.depthMask(false);
      for (const it of trans) { if (it.add) gl.blendFunc(gl.SRC_ALPHA, gl.ONE); else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); this._item(m, it, false); }
    }
    // particles
    const n = Math.min(this.pMax, f.pCount || 0);
    if (n) {
      gl.enable(gl.BLEND); gl.depthMask(false);
      gl.useProgram(this.part.p); const pu = this.part.u;
      gl.uniformMatrix4fv(pu.uVP, false, VP); gl.uniform3f(pu.uR, V[0], V[4], V[8]); gl.uniform3f(pu.uU, V[1], V[5], V[9]);
      gl.bindVertexArray(this.pVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.pBuf);
      // dots (alpha) first, then glows/streaks (additive): caller passes them pre-sorted by kind via two ranges
      const split = f.pSplit ?? 0;
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, f.particles, 0, n * 9);
      if (split > 0) { gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, split); }
      if (n > split) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 36, split * 36); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 36, split * 36 + 16); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 36, split * 36 + 32);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n - split);
        gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 36, 16); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 36, 32);
      }
    }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
  destroy() { try { this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* ignore */ } }
}

/* ------------------------------- colours --------------------------------- */
export const rgb = (hex) => { const h = hex.replace('#', ''); return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]; };
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mulc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cssCache = new Map();
/** Parse '#rrggbb' / 'rgba(r,g,b,a)' / 'rgb(…)' into [r,g,b,a] floats. */
export function css(c) {
  let v = cssCache.get(c); if (v) return v;
  if (c[0] === '#') v = [...rgb(c.length === 4 ? '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c.slice(0, 7)), 1];
  else { const m = c.match(/[\d.]+/g) || [255, 255, 255]; v = [m[0] / 255, m[1] / 255, m[2] / 255, m[3] !== undefined ? +m[3] : 1]; }
  cssCache.set(c, v); return v;
}
