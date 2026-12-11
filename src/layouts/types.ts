/** Every number has five coordinates: x, y, z, w, v. Unused ones stay 0. */
export const STRIDE = 5;

export type Dim = 2 | 3 | 4 | 5;
export type Family = 'rectangular' | 'angular' | 'hexagonal' | 'spiral' | 'sieve' | 'walk';
export type Params = Record<string, number>;

export interface ParamDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  /** How the value reads beside the slider, where a plain number will not do: "120°". */
  show?(value: number, p: Params): string;
  /**
   * A finer setting of the slider above it. It is drawn close beneath that
   * one with no readout of its own, so the one above shows what the two add up to.
   */
  under?: boolean;
  /** Keep the viewer's setting when the count of numbers changes, instead of going back to `value`. */
  sticky?: boolean;
}

/**
 * Where the numbers sit on a grid, for finding straight rows of them.
 *
 * `cells`: every number has `axes` whole-number coordinates, and a row is a run
 * of neighbouring cells along one of the grid's directions. Along a row the
 * numbers follow one formula of at most `degree`: 1 where each step adds the
 * same amount, 2 in a flat spiral, 3 in a spiral wound over cubes.
 *
 * `steps`: a sheet rolled up so that its rows join end to end. A row there is
 * every number a fixed step apart, for each of the steps listed, and it bends
 * with the sheet.
 */
export type Lattice =
  | { kind: 'cells'; axes: number; degree: number; cells: Int32Array }
  | { kind: 'steps'; steps: number[] };

/**
 * An arrangement: a rule that gives every whole number a position.
 * Buffer slot n always holds number n, in every arrangement, which is what
 * lets one arrangement morph into another dot for dot.
 */
export interface Layout {
  id: string;
  name: string;
  dim: Dim;
  family: Family;
  /**
   * Width of a dot, in the layout's own units. Close to the gap between
   * neighbours for a sheet of numbers; much less for a solid block, where dots
   * pile up behind one another.
   */
  dot(count: number, p: Params): number;
  /**
   * Primes closer together than this, in the layout's own units, count as
   * sitting side by side and can be joined with a line. Null where being close
   * means nothing, as inside one cell of the sieve box.
   */
  reach: number | null;
  /**
   * The grid the numbers sit on, for finding rows that are rich in primes.
   * Left out where the arrangement has no straight rows: the round spiral,
   * the cone, the sieve boxes.
   */
  lattice?(count: number, p: Params): Lattice;
  /** Draw the edges of the box the numbers sit in. */
  frame: boolean;
  /**
   * The arrangement is a path trodden from prime to prime, and the path is the
   * picture: the line from each prime to the next comes on with it, and
   * numbers may share a place where the path crosses itself.
   */
  path?: boolean;
  /** One or two plain sentences on what the viewer is looking at. */
  caption(p: Params): string;
  /** The sliders this arrangement offers, with ranges and defaults that suit `count` numbers. */
  params(count: number): ParamDef[];
  /** Write positions for the numbers 0 … count-1 into `out` (zero-filled, STRIDE floats each). */
  fill(out: Float32Array, count: number, p: Params): void;
}

/** Nearest multiple of `multiple` to `target`, never below `multiple`. */
export function nearestMultiple(target: number, multiple: number): number {
  return Math.max(multiple, Math.round(target / multiple) * multiple);
}
