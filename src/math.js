// 3D Vector, Matrix4, Quaternion, and Spline Math Utilities for WebGPU / WebGL2

export function vec3(x = 0, y = 0, z = 0) {
  return new Float32Array([x, y, z]);
}

export function v3Add(a, b, out = new Float32Array(3)) {
  out[0] = a[0] + b[0];
  out[1] = a[1] + b[1];
  out[2] = a[2] + b[2];
  return out;
}

export function v3Sub(a, b, out = new Float32Array(3)) {
  out[0] = a[0] - b[0];
  out[1] = a[1] - b[1];
  out[2] = a[2] - b[2];
  return out;
}

export function v3Scale(a, s, out = new Float32Array(3)) {
  out[0] = a[0] * s;
  out[1] = a[1] * s;
  out[2] = a[2] * s;
  return out;
}

export function v3Lerp(a, b, t, out = new Float32Array(3)) {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
  return out;
}

export function v3Dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function v3Cross(a, b, out = new Float32Array(3)) {
  const ax = a[0], ay = a[1], az = a[2];
  const bx = b[0], by = b[1], bz = b[2];
  out[0] = ay * bz - az * by;
  out[1] = az * bx - ax * bz;
  out[2] = ax * by - ay * bx;
  return out;
}

export function v3Len(a) {
  return Math.hypot(a[0], a[1], a[2]);
}

export function v3Dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function v3DistSq(a, b) {
  const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2];
  return dx * dx + dy * dy + dz * dz;
}

export function v3Norm(a, out = new Float32Array(3)) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  out[0] = a[0] / l;
  out[1] = a[1] / l;
  out[2] = a[2] / l;
  return out;
}

export function mat4Identity(out = new Float32Array(16)) {
  out.fill(0);
  out[0] = 1; out[5] = 1; out[10] = 1; out[15] = 1;
  return out;
}

export function mat4Mul(a, b, out = new Float32Array(16)) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

  for (let i = 0; i < 4; i++) {
    const b0 = b[i * 4 + 0];
    const b1 = b[i * 4 + 1];
    const b2 = b[i * 4 + 2];
    const b3 = b[i * 4 + 3];
    out[i * 4 + 0] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[i * 4 + 1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[i * 4 + 2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[i * 4 + 3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
  }
  return out;
}

// WebGPU [0, 1] depth range perspective matrix
export function mat4PerspectiveZO(fovRad, aspect, near, far, out = new Float32Array(16)) {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = far / (near - far);
  out[11] = -1;
  out[14] = (far * near) / (near - far);
  return out;
}

// WebGL [-1, 1] depth range perspective matrix
export function mat4PerspectiveNO(fovRad, aspect, near, far, out = new Float32Array(16)) {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4LookAt(eye, center, up, out = new Float32Array(16)) {
  let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz);
  if (len < 1e-5) {
    xx = 1; xy = 0; xz = 0;
  } else {
    xx /= len; xy /= len; xz /= len;
  }

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

export function mat4Invert(a, out = new Float32Array(16)) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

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
  if (!det) return mat4Identity(out);
  det = 1.0 / det;

  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return out;
}

export function mat4FromBasis(right, up, forward, pos, scale = [1, 1, 1], out = new Float32Array(16)) {
  const sx = scale[0], sy = scale[1], sz = scale[2];
  out[0] = right[0] * sx;   out[1] = right[1] * sx;   out[2] = right[2] * sx;   out[3] = 0;
  out[4] = up[0] * sy;      out[5] = up[1] * sy;      out[6] = up[2] * sy;      out[7] = 0;
  out[8] = forward[0] * sz; out[9] = forward[1] * sz; out[10] = forward[2] * sz; out[11] = 0;
  out[12] = pos[0];         out[13] = pos[1];         out[14] = pos[2];         out[15] = 1;
  return out;
}

export function mat4FromTRS(pos, eulerXYZ, scale = [1, 1, 1], out = new Float32Array(16)) {
  const cx = Math.cos(eulerXYZ[0]), sx = Math.sin(eulerXYZ[0]);
  const cy = Math.cos(eulerXYZ[1]), sy = Math.sin(eulerXYZ[1]);
  const cz = Math.cos(eulerXYZ[2]), sz = Math.sin(eulerXYZ[2]);

  const scx = scale[0], scy = scale[1], scz = scale[2];

  out[0] = (cy * cz) * scx;
  out[1] = (cy * sz) * scx;
  out[2] = (-sy) * scx;
  out[3] = 0;

  out[4] = (sx * sy * cz - cx * sz) * scy;
  out[5] = (sx * sy * sz + cx * cz) * scy;
  out[6] = (sx * cy) * scy;
  out[7] = 0;

  out[8] = (cx * sy * cz + sx * sz) * scz;
  out[9] = (cx * sy * sz - sx * cz) * scz;
  out[10] = (cx * cy) * scz;
  out[11] = 0;

  out[12] = pos[0];
  out[13] = pos[1];
  out[14] = pos[2];
  out[15] = 1;
  return out;
}

export function mat4TransformPoint(m, p, out = new Float32Array(3)) {
  const x = p[0], y = p[1], z = p[2];
  out[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
  out[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
  out[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  return out;
}

export function mat4TransformDir(m, d, out = new Float32Array(3)) {
  const x = d[0], y = d[1], z = d[2];
  out[0] = m[0] * x + m[4] * y + m[8] * z;
  out[1] = m[1] * x + m[5] * y + m[9] * z;
  out[2] = m[2] * x + m[6] * y + m[10] * z;
  return out;
}

// Rotate vector around arbitrary axis (Rodrigues formula)
export function rotateAroundAxis(v, axis, angle, out = new Float32Array(3)) {
  const c = Math.cos(angle), s = Math.sin(angle), omc = 1 - c;
  const x = v[0], y = v[1], z = v[2];
  const kx = axis[0], ky = axis[1], kz = axis[2];
  const dot = kx * x + ky * y + kz * z;
  const cx = ky * z - kz * y;
  const cy = kz * x - kx * z;
  const cz = kx * y - ky * x;
  out[0] = x * c + cx * s + kx * dot * omc;
  out[1] = y * c + cy * s + ky * dot * omc;
  out[2] = z * c + cz * s + kz * dot * omc;
  return out;
}

// Smooth Catmull-Rom Spline with Bishop/Parallel-Transport Frame + Twist/Bank
export class TrackSpline {
  constructor(controlPoints, samplesPerSeg = 28) {
    // controlPoints: array of { pos: [x,y,z], roll: rad, zone: string, width: number, height: number }
    this.controlPoints = controlPoints;
    this.samples = [];
    this.totalLength = 0;
    this._build(samplesPerSeg);
  }

  _catmull(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    const out = new Float32Array(3);
    for (let i = 0; i < 3; i++) {
      out[i] = 0.5 * (
        (2 * p1[i]) +
        (-p0[i] + p2[i]) * t +
        (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 +
        (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3
      );
    }
    return out;
  }

  _build(samplesPerSeg) {
    const pts = this.controlPoints;
    const n = pts.length;
    const raw = [];
    for (let i = 0; i < n - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(n - 1, i + 2)];
      const count = (i === n - 2) ? samplesPerSeg + 1 : samplesPerSeg;
      for (let s = 0; s < count; s++) {
        const t = s / samplesPerSeg;
        const pos = this._catmull(p0.pos, p1.pos, p2.pos, p3.pos, t);
        // Smoothstep roll interpolation
        const st = t * t * (3 - 2 * t);
        const roll = p1.roll + (p2.roll - p1.roll) * st;
        const width = (p1.width || 18) + ((p2.width || 18) - (p1.width || 18)) * st;
        const height = (p1.height || 11) + ((p2.height || 11) - (p1.height || 11)) * st;
        raw.push({
          pos,
          roll,
          width,
          height,
          segIndex: i,
          segT: t,
          zone: t < 0.5 ? p1.zone : p2.zone
        });
      }
    }

    // Tangents and arc length
    let dist = 0;
    let prevUp = vec3(0, 1, 0);

    for (let i = 0; i < raw.length; i++) {
      const prev = raw[Math.max(0, i - 1)].pos;
      const next = raw[Math.min(raw.length - 1, i + 1)].pos;
      const tan = v3Norm(v3Sub(next, prev));

      if (i > 0) {
        dist += v3Dist(raw[i].pos, raw[i - 1].pos);
      }

      // Parallel transport up vector so 90-degree vertical drops & climbs don't gimbal-flip!
      if (i === 0) {
        let refUp = Math.abs(tan[1]) > 0.92 ? vec3(0, 0, -1) : vec3(0, 1, 0);
        const r = v3Norm(v3Cross(tan, refUp));
        prevUp = v3Norm(v3Cross(r, tan));
      } else {
        const prevTan = this.samples[i - 1].baseForward;
        const axis = v3Cross(prevTan, tan);
        const axisLen = v3Len(axis);
        if (axisLen > 1e-5) {
          const normAxis = v3Scale(axis, 1 / axisLen);
          const dot = Math.max(-1, Math.min(1, v3Dot(prevTan, tan)));
          const angle = Math.acos(dot);
          prevUp = v3Norm(rotateAroundAxis(prevUp, normAxis, angle));
        }
        // Re-orthogonalize
        const r = v3Norm(v3Cross(tan, prevUp));
        prevUp = v3Norm(v3Cross(r, tan));
      }

      const baseRight = v3Norm(v3Cross(tan, prevUp));
      // Apply bank / twist roll around tangent
      const up = v3Norm(rotateAroundAxis(prevUp, tan, raw[i].roll));
      const right = v3Norm(v3Cross(tan, up));

      this.samples.push({
        pos: raw[i].pos,
        forward: tan,
        baseForward: tan,
        baseUp: new Float32Array(prevUp),
        baseRight,
        up,
        right,
        roll: raw[i].roll,
        width: raw[i].width,
        height: raw[i].height,
        dist,
        segIndex: raw[i].segIndex,
        segT: raw[i].segT,
        zone: raw[i].zone
      });
    }
    this.totalLength = dist;
  }

  sampleAtDistance(d) {
    const clamped = Math.max(0, Math.min(this.totalLength, d));
    let lo = 0, hi = this.samples.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.samples[mid].dist <= clamped) lo = mid;
      else hi = mid;
    }
    const a = this.samples[lo];
    const b = this.samples[hi];
    const span = (b.dist - a.dist) || 1;
    const t = Math.max(0, Math.min(1, (clamped - a.dist) / span));

    const pos = v3Lerp(a.pos, b.pos, t);
    const forward = v3Norm(v3Lerp(a.forward, b.forward, t));
    const up = v3Norm(v3Lerp(a.up, b.up, t));
    const right = v3Norm(v3Cross(forward, up));
    const orthoUp = v3Norm(v3Cross(right, forward));

    return {
      pos,
      forward,
      up: orthoUp,
      right,
      roll: a.roll + (b.roll - a.roll) * t,
      width: a.width + (b.width - a.width) * t,
      height: a.height + (b.height - a.height) * t,
      dist: clamped,
      u: clamped / (this.totalLength || 1),
      segIndex: a.segIndex,
      zone: t < 0.5 ? a.zone : b.zone
    };
  }

  sampleAtU(u) {
    return this.sampleAtDistance(Math.max(0, Math.min(1, u)) * this.totalLength);
  }
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
