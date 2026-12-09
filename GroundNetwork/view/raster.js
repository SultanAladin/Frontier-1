/* ============================================================================
   GroundNetwork/view/raster.js
   Tiny dependency-free software rasterizer: SVG -> PNG.

   The sandbox has no rsvg/cairo/chromium, and I refuse to ship proofs I have
   not looked at. So the proof writer emits a display list (filled polygons,
   polylines, circles, text-as-nothing) and this rasterizer turns it into a PNG
   using zlib from node. Anti-aliased by 2x2 supersampling.
   ==========================================================================*/

import { deflateSync } from 'node:zlib';

class Canvas {
  constructor(w, h, bg = [255, 255, 255, 255]) {
    this.w = w;
    this.h = h;
    this.px = new Float32Array(w * h * 3);
    for (let i = 0; i < w * h; i++) {
      this.px[i * 3] = bg[0];
      this.px[i * 3 + 1] = bg[1];
      this.px[i * 3 + 2] = bg[2];
    }
  }

  blend(x, y, r, g, b, a) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const i = (y * this.w + x) * 3;
    const ia = 1 - a;
    this.px[i] = this.px[i] * ia + r * a;
    this.px[i + 1] = this.px[i + 1] * ia + g * a;
    this.px[i + 2] = this.px[i + 2] * ia + b * a;
  }

  /** Fill a polygon (array of [x,y]) with even-odd or nonzero winding. */
  fillPolygon(pts, colour, alpha = 1) {
    if (!pts || pts.length < 3) return;
    let minY = Infinity, maxY = -Infinity;
    for (const p of pts) { if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; }
    const y0 = Math.max(0, Math.floor(minY));
    const y1 = Math.min(this.h - 1, Math.ceil(maxY));
    const n = pts.length;
    for (let y = y0; y <= y1; y++) {
      const sy = y + 0.5;
      const xs = [];
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        if ((a[1] > sy) === (b[1] > sy)) continue;
        xs.push(a[0] + ((sy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      if (xs.length < 2) continue;
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.max(0, xs[k]);
        const xb = Math.min(this.w - 1, xs[k + 1]);
        for (let x = Math.ceil(xa - 0.5); x <= Math.floor(xb - 0.5); x++) {
          this.blend(x, y, colour[0], colour[1], colour[2], alpha);
        }
      }
    }
  }

  strokePolyline(pts, colour, width = 1, alpha = 1) {
    if (!pts || pts.length < 2) return;
    const hw = Math.max(width, 0.6) / 2;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * hw;
      const ny = (dx / len) * hw;
      this.fillPolygon([
        [a[0] + nx, a[1] + ny],
        [b[0] + nx, b[1] + ny],
        [b[0] - nx, b[1] - ny],
        [a[0] - nx, a[1] - ny],
      ], colour, alpha);
      // round the joint so polylines do not show notches
      this.fillCircle(a[0], a[1], hw, colour, alpha);
    }
    this.fillCircle(pts[pts.length - 1][0], pts[pts.length - 1][1], hw, colour, alpha);
  }

  strokeCircle(cx, cy, r, colour, width = 1, alpha = 1) {
    const segs = Math.max(24, Math.ceil(r * 2));
    const inPts = [], outPts = [];
    for (let i = 0; i < segs; i++) {
      const t = (i / segs) * Math.PI * 2;
      inPts.push([cx + Math.cos(t) * (r - width / 2), cy + Math.sin(t) * (r - width / 2)]);
      outPts.push([cx + Math.cos(t) * (r + width / 2), cy + Math.sin(t) * (r + width / 2)]);
    }
    // ring by even-odd: draw outer then punch inner with paper? simpler: draw
    // as a quad strip
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      this.fillPolygon([inPts[i], outPts[i], outPts[j], inPts[j]], colour, alpha);
    }
  }

  fillCircle(cx, cy, r, colour, alpha = 1) {
    const r2 = r * r;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(this.h - 1, Math.ceil(cy + r)); y++) {
      const dy = y + 0.5 - cy;
      const dx = Math.sqrt(Math.max(0, r2 - dy * dy));
      const xa = Math.max(0, Math.ceil(cx - dx - 0.5));
      const xb = Math.min(this.w - 1, Math.floor(cx + dx - 0.5));
      for (let x = xa; x <= xb; x++) this.blend(x, y, colour[0], colour[1], colour[2], alpha);
    }
  }

  toPng() {
    const w = this.w, h = this.h;
    const raw = Buffer.alloc((w * 3 + 1) * h);
    for (let y = 0; y < h; y++) {
      raw[y * (w * 3 + 1)] = 0; // filter: none
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 3;
        const o = y * (w * 3 + 1) + 1 + x * 3;
        raw[o] = Math.max(0, Math.min(255, Math.round(this.px[i])));
        raw[o + 1] = Math.max(0, Math.min(255, Math.round(this.px[i + 1])));
        raw[o + 2] = Math.max(0, Math.min(255, Math.round(this.px[i + 2])));
      }
    }
    const idat = deflateSync(raw, { level: 9 });
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0);
    ihdr.writeUInt32BE(h, 4);
    ihdr[8] = 8;   // bit depth
    ihdr[9] = 2;   // colour type: truecolour
    ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
    return Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', ihdr),
      chunk('IDAT', idat),
      chunk('IEND', Buffer.alloc(0)),
    ]);
  }
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.concat([t, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcBuf) >>> 0, 0);
  return Buffer.concat([len, t, data, crc]);
}

let crcTable = null;
function crc32(buf) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function hexColour(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export { Canvas };
