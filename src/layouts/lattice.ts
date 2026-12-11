import { STRIDE, type Lattice, type Layout, type Params } from './types';

/**
 * The grid of an arrangement whose dots already sit on whole-number positions
 * (or on whole multiples of `spacing` along some axis): read it from the positions.
 */
export function cellsOf(
  layout: Layout,
  count: number,
  p: Params,
  degree: number,
  spacing: readonly number[] = [],
): Lattice {
  const axes = layout.dim;
  const at = new Float32Array(count * STRIDE);
  layout.fill(at, count, p);
  const cells = new Int32Array(count * axes);
  for (let n = 0; n < count; n++) {
    for (let a = 0; a < axes; a++) {
      cells[n * axes + a] = Math.round(at[n * STRIDE + a] / (spacing[a] ?? 1));
    }
  }
  return { kind: 'cells', axes, degree, cells };
}
