// ============================================================================
// mathx.js — minimal math library for the Level 2 WebGPU demo.
// Conventions:
//   - vec3 = plain array [x,y,z]
//   - mat4 = Float32Array(16), COLUMN-MAJOR (m[0..3] = first column), matching
//     WebGPU/WGSL mat4x4f memory layout. m * vec4(v,1) transforms v.
//   - quat = [x,y,z,w]
// This module is pure (no DOM / no GPU) so it can be unit-tested in Node.
// ============================================================================

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
// exponential smoothing toward target (frame-rate independent)
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));

// ---------------------------------------------------------------- vec3 ----
export const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
export const v3add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const v3sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const v3scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const v3dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const v3cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const v3len = (a) => Math.hypot(a[0], a[1], a[2]);
export const v3dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export function v3norm(a) {
  const l = v3len(a);
  if (l < 1e-9) return [0, 0, 0];
  return [a[0] / l, a[1] / l, a[2] / l];
}
export const v3lerp = (a, b, t) => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
// rotate vector v around unit axis by angle (radians), Rodrigues
export function v3rotAxis(v, axis, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const k = v3cross(axis, v);
  const d = v3dot(axis, v) * (1 - c);
  return [
    v[0] * c + k[0] * s + axis[0] * d,
    v[1] * c + k[1] * s + axis[1] * d,
    v[2] * c + k[2] * s + axis[2] * d,
  ];
}

// ---------------------------------------------------------------- mat4 ----
export function m4ident() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

// out = a * b  (b is applied first). Column-major.
export function m4mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    o[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return o;
}

export function m4translation(x, y, z) {
  const m = m4ident();
  m[12] = x; m[13] = y; m[14] = z;
  return m;
}
export function m4scaling(x, y, z) {
  const m = m4ident();
  m[0] = x; m[5] = y; m[10] = z;
  return m;
}
export function m4rotX(r) {
  const m = m4ident(), c = Math.cos(r), s = Math.sin(r);
  m[5] = c; m[6] = s; m[9] = -s; m[10] = c;
  return m;
}
export function m4rotY(r) {
  const m = m4ident(), c = Math.cos(r), s = Math.sin(r);
  m[0] = c; m[2] = -s; m[8] = s; m[10] = c;
  return m;
}
export function m4rotZ(r) {
  const m = m4ident(), c = Math.cos(r), s = Math.sin(r);
  m[0] = c; m[1] = s; m[4] = -s; m[5] = c;
  return m;
}

// perspective (right-handed, depth [0,1] like WebGPU NDC)
export function m4perspective(fovyRad, aspect, near, far) {
  const f = 1 / Math.tan(fovyRad / 2);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) / (near - far);
  m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
  return m;
}

export function m4lookAt(eye, center, up) {
  const z = v3norm(v3sub(eye, center));       // camera looks down -z
  let x = v3cross(up, z);
  if (v3len(x) < 1e-6) x = v3cross([0, 0, 1], z);
  x = v3norm(x);
  const y = v3cross(z, x);
  const m = new Float32Array(16);
  m[0] = x[0]; m[1] = y[0]; m[2] = z[0]; m[3] = 0;
  m[4] = x[1]; m[5] = y[1]; m[6] = z[1]; m[7] = 0;
  m[8] = x[2]; m[9] = y[2]; m[10] = z[2]; m[11] = 0;
  m[12] = -v3dot(x, eye); m[13] = -v3dot(y, eye); m[14] = -v3dot(z, eye); m[15] = 1;
  return m;
}

// basis matrix: columns = right, up, -fwd? We build from an orthonormal frame:
// columns [xAxis, yAxis, zAxis] + translation.
export function m4fromFrame(xAxis, yAxis, zAxis, pos) {
  const m = new Float32Array(16);
  m[0] = xAxis[0]; m[1] = xAxis[1]; m[2] = xAxis[2]; m[3] = 0;
  m[4] = yAxis[0]; m[5] = yAxis[1]; m[6] = yAxis[2]; m[7] = 0;
  m[8] = zAxis[0]; m[9] = zAxis[1]; m[10] = zAxis[2]; m[11] = 0;
  m[12] = pos[0]; m[13] = pos[1]; m[14] = pos[2]; m[15] = 1;
  return m;
}

// general 4x4 inverse (gl-matrix style). Returns null if singular.
export function m4invert(m) {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;

  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return null;
  det = 1.0 / det;

  const o = new Float32Array(16);
  o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return o;
}

// transform a point (w=1) by mat4
export function m4xformPoint(m, p) {
  const x = p[0], y = p[1], z = p[2];
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}
// transform a direction (w=0) by mat4
export function m4xformDir(m, d) {
  const x = d[0], y = d[1], z = d[2];
  return [
    m[0] * x + m[4] * y + m[8] * z,
    m[1] * x + m[5] * y + m[9] * z,
    m[2] * x + m[6] * y + m[10] * z,
  ];
}

// ---------------------------------------------------------------- quat ----
export function quatIdent() { return [0, 0, 0, 1]; }
export function quatFromAxisAngle(axis, ang) {
  const a = v3norm(axis), h = ang / 2, s = Math.sin(h);
  return [a[0] * s, a[1] * s, a[2] * s, Math.cos(h)];
}
export function quatMul(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}
export function quatNormalize(q) {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}
// integrate orientation: q' = q + 0.5 * omegaQuat * q * dt
export function quatIntegrate(q, w, dt) {
  const dq = quatMul([w[0], w[1], w[2], 0], q);
  const h = 0.5 * dt;
  return quatNormalize([q[0] + dq[0] * h, q[1] + dq[1] * h, q[2] + dq[2] * h, q[3] + dq[3] * h]);
}
export function quatToMat4(q, outScale = [1, 1, 1], pos = [0, 0, 0]) {
  const [x, y, z, w] = q;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  const m = new Float32Array(16);
  m[0] = (1 - (yy + zz)) * outScale[0];
  m[1] = (xy + wz) * outScale[0];
  m[2] = (xz - wy) * outScale[0];
  m[3] = 0;
  m[4] = (xy - wz) * outScale[1];
  m[5] = (1 - (xx + zz)) * outScale[1];
  m[6] = (yz + wx) * outScale[1];
  m[7] = 0;
  m[8] = (xz + wy) * outScale[2];
  m[9] = (yz - wx) * outScale[2];
  m[10] = (1 - (xx + yy)) * outScale[2];
  m[11] = 0;
  m[12] = pos[0]; m[13] = pos[1]; m[14] = pos[2]; m[15] = 1;
  return m;
}
// yaw-pitch-roll euler (Z-up-ish) to quat: order Y*X*Z
export function quatFromEuler(yaw, pitch, roll) {
  const qy = quatFromAxisAngle([0, 1, 0], yaw);
  const qx = quatFromAxisAngle([1, 0, 0], pitch);
  const qz = quatFromAxisAngle([0, 0, 1], roll);
  return quatMul(quatMul(qy, qx), qz);
}

// ------------------------------------------------------------------ misc ----
// deterministic RNG (mulberry32)
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// random helper bound to an rng
export const rr = (R, a, b) => a + (b - a) * R();
export const ri = (R, a, b) => Math.floor(a + (b - a + 1) * R()) ; // inclusive-ish
export const pick = (R, arr) => arr[Math.floor(R() * arr.length) % arr.length];

export function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const out = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    out[i] =
      0.5 *
      (2 * p1[i] +
        (-p0[i] + p2[i]) * t +
        (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 +
        (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3);
  }
  return out;
}

export const DEG = Math.PI / 180;