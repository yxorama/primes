import { type Layout, nearestMultiple } from './types';

const TURN = Math.PI * 2;

/** Rows rolled up: one row is one turn of a helix. */
export const tube: Layout = {
  id: 'tube',
  name: 'Tube',
  dim: 3,
  family: 'spiral',
  frame: false,
  reach: 1.5,
  // Columns, and the two diagonals that wind round as helices.
  lattice: (_count, p) => ({ kind: 'steps', steps: [p.width, p.width + 1, p.width - 1] }),
  dot: () => 0.9,
  caption: (p) =>
    `The rows rolled into a tube, ${p.width} numbers to a turn. Each column of primes becomes a line running down the tube.`,
  params: (count) => [
    {
      key: 'width',
      label: 'Numbers per turn',
      min: 6,
      max: Math.max(60, Math.round(3 * Math.sqrt(count))),
      step: 1,
      value: nearestMultiple(Math.sqrt(count), 30),
    },
  ],
  fill(out, count, p) {
    const w = p.width;
    const radius = w / TURN;
    for (let n = 0, o = 0; n < count; n++, o += 5) {
      const a = (TURN * n) / w;
      out[o] = radius * Math.sin(a);
      out[o + 1] = -n / w;
      out[o + 2] = radius * Math.cos(a);
    }
  },
};
