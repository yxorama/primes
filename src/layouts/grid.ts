import { cellsOf } from './lattice';
import type { Dim, Layout, Params } from './types';

/**
 * A good side for a block that holds `count` numbers: big enough, and a
 * multiple of 6 or 10 so the primes line up instead of scattering.
 */
export function tidySide(count: number, dim: number): number {
  let side = Math.max(2, Math.floor(Math.pow(count, 1 / dim)));
  while (Math.pow(side, dim) < count) side++;
  while (side % 6 !== 0 && side % 10 !== 0) side++;
  return side;
}

/** Rows stacked into sheets, sheets into a block, blocks into a row of blocks, and so on. */
function grid(
  id: string,
  name: string,
  dim: Dim,
  dot: number,
  caption: (p: Params) => string,
): Layout {
  const layout: Layout = {
    id,
    name,
    dim,
    family: 'rectangular',
    frame: true,
    // Straight neighbours only: the lines then draw the lattice the block is made of.
    reach: 1.1,
    // A step in any direction always adds the same amount to the number.
    lattice: (count, p) => cellsOf(layout, count, p, 1),
    dot: () => dot,
    caption,
    params: (count) => {
      const side = tidySide(count, dim);
      return [{ key: 'side', label: 'Row length', min: 2, max: side * 3, step: 1, value: side }];
    },
    fill(out, count, p) {
      const side = p.side;
      const last = dim - 1;
      for (let n = 0, o = 0; n < count; n++, o += 5) {
        let rest = n;
        for (let axis = 0; axis < last; axis++) {
          out[o + axis] = rest % side;
          rest = Math.floor(rest / side);
        }
        out[o + last] = rest;
      }
    },
  };
  return layout;
}

export const cube = grid(
  'cube',
  'Block',
  3,
  0.36,
  (p) =>
    `Rows of ${p.side} stacked into sheets, and the sheets stacked into a block. When the row length is a multiple of 6 the primes stand in walls.`,
);

export const hypercube = grid(
  'hypercube',
  'Hypercube',
  4,
  0.2,
  (p) =>
    `Blocks of side ${p.side}, lined up along a fourth direction. The shadow nests them inside one another, the way a tesseract is drawn as a cube within a cube.`,
);

export const fiveCube = grid(
  'five-cube',
  'Five-cube',
  5,
  0.15,
  (p) =>
    p.side === 10
      ? 'Five directions, one for each digit of the number, so every number below 100,000 has a cell of its own. You are looking at the shadow of a shadow.'
      : `Hypercubes of side ${p.side}, lined up along a fifth direction. You are looking at the shadow of a shadow.`,
);
