import { cellsOf } from './lattice';
import type { Layout } from './types';
import { winding } from './winding';

/**
 * The cube spiral carried into four dimensions. 1 sits in the middle (0 shares
 * its place). Round it come layers, each the skin of a hypercube, wound along
 * the fourth direction:
 *
 *   a whole cube spiral at the far end, from its middle outward,
 *   then cube skins, one for each step along the fourth direction,
 *   then a whole cube spiral at the near end, from its edge inward.
 *
 * Its first three directions are the cube spiral's own, so the shadow of each
 * far and near end is a cube spiral.
 */
export const hypercubeSpiral: Layout = {
  id: 'hypercube-spiral',
  name: 'Hypercube spiral',
  dim: 4,
  family: 'rectangular',
  frame: true,
  reach: 1.1,
  lattice: (count, p) => cellsOf(hypercubeSpiral, count, p, 4),
  dot: () => 0.2,
  caption: () =>
    'The cube spiral wound in four dimensions: each layer is the skin of a hypercube, wound round the one before. The shadow nests the layers inside one another.',
  params: () => [],
  fill(out, count) {
    // Number n sits in cell n − 1 of the winding; 0 stays in the middle with 1.
    const cells = winding(4, Math.max(1, count - 1));
    for (let n = 1, c = 0, o = 5; n < count; n++, c += 4, o += 5) {
      out[o] = cells[c];
      out[o + 1] = cells[c + 2];
      out[o + 2] = 0 - cells[c + 1];
      out[o + 3] = cells[c + 3];
    }
  },
};
