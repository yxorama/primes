import { cellsOf } from './lattice';
import type { Layout } from './types';

/** Rows sit this far apart, which makes the whole figure an equilateral triangle. */
const ROW = Math.sqrt(3);

/** Klauber's triangle: row r ends on the square r². 0 shares the tip with 1. */
export const triangle: Layout = {
  id: 'triangle',
  name: 'Triangle',
  dim: 2,
  family: 'angular',
  frame: false,
  reach: 1.8,
  lattice: (count, p) => cellsOf(triangle, count, p, 2, [1, ROW]),
  dot: () => 0.9,
  caption: () =>
    'A triangle where every row ends on a square number, after Laurence Klauber. Primes line up in vertical streaks.',
  params: () => [],
  fill(out, count) {
    for (let n = 1, o = 5; n < count; n++, o += 5) {
      const row = Math.ceil(Math.sqrt(n));
      const first = (row - 1) * (row - 1) + 1;
      out[o] = n - first - (row - 1);
      out[o + 1] = -(row - 1) * ROW;
    }
  },
};
