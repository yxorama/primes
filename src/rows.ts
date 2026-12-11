import type { Lattice } from './layouts/types';

/**
 * Rows of dots that hold far more primes than chance would give.
 *
 * A row is a straight run of neighbouring dots along one of the grid's
 * directions, cut wherever the formula behind it changes (at the corners of a
 * spiral, say). "Chance" is what the same numbers would hold if primes fell at
 * random with their usual thinning out: about one number in ln(n) near n.
 */
export interface Row {
  /** The numbers on the row, smallest end first. */
  numbers: Uint32Array;
  /** How many of them are prime. */
  primes: number;
  /** How many chance would give. */
  chance: number;
  /** How far above chance, measured in the spread chance itself has. Rows are ranked by this. */
  score: number;
}

/** A row shorter than this says nothing. */
const MIN_LENGTH = 8;
const MIN_PRIMES = 4;
/** A row must beat chance by this many spreads to count at all. */
const MIN_SCORE = 2.5;
/** Cells times directions that may be walked. Past it, the most slanted directions are left out. */
const MOST_WORK = 60_000_000;
/** The biggest grid, in cells, that is laid out in memory. */
const MOST_CELLS = 24_000_000;

/** Signs and sizes for "the next difference is zero", by degree of the formula. */
const DIFFERENCE: Record<number, number[]> = {
  1: [1, -2, 1],
  2: [-1, 3, -3, 1],
  3: [1, -4, 6, -4, 1],
  4: [-1, 5, -10, 10, -5, 1],
};

interface Found {
  score: number;
  primes: number;
  chance: number;
  length: number;
  /** For a grid: the cell the row starts at and the step to its next cell. For a rolled sheet: first number and step. */
  start: number;
  step: number;
}

/** What chance gives for each number: 1 in ln(n). */
function odds(count: number): Float32Array {
  const out = new Float32Array(count);
  if (count > 2) out[2] = 1;
  for (let n = 3; n < count; n++) out[n] = 1 / Math.log(n);
  return out;
}

/** Keeps the best few of many, without sorting them all. */
class Best {
  private list: Found[] = [];
  constructor(private readonly keep: number) {}

  offer(row: Found): void {
    this.list.push(row);
    if (this.list.length > this.keep * 4 + 64) this.trim();
  }

  private trim(): void {
    this.list.sort((a, b) => b.score - a.score || a.start - b.start || a.step - b.step);
    this.list.length = Math.min(this.list.length, this.keep);
  }

  all(): Found[] {
    this.trim();
    return this.list;
  }
}

function judge(primes: number, chance: number, length: number, start: number, step: number, best: Best): void {
  if (length < MIN_LENGTH || primes < MIN_PRIMES) return;
  const score = (primes - chance) / Math.sqrt(Math.max(chance, 0.5));
  if (score >= MIN_SCORE) best.offer({ score, primes, chance, length, start, step });
}

/** Every direction of the grid, once (not also backwards), straightest first. */
function directions(axes: number): number[][] {
  const out: number[][] = [];
  const build = (d: number[]) => {
    if (d.length === axes) {
      if (d.find((v) => v !== 0) === 1) out.push(d);
      return;
    }
    for (const v of [-1, 0, 1]) build([...d, v]);
  };
  build([]);
  const slant = (d: number[]) => d.reduce((sum, v) => sum + Math.abs(v), 0);
  return out.sort((a, b) => slant(a) - slant(b));
}

function fromCells(
  lattice: Extract<Lattice, { kind: 'cells' }>,
  flags: Uint8Array,
  count: number,
  keep: number,
): Row[] {
  const { axes, cells } = lattice;
  const signs = DIFFERENCE[lattice.degree];
  if (!signs || count < MIN_LENGTH) return [];
  const order = signs.length - 1;

  // Lay the numbers out in a block of memory with one empty cell of margin all
  // round, so a walk along any direction runs into emptiness instead of wrapping.
  const low = new Array<number>(axes).fill(Infinity);
  const high = new Array<number>(axes).fill(-Infinity);
  for (let n = 0, o = 0; n < count; n++) {
    for (let a = 0; a < axes; a++, o++) {
      if (cells[o] < low[a]) low[a] = cells[o];
      if (cells[o] > high[a]) high[a] = cells[o];
    }
  }
  const stride = new Array<number>(axes);
  let volume = 1;
  for (let a = 0; a < axes; a++) {
    stride[a] = volume;
    volume *= high[a] - low[a] + 3;
  }
  if (volume > MOST_CELLS) return [];

  const grid = new Int32Array(volume).fill(-1);
  const where = new Int32Array(count);
  for (let n = 0, o = 0; n < count; n++) {
    let at = 0;
    for (let a = 0; a < axes; a++, o++) at += (cells[o] - low[a] + 1) * stride[a];
    where[n] = at;
    grid[at] = n; // Where two numbers share a cell (0 and 1 at the heart of a spiral), the later one has it.
  }

  const chance = odds(count);
  const best = new Best(keep);
  let dirs = directions(axes);
  const affordable = Math.max(axes, Math.floor(MOST_WORK / count));
  if (dirs.length > affordable) dirs = dirs.slice(0, affordable);

  let longest = 0;
  for (let a = 0; a < axes; a++) longest = Math.max(longest, high[a] - low[a] + 1);
  const line = new Int32Array(longest);

  for (const d of dirs) {
    let step = 0;
    for (let a = 0; a < axes; a++) step += d[a] * stride[a];

    for (let n = 0; n < count; n++) {
      const first = where[n];
      if (grid[first] !== n || grid[first - step] >= 0) continue; // Not the start of a line.
      let length = 0;
      for (let at = first; grid[at] >= 0; at += step) line[length++] = grid[at];
      if (length < MIN_LENGTH) continue;

      // Cut the line where its formula changes: a stretch follows one formula
      // of the lattice's degree exactly when its next difference stays zero.
      let from = 0;
      for (let i = 0; i + order <= length; i++) {
        let difference = 1;
        if (i + order < length) {
          difference = 0;
          for (let k = 0; k <= order; k++) difference += signs[k] * line[i + k];
        }
        if (difference === 0) continue;
        // The stretch that started at `from` ends with the number at i + order - 1.
        const end = i + order - 1;
        if (end - from + 1 >= MIN_LENGTH) {
          let primes = 0;
          let expect = 0;
          for (let k = from; k <= end; k++) {
            primes += flags[line[k]];
            expect += chance[line[k]];
          }
          judge(primes, expect, end - from + 1, first + from * step, step, best);
        }
        from = i + 1;
      }
    }
  }

  return best.all().map((found) => {
    const numbers = new Uint32Array(found.length);
    for (let k = 0, at = found.start; k < found.length; k++, at += found.step) numbers[k] = grid[at];
    if (numbers[0] > numbers[numbers.length - 1]) numbers.reverse();
    return { numbers, primes: found.primes, chance: found.chance, score: found.score };
  });
}

function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}

function fromSteps(steps: number[], flags: Uint8Array, count: number, keep: number): Row[] {
  const chance = odds(count);
  const best = new Best(keep);
  for (const step of new Set(steps)) {
    if (step < 2 || count / step < MIN_LENGTH) continue;
    for (let start = 0; start < step; start++) {
      // Every number on such a row shares the row's common factor with the step, so it cannot be prime.
      if (gcd(start, step) > 1) continue;
      let primes = 0;
      let expect = 0;
      let length = 0;
      for (let n = start; n < count; n += step, length++) {
        primes += flags[n];
        expect += chance[n];
      }
      judge(primes, expect, length, start, step, best);
    }
  }
  return best.all().map((found) => {
    const numbers = new Uint32Array(found.length);
    for (let k = 0; k < found.length; k++) numbers[k] = found.start + k * found.step;
    return { numbers, primes: found.primes, chance: found.chance, score: found.score };
  });
}

/**
 * The rows richest in primes, best first, at most `keep` of them.
 * `flags[n]` is 1 when n is prime.
 */
export function findRows(lattice: Lattice, flags: Uint8Array, keep: number): Row[] {
  const count = flags.length;
  return lattice.kind === 'cells'
    ? fromCells(lattice, flags, count, keep)
    : fromSteps(lattice.steps, flags, count, keep);
}

/** Marks a number that is on none of the rows. */
export const NO_ROW = 65535;

/**
 * For every number, the best row it is on: 0 for the richest row, 1 for the
 * next, and so on; NO_ROW when it is on none. `rows` come best first.
 */
export function ranksOf(rows: Row[], count: number): Uint16Array {
  const rank = new Uint16Array(count).fill(NO_ROW);
  const most = Math.min(rows.length, NO_ROW);
  for (let r = 0; r < most; r++) {
    for (const n of rows[r].numbers) if (rank[n] === NO_ROW) rank[n] = r;
  }
  return rank;
}

/**
 * The formula a row follows, written in n as simply as it can be:
 * (c[0] + c[1]·n + c[2]·n² + …) / over, with whole-number coefficients.
 *
 * The row's first number is the formula at n = `first`, the next at
 * `first + step`, and so on. A step of 2 means the row takes every other n,
 * the odd ones or the even ones: the square spiral's diagonal 59, 67, 83, 107 …
 * is n² + 58 for odd n, which reads better than 4k² + 4k + 59. A negative
 * step means the row runs towards smaller n.
 */
export interface Formula {
  coefficients: number[];
  over: number;
  first: number;
  step: number;
}

const FACTORIAL = [1, 1, 2, 6, 24];

/** Multiply out c(n + shift) for a formula given by its coefficients. */
function shifted(c: number[], shift: number): number[] {
  const out = new Array<number>(c.length).fill(0);
  for (let power = 0; power < c.length; power++) {
    // (n + shift)^power, term by term.
    let binomial = 1;
    for (let j = 0; j <= power; j++) {
      out[j] += c[power] * binomial * shift ** (power - j);
      binomial = (binomial * (power - j)) / (j + 1);
    }
  }
  return out;
}

export function formulaOf(numbers: ArrayLike<number>, degree: number): Formula | null {
  if (numbers.length < degree + 1) return null;
  // The differences at the start of the row pin the formula down.
  const table = Array.from({ length: degree + 1 }, (_, k) => numbers[k]);
  const leading: number[] = [];
  for (let level = 0; level <= degree; level++) {
    leading.push(table[0]);
    for (let k = 0; k + 1 < table.length - level; k++) table[k] = table[k + 1] - table[k];
  }
  while (leading.length > 1 && leading[leading.length - 1] === 0) leading.pop();
  const top = leading.length - 1;
  let over = FACTORIAL[top];

  // From "difference times k-choose-j" to plain powers of k, where number k of
  // the row is at k. All multiplied by `over` to stay whole.
  let c = new Array<number>(top + 1).fill(0);
  let falling = [1]; // k(k-1)…(k-j+1), as coefficients of powers of k
  for (let j = 0; j <= top; j++) {
    const weight = (leading[j] * over) / FACTORIAL[j];
    for (let power = 0; power < falling.length; power++) c[power] += weight * falling[power];
    const next = new Array<number>(falling.length + 1).fill(0);
    for (let power = 0; power < falling.length; power++) {
      next[power + 1] += falling[power];
      next[power] -= j * falling[power];
    }
    falling = next;
  }
  const shared = c.reduce((g, v) => gcd(g, Math.abs(v)), over);
  c = c.map((v) => v / shared);
  over /= shared;

  // A curve that only ever uses 2k reads more simply in n = 2k: 4k² + 2k + 41
  // is n² + n + 41 for even n.
  let first = 0;
  let step = 1;
  if (top >= 2 && over === 1 && c.every((v, power) => v % 2 ** power === 0)) {
    c = c.map((v, power) => v / 2 ** power);
    step = 2;
  }

  // Slide n along so the formula reads simply. A straight step: 10,873 + 9,900n
  // reads as 9,900n + 973. A curve: the second-highest power all but vanishes,
  // so n² + 79n + 1,601 reads as n² − n + 41.
  if (top >= 1) {
    const shift = top === 1 ? Math.floor(c[0] / c[1]) : Math.round(c[top - 1] / (top * c[top]));
    if (shift !== 0) {
      c = shifted(c, -shift);
      first = shift;
    }
  }

  // A formula whose highest power is even reads as well with n running
  // backwards; prefer the way round that puts a plus on its highest odd power.
  if (top % 2 === 0) {
    let odd = top - 1;
    while (odd > 0 && c[odd] === 0) odd -= 2;
    if (odd > 0 && c[odd] < 0) {
      c = c.map((v, power) => (power % 2 === 1 ? -v : v));
      first = -first;
      step = -step;
    }
  }
  return { coefficients: c.map((v) => v + 0), over, first, step };
}
