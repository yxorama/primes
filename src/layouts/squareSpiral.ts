import { cellsOf } from './lattice';
import type { Layout } from './types';

/** Ulam's spiral: 1 in the middle, then outward anticlockwise. 0 shares the middle with 1. */
export const squareSpiral: Layout = {
  id: 'square-spiral',
  name: 'Square spiral',
  dim: 2,
  family: 'rectangular',
  frame: false,
  reach: 1.5,
  // Within one quarter of the spiral every straight row is a formula with n² in it.
  lattice: (count, p) => cellsOf(squareSpiral, count, p, 2),
  dot: () => 0.9,
  caption: () =>
    'The numbers wound outward from the middle in a square spiral, as Stanisław Ulam first drew them. Primes gather along diagonals.',
  params: () => [],
  fill(out, count) {
    let x = 0;
    let y = 0;
    let dx = 1;
    let dy = 0;
    let side = 1;
    let walked = 0;
    let turns = 0;
    for (let n = 2, o = 10; n < count; n++, o += 5) {
      x += dx;
      y += dy;
      out[o] = x;
      out[o + 1] = y;
      if (++walked === side) {
        walked = 0;
        const t = dx;
        dx = -dy;
        dy = t;
        if (++turns % 2 === 0) side++;
      }
    }
  },
};
