import { STRIDE } from './types';

export interface Fit {
  /** Factor the layout's own units were multiplied by. */
  scale: number;
  /** Half the size of the bounding box along each of the five axes, after scaling. */
  half: Float32Array;
}

/**
 * Centre the cloud on its bounding box and scale it to fit a ball of radius 1,
 * so every arrangement takes up the same room on screen. Works in place.
 */
export function fit(out: Float32Array, count: number): Fit {
  const min = new Float64Array(STRIDE).fill(Infinity);
  const max = new Float64Array(STRIDE).fill(-Infinity);
  for (let i = 0, o = 0; i < count; i++) {
    for (let k = 0; k < STRIDE; k++, o++) {
      const c = out[o];
      if (c < min[k]) min[k] = c;
      if (c > max[k]) max[k] = c;
    }
  }

  const centre = new Float64Array(STRIDE);
  for (let k = 0; k < STRIDE; k++) centre[k] = count > 0 ? (min[k] + max[k]) / 2 : 0;

  let far = 0;
  for (let i = 0, o = 0; i < count; i++) {
    let r2 = 0;
    for (let k = 0; k < STRIDE; k++, o++) {
      const c = out[o] - centre[k];
      r2 += c * c;
    }
    if (r2 > far) far = r2;
  }

  const scale = far > 0 ? 1 / Math.sqrt(far) : 1;
  for (let i = 0, o = 0; i < count; i++) {
    for (let k = 0; k < STRIDE; k++, o++) out[o] = (out[o] - centre[k]) * scale;
  }

  const half = new Float32Array(STRIDE);
  for (let k = 0; k < STRIDE; k++) half[k] = count > 0 ? ((max[k] - min[k]) / 2) * scale : 0;
  return { scale, half };
}
