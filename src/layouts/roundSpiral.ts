import type { Layout } from './types';

const TURN = Math.PI * 2;

/** Sacks's spiral: number n sits at distance √n, and every square number completes a turn. */
export const roundSpiral: Layout = {
  id: 'round-spiral',
  name: 'Round spiral',
  dim: 2,
  family: 'spiral',
  frame: false,
  reach: 1.5,
  dot: () => 1.45,
  caption: () =>
    'A spiral that completes one turn at every square number, after Robert Sacks. Primes sweep out long curved arms.',
  params: () => [],
  fill(out, count) {
    for (let n = 0, o = 0; n < count; n++, o += 5) {
      const r = Math.sqrt(n);
      out[o] = r * Math.cos(TURN * r);
      out[o + 1] = r * Math.sin(TURN * r);
    }
  },
};
