// Shared geometry helpers for building generators.

/** Outward-facing side descriptors for a rectangle w×d. */
export function sidesOf(w, d) {
  return [
    { axis: 'x', len: w, px: 0, pz: d / 2, ry: 0, nx: 0, nz: 1 },           // +Z
    { axis: 'x', len: w, px: 0, pz: -d / 2, ry: Math.PI, nx: 0, nz: -1 },   // −Z
    { axis: 'z', len: d, px: w / 2, pz: 0, ry: Math.PI / 2, nx: 1, nz: 0 }, // +X
    { axis: 'z', len: d, px: -w / 2, pz: 0, ry: -Math.PI / 2, nx: -1, nz: 0 }, // −X
  ];
}
