import { cellsOf } from './lattice';
import { type Layout, nearestMultiple } from './types';

export const rows: Layout = {
  id: 'rows',
  name: 'Rows',
  dim: 2,
  family: 'rectangular',
  frame: false,
  reach: 1.5,
  lattice: (count, p) => cellsOf(rows, count, p, 1),
  dot: () => 0.9,
  caption: (p) =>
    `The numbers written out in rows of ${p.width}. Change the row length: at multiples of 6, 30 or 210 the primes fall into columns.`,
  params: (count) => [
    {
      key: 'width',
      label: 'Row length',
      min: 2,
      max: Math.max(60, Math.round(3 * Math.sqrt(count))),
      step: 1,
      value: nearestMultiple(Math.sqrt(count), 30),
    },
  ],
  fill(out, count, p) {
    const w = p.width;
    for (let n = 0, o = 0; n < count; n++, o += 5) {
      out[o] = n % w;
      out[o + 1] = -Math.floor(n / w);
    }
  },
};
