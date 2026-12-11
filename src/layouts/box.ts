import type { Dim, Layout } from './types';

/** The prime that owns each axis: x, y, z, w, v. */
export const BOX_PRIMES = [7, 5, 3, 2, 11] as const;
/** Distance between neighbouring cells along each axis. The two halves along w sit further apart. */
const GAP = [1, 1, 1, 3, 1] as const;
/** Radius of the little ball of numbers inside one cell. */
const BALL = 0.36;
// Two irrational steps that spread successive directions evenly over a sphere.
const STEP_A = 0.7548776662466927;
const STEP_B = 0.5698402909980532;

export function boxCells(dim: number): number {
  let cells = 1;
  for (let axis = 0; axis < dim; axis++) cells *= BOX_PRIMES[axis];
  return cells;
}

const CAPTIONS: Record<number, string> = {
  3: 'Each side of the block belongs to one prime: 7 across, 5 up, 3 deep. A number sits at its remainders after dividing by each. Cells along a zero wall hold only multiples of that prime, so they stay dark.',
  4: 'The same block with a fourth side for the prime 2, which splits it into an odd half and an even half. Every prime but 2 is in the odd half, and only in the 48 cells that touch no zero wall.',
  5: 'A fifth side for the prime 11 gives 2,310 cells. Primes can only sit in the 480 that touch no zero wall. You are looking at the shadow of a shadow.',
};

/**
 * The sieve as a place: number n goes to the cell (n mod 7, n mod 5, n mod 3, …).
 * Numbers that share a cell form a small ball, earlier ones nearer its centre.
 */
function box(id: string, dim: Dim): Layout {
  const cells = boxCells(dim);
  return {
    id,
    name: 'Sieve box',
    dim,
    family: 'sieve',
    frame: true,
    reach: null,
    dot: (count) => {
      // About half the gap between neighbours inside one cell's ball.
      const perCell = Math.max(1, count / cells);
      return Math.min(0.3, Math.cbrt(((4 / 3) * Math.PI * BALL ** 3) / perCell) * 0.55);
    },
    caption: () => CAPTIONS[dim],
    params: () => [],
    fill(out, count) {
      const laps = Math.max(1, Math.ceil(count / cells));
      for (let n = 0, o = 0; n < count; n++, o += 5) {
        for (let axis = 0; axis < dim; axis++) out[o + axis] = (n % BOX_PRIMES[axis]) * GAP[axis];
        const lap = Math.floor(n / cells);
        const r = BALL * Math.cbrt((lap + 0.5) / laps);
        const up = 1 - 2 * ((lap * STEP_A) % 1);
        const flat = Math.sqrt(1 - up * up);
        const around = Math.PI * 2 * ((lap * STEP_B) % 1);
        out[o] += r * flat * Math.cos(around);
        out[o + 1] += r * flat * Math.sin(around);
        out[o + 2] += r * up;
      }
    },
  };
}

export const box3 = box('box-3', 3);
export const box4 = box('box-4', 4);
export const box5 = box('box-5', 5);
