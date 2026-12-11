import type { Layout } from './types';

const STEPS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];
const ROW = Math.sqrt(3) / 2;

/** Rings of a honeycomb: 1 in the middle, ring k holds 6k numbers. 0 shares the middle with 1. */
export const hexSpiral: Layout = {
  id: 'hex-spiral',
  name: 'Hexagon spiral',
  dim: 2,
  family: 'hexagonal',
  frame: false,
  reach: 1.1,
  // The honeycomb's own two coordinates, so its three directions of rows are all straight steps.
  lattice(count, p) {
    const at = new Float32Array(count * 5);
    hexSpiral.fill(at, count, p);
    const cells = new Int32Array(count * 2);
    for (let n = 0; n < count; n++) {
      const r = Math.round(at[n * 5 + 1] / ROW);
      cells[n * 2] = Math.round(at[n * 5] - r / 2);
      cells[n * 2 + 1] = r;
    }
    return { kind: 'cells', axes: 2, degree: 2, cells };
  },
  dot: () => 0.9,
  caption: () =>
    'The numbers wound outward in hexagonal rings, like cells of a honeycomb. Primes line up in short rows that point a different way in each of the six wedges.',
  params: () => [],
  fill(out, count) {
    let n = 2;
    for (let ring = 1; n < count; ring++) {
      let q = -ring;
      let r = ring;
      for (let side = 0; side < 6 && n < count; side++) {
        for (let step = 0; step < ring && n < count; step++, n++) {
          out[n * 5] = q + r / 2;
          out[n * 5 + 1] = r * ROW;
          q += STEPS[side][0];
          r += STEPS[side][1];
        }
      }
    }
  },
};
