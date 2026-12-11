import { describe, expect, it } from 'vitest';
import { fit } from '../src/layouts/fit';
import { layouts } from '../src/layouts/index';
import { STRIDE, type Layout, type Params } from '../src/layouts/types';
import { chain, ink, neighbours, sequence } from '../src/links';
import { listPrimes, sieve } from '../src/primes';

const COUNT = 3000;
const primes = listPrimes(sieve(COUNT));

function place(layout: Layout, count = COUNT): Float32Array {
  const params: Params = {};
  for (const def of layout.params(count)) params[def.key] = def.value;
  const out = new Float32Array(count * STRIDE);
  layout.fill(out, count, params);
  return out;
}

function distance(positions: Float32Array, a: number, b: number): number {
  let d2 = 0;
  for (let k = 0; k < STRIDE; k++) d2 += (positions[a * STRIDE + k] - positions[b * STRIDE + k]) ** 2;
  return Math.sqrt(d2);
}

/** Every pair as "a-b" with a < b, so two lists can be compared whatever their order. */
function keys(pairs: Uint32Array): string[] {
  const out: string[] = [];
  for (let k = 0; k < pairs.length; k += 2) {
    out.push(`${Math.min(pairs[k], pairs[k + 1])}-${Math.max(pairs[k], pairs[k + 1])}`);
  }
  return out.sort();
}

describe('the line through every number', () => {
  it('joins each number to the one after it', () => {
    expect([...sequence(5, 100)]).toEqual([0, 1, 1, 2, 2, 3, 3, 4]);
  });

  it('stops at the limit, and copes with nothing to join', () => {
    expect(sequence(1000, 10)).toHaveLength(20);
    expect(sequence(1, 10)).toHaveLength(0);
    expect(sequence(0, 10)).toHaveLength(0);
  });
});

describe('the line from each prime to the next', () => {
  it('joins the primes in order', () => {
    expect([...chain(listPrimes(sieve(12)), 100)]).toEqual([2, 3, 3, 5, 5, 7, 7, 11]);
  });

  it('has one line fewer than there are primes', () => {
    expect(chain(primes, COUNT)).toHaveLength((primes.length - 1) * 2);
  });

  it('stops at the limit, and copes with nothing to join', () => {
    expect(chain(primes, 7)).toHaveLength(14);
    expect(chain(new Uint32Array([2]), 7)).toHaveLength(0);
    expect(chain(new Uint32Array(0), 7)).toHaveLength(0);
  });
});

describe('the length of all the lines', () => {
  it('adds up the length of each', () => {
    // Three numbers at 0, 3 and 3 + 4 along two different directions.
    const positions = new Float32Array(3 * STRIDE);
    positions[1 * STRIDE] = 3;
    positions[2 * STRIDE] = 3;
    positions[2 * STRIDE + 4] = 4;
    expect(ink(positions, new Uint32Array([0, 1, 1, 2]))).toBeCloseTo(7);
    expect(ink(positions, new Uint32Array([0, 2]))).toBeCloseTo(5);
    expect(ink(positions, new Uint32Array(0))).toBe(0);
  });
});

describe('lines between primes side by side', () => {
  const withNeighbours = layouts.filter((layout) => layout.reach !== null);

  it('covers every arrangement but the sieve boxes and the walks', () => {
    expect(withNeighbours.length).toBeGreaterThan(0);
    for (const layout of layouts) {
      // A walk has its own line, from each prime to the next.
      expect(layout.reach === null, layout.id).toBe(layout.id.startsWith('box-') || layout.path === true);
    }
  });

  for (const layout of withNeighbours) {
    describe(layout.id, () => {
      const positions = place(layout);
      const found = neighbours(positions, primes, layout.dim, layout.reach!, COUNT);

      it('finds exactly the pairs a full search finds', () => {
        const expected: number[] = [];
        for (let a = 0; a < primes.length; a++) {
          for (let b = a + 1; b < primes.length; b++) {
            if (distance(positions, primes[a], primes[b]) <= layout.reach!) expected.push(primes[a], primes[b]);
          }
        }
        expect(keys(found)).toEqual(keys(new Uint32Array(expected)));
      });

      it('joins only primes, never a prime to itself, and no pair twice', () => {
        const isPrime = sieve(COUNT);
        for (let k = 0; k < found.length; k += 2) {
          expect(isPrime[found[k]] && isPrime[found[k + 1]]).toBeTruthy();
          expect(found[k]).not.toBe(found[k + 1]);
        }
        expect(new Set(keys(found)).size).toBe(found.length / 2);
      });

      it('gives some lines, but not a tangle', () => {
        const each = found.length / primes.length;
        expect(each).toBeGreaterThan(0.1);
        expect(each).toBeLessThan(12);
      });

      it('finds the same pairs after the arrangement is scaled to fit the view', () => {
        const fitted = positions.slice();
        const { scale } = fit(fitted, COUNT);
        const after = neighbours(fitted, primes, layout.dim, layout.reach! * scale, COUNT);
        expect(keys(after)).toEqual(keys(found));
      });
    });
  }

  it('stops at the limit', () => {
    const rows = layouts.find((layout) => layout.id === 'rows')!;
    expect(neighbours(place(rows), primes, 2, rows.reach!, 25)).toHaveLength(50);
  });

  it('copes with nothing to join', () => {
    const positions = new Float32Array(10 * STRIDE);
    expect(neighbours(positions, new Uint32Array(0), 2, 1, 10)).toHaveLength(0);
    expect(neighbours(positions, new Uint32Array([2]), 2, 1, 10)).toHaveLength(0);
  });

  it('joins primes that share a spot', () => {
    const positions = new Float32Array(10 * STRIDE);
    expect([...neighbours(positions, new Uint32Array([2, 3, 5]), 3, 1, 10)].length).toBe(6);
  });
});
