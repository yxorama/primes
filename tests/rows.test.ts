import { describe, expect, it } from 'vitest';
import { layoutById, layouts, type Lattice, type Layout, type Params } from '../src/layouts';
import { sieve } from '../src/primes';
import { findRows, formulaOf, NO_ROW, ranksOf, type Row } from '../src/rows';
import { describeRow, formatFormula } from '../src/ui/describe';

function latticeOf(layout: Layout, count: number, overrides: Params = {}): Lattice | null {
  const params: Params = {};
  for (const def of layout.params(count)) params[def.key] = def.value;
  return layout.lattice?.(count, { ...params, ...overrides }) ?? null;
}

function rowsOf(id: string, count: number, keep = 50, overrides: Params = {}): Row[] {
  const lattice = latticeOf(layoutById(id)!, count, overrides);
  return lattice ? findRows(lattice, sieve(count), keep) : [];
}

const euler = (n: number) => n * n + n + 41;
const isEuler = (v: number) => {
  const n = Math.round((-1 + Math.sqrt(1 + 4 * (v - 41))) / 2);
  return euler(n) === v;
};

describe('the grid each arrangement gives', () => {
  for (const layout of layouts) {
    it(`${layout.id}: one cell per number, or none where there are no straight rows`, () => {
      const count = 4000;
      const lattice = latticeOf(layout, count);
      const none =
        ['round-spiral', 'cone'].includes(layout.id) || layout.id.startsWith('box-') || layout.path === true;
      expect(lattice === null).toBe(none);
      if (lattice?.kind !== 'cells') return;
      expect(lattice.cells).toHaveLength(count * lattice.axes);
      const seen = new Set<string>();
      // 0 may share a cell with 1, as it shares its position.
      for (let n = 1; n < count; n++) {
        seen.add(Array.from(lattice.cells.slice(n * lattice.axes, (n + 1) * lattice.axes)).join());
      }
      expect(seen.size).toBe(count - 1);
    });
  }
});

describe('the richest rows', () => {
  it('come best first, each richer than chance, from its smallest number up', () => {
    const rows = rowsOf('square-spiral', 40_000);
    expect(rows.length).toBeGreaterThan(10);
    const flags = sieve(40_000);
    rows.forEach((row, i) => {
      if (i > 0) expect(row.score).toBeLessThanOrEqual(rows[i - 1].score);
      expect(row.primes).toBeGreaterThan(row.chance);
      expect(row.numbers[0]).toBeLessThan(row.numbers[row.numbers.length - 1]);
      let primes = 0;
      for (const n of row.numbers) primes += flags[n];
      expect(primes).toBe(row.primes);
    });
  });

  it('never returns more than asked for', () => {
    expect(rowsOf('square-spiral', 40_000, 5)).toHaveLength(5);
  });

  it('finds Euler’s line in the square spiral, unaided, as the richest of all', () => {
    const [best] = rowsOf('square-spiral', 100_000);
    expect(Array.from(best.numbers).every(isEuler)).toBe(true);
    expect(best.primes / best.chance).toBeGreaterThan(5);
    expect(describeRow(best, 2).head).toMatch(/^n² \+ n \+ 41, n (odd|even)$/);
    expect(describeRow(best, 2).body).toMatch(
      /^\d+ primes in \d+ numbers, \d\.\d times what chance gives\. This is Euler’s formula\.$/,
    );
  });

  it('follows one formula per row: second differences are steady in a spiral', () => {
    for (const row of rowsOf('square-spiral', 40_000)) {
      const v = row.numbers;
      for (let k = 0; k + 3 < v.length; k++) {
        expect(v[k + 3] - 3 * v[k + 2] + 3 * v[k + 1] - v[k]).toBe(0);
      }
    }
  });

  it('in rows of 30, picks the columns that hold primes', () => {
    const rows = rowsOf('rows', 30_000, 8, { width: 30 });
    expect(rows).toHaveLength(8);
    const columns = rows.map((row) => row.numbers[0] % 30).sort((a, b) => a - b);
    expect(columns).toEqual([1, 7, 11, 13, 17, 19, 23, 29]);
    for (const row of rows) {
      expect(row.numbers[1] - row.numbers[0]).toBe(30);
      // Eight columns of thirty hold all the primes: 30 / 8 times chance.
      expect(row.primes / row.chance).toBeGreaterThan(3);
      expect(row.primes / row.chance).toBeLessThan(4.5);
    }
  });

  it('on the tube, rows run on past the edge of the sheet', () => {
    const rows = rowsOf('tube', 30_000, 200, { width: 30 });
    const steps = new Set(rows.map((row) => row.numbers[1] - row.numbers[0]));
    expect(steps.has(30)).toBe(true);
    for (const row of rows) {
      const step = row.numbers[1] - row.numbers[0];
      expect([29, 30, 31]).toContain(step);
      // One row per starting number, running the whole length of the tube.
      expect(row.numbers.length).toBeGreaterThan(30_000 / step - 2);
    }
  });

  it('finds rows in every arrangement that has a grid', () => {
    for (const layout of layouts) {
      const lattice = latticeOf(layout, 30_000);
      if (!lattice) continue;
      const rows = findRows(lattice, sieve(30_000), 20);
      expect(rows.length, layout.id).toBeGreaterThan(0);
      for (const row of rows) expect(row.primes / row.chance, layout.id).toBeGreaterThan(1.5);
    }
  });

  it('in the cube spiral, finds rows through the layers that follow a formula with k³', () => {
    const rows = rowsOf('cube-spiral', 100_000, 40);
    const cubics = rows.filter((row) => formulaOf(row.numbers, 3)!.coefficients.length === 4);
    expect(cubics.length).toBeGreaterThan(5);
    expect(describeRow(cubics[0], 3).head).toBe('n³ + 11n − 1, n even');
    expect(cubics[0].primes / cubics[0].chance).toBeGreaterThan(5);
    // A row through the layers takes one number from each, so its numbers grow fast.
    const v = cubics[0].numbers;
    expect(v[v.length - 1]).toBeGreaterThan(50 * v[1]);
  });

  it('in the hypercube spiral, finds rows through the layers that follow a formula with n⁴', () => {
    const count = 100_000;
    const rows = rowsOf('hypercube-spiral', count, 1000);
    const quartics = rows.filter((row) => formulaOf(row.numbers, 4)!.coefficients.length === 5);
    expect(quartics.length).toBeGreaterThan(50);
    // The best of them: n⁴ + 58 is prime for every odd n from 3 to 17.
    const [best] = quartics;
    expect(describeRow(best, 4).head).toBe('n⁴ + 58, n odd');
    expect(Array.from(best.numbers)).toEqual([3, 5, 7, 9, 11, 13, 15, 17].map((n) => n ** 4 + 58));
    expect(best.primes).toBe(8);
  });

  it('tells every number the best row it is on', () => {
    const count = 40_000;
    const rows = rowsOf('square-spiral', count, 30);
    const rank = ranksOf(rows, count);
    expect(rank).toHaveLength(count);
    rows.forEach((row, r) => {
      for (const n of row.numbers) expect(rank[n]).toBeLessThanOrEqual(r);
    });
    const onRows = new Set(rows.flatMap((row) => Array.from(row.numbers)));
    for (let n = 0; n < count; n++) {
      if (!onRows.has(n)) expect(rank[n]).toBe(NO_ROW);
    }
  });

  it('copes with too few numbers to have rows', () => {
    for (const layout of layouts) {
      const lattice = latticeOf(layout, 5);
      if (lattice) expect(findRows(lattice, sieve(5), 20)).toEqual([]);
    }
  });
});

describe('the formula of a row', () => {
  const values = (f: (k: number) => number, from: number, length: number, step = 1) =>
    Array.from({ length }, (_, i) => f(from + i * step));

  it('reads a straight step with the smallest start', () => {
    const f = formulaOf(values((k) => 9900 * k + 973, 3, 10), 1)!;
    expect(formatFormula(f.coefficients, f.over)).toBe('9,900n + 973');
    expect(f.first).toBe(3);
    expect(f.step).toBe(1);
  });

  it('slides n so a curve reads simply, whichever stretch of it the row is', () => {
    for (const from of [0, 1, 20, 150]) {
      const f = formulaOf(values((k) => 4 * k * k + 3 * k + 41, from, 12), 2)!;
      expect(formatFormula(f.coefficients, f.over)).toBe('4n² + 3n + 41');
      expect(f.first).toBe(from);
      expect(f.step).toBe(1);
    }
  });

  it('reads a curve that only uses 2k in n = 2k, and says which n it takes', () => {
    const row = (f: (k: number) => number) => ({
      numbers: Uint32Array.from(values(f, 5, 12)),
      primes: 6,
      chance: 2,
      score: 3,
    });
    // The square spiral's diagonals.
    expect(describeRow(row((k) => 4 * k * k + 2 * k + 41), 2).head).toBe('n² + n + 41, n odd');
    expect(describeRow(row((k) => 4 * k * k + 4 * k + 59), 2).head).toBe('n² + 58, n odd');
    expect(describeRow(row((k) => 4 * k * k + 163), 2).head).toBe('n² + 163, n even');
    // Rows through the layers of the cube spiral and the hypercube spiral.
    expect(describeRow(row((k) => 8 * k ** 3 + 22 * k - 1), 3).head).toBe('n³ + 11n − 1, n even');
    expect(describeRow(row((k) => (2 * k - 1) ** 4 + 58), 4).head).toBe('n⁴ + 58, n odd');
    // Not every curve can be: this one stays as it is.
    expect(describeRow(row((k) => 3 * k * k + 3 * k + 23), 2).head).toBe('3n² + 3n + 23');
  });

  it('gives back every number of the row', () => {
    const cases: Array<[(k: number) => number, number]> = [
      [(k) => 9900 * k + 973, 1],
      [(k) => 4 * k * k - 2 * k + 41, 2],
      [(k) => 4 * k * k + 7 * k + 3, 2],
      [(k) => 8 * k * k * k + 12 * k * k - 5 * k + 17, 3],
      [(k) => (k * (k + 1) * (k + 2)) / 6 + 5, 3],
      [(k) => 16 * k ** 4 - 3 * k * k + 11, 4],
    ];
    for (const [f, degree] of cases) {
      const row = values(f, 7, 14);
      const formula = formulaOf(row, degree)!;
      row.forEach((v, i) => {
        const k = formula.first + i * formula.step;
        const sum = formula.coefficients.reduce((s, c, p) => s + c * k ** p, 0);
        expect(sum / formula.over).toBeCloseTo(v, 6);
      });
    }
  });

  it('drops powers a row does not use', () => {
    const f = formulaOf(values((k) => 30 * k + 7, 0, 10), 3)!;
    expect(formatFormula(f.coefficients, f.over)).toBe('30n + 7');
  });

  it('writes signs and ones the way they are written by hand', () => {
    expect(formatFormula([-5, 1, -1], 1)).toBe('−n² + n − 5');
    expect(formatFormula([41, 0, 0, 2], 3)).toBe('(2n³ + 41) / 3');
    expect(formatFormula([0], 1)).toBe('0');
  });
});
