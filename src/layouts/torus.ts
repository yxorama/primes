import { type Layout, nearestMultiple } from './types';

const TURN = Math.PI * 2;

/**
 * The tube bent round until its ends meet. In four dimensions this needs no
 * stretching: the small circle lives in x and z, the big one in y and w.
 */
export const torus: Layout = {
  id: 'torus',
  name: 'Ring',
  dim: 4,
  family: 'spiral',
  frame: false,
  reach: 1.5,
  // Columns, and the two diagonals that wind round as helices.
  lattice: (_count, p) => ({ kind: 'steps', steps: [p.width, p.width + 1, p.width - 1] }),
  dot: () => 0.9,
  caption: (p) =>
    `The tube, ${p.width} numbers to a turn, bent round until its ends meet. In four dimensions that takes no stretching. Its shadow is a tube inside a tube that turns itself inside out.`,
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
    const small = w / TURN;
    const big = count / w / TURN;
    for (let n = 0, o = 0; n < count; n++, o += 5) {
      const a = (TURN * n) / w;
      const b = (TURN * n) / count;
      out[o] = small * Math.sin(a);
      out[o + 1] = -big * Math.sin(b);
      out[o + 2] = small * Math.cos(a);
      out[o + 3] = big * Math.cos(b);
    }
  },
};
