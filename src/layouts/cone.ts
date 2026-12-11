import type { Layout } from './types';

const TURN = Math.PI * 2;

/** The round spiral with its middle pulled toward the viewer. */
export const cone: Layout = {
  id: 'cone',
  name: 'Cone',
  dim: 3,
  family: 'spiral',
  frame: false,
  reach: 2,
  dot: () => 1.6,
  caption: () =>
    'The round spiral with its middle pulled forward into a cone. Seen from the tip it is the flat spiral; from the side the arms climb the slope.',
  params: () => [],
  fill(out, count) {
    for (let n = 0, o = 0; n < count; n++, o += 5) {
      const r = Math.sqrt(n);
      out[o] = r * Math.cos(TURN * r);
      out[o + 1] = r * Math.sin(TURN * r);
      out[o + 2] = -r;
    }
  },
};
