import { cellsOf } from './lattice';
import type { Layout } from './types';
import { winding } from './winding';

/**
 * The square spiral carried into three dimensions. 1 sits in the middle
 * (0 shares its place). Round it the numbers wind over the surface of a cube,
 * then over the next cube out, and so on:
 *
 *   across the bottom face in a square spiral, from its middle outward,
 *   up round the four sides, one ring at a time,
 *   across the top face in a square spiral, from its edge inward,
 *   then from the middle of the top to the middle of the next cube's bottom.
 *
 * See `winding` for why every layer goes the same way round.
 */
export const cubeSpiral: Layout = {
  id: 'cube-spiral',
  name: 'Cube spiral',
  dim: 3,
  family: 'rectangular',
  frame: true,
  reach: 1.1,
  lattice: (count, p) => cellsOf(cubeSpiral, count, p, 3),
  dot: () => 0.36,
  caption: () =>
    'The square spiral wound in three dimensions, like a ball of yarn: across the bottom of a cube, up round its sides, across the top, then on to the next layer out.',
  params: () => [],
  fill(out, count) {
    // Number n sits in cell n − 1 of the winding; 0 stays in the middle with 1.
    const cells = winding(3, Math.max(1, count - 1));
    for (let n = 1, c = 0, o = 5; n < count; n++, c += 3, o += 5) {
      out[o] = cells[c];
      out[o + 1] = cells[c + 2]; // the winding's last direction is up
      out[o + 2] = 0 - cells[c + 1];
    }
  },
};
