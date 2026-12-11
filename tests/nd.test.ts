import { describe, expect, it } from 'vitest';
import { EYE_W, PLANES, shadow, Turner } from '../src/render/nd';

describe('turning in four and five dimensions', () => {
  it('leaves a 3D point alone while nothing is turned', () => {
    const turner = new Turner();
    const out = new Float64Array(4);
    shadow([0.3, -0.2, 0.5, 0, 0], 0, turner.matrix, out);
    expect(Array.from(out)).toEqual([0.3, -0.2, 0.5, 1]);
    expect(turner.flat).toBe(true);
  });

  it('makes the shadow bigger for points nearer the eye along w', () => {
    const turner = new Turner();
    const near = new Float64Array(4);
    const far = new Float64Array(4);
    shadow([0.5, 0, 0, 0.5, 0], 0, turner.matrix, near);
    shadow([0.5, 0, 0, -0.5, 0], 0, turner.matrix, far);
    expect(near[3]).toBeCloseTo(EYE_W / (EYE_W - 0.5));
    expect(far[3]).toBeCloseTo(EYE_W / (EYE_W + 0.5));
    expect(near[0]).toBeGreaterThan(far[0]);
  });

  it('keeps lengths the same however long it turns', () => {
    const turner = new Turner();
    for (let i = 0; i < 2000; i++) turner.update(0.05, 5, true);
    expect(turner.flat).toBe(false);
    const m = turner.matrix;
    for (let a = 0; a < 5; a++) {
      for (let b = 0; b < 5; b++) {
        let dot = 0;
        for (let k = 0; k < 5; k++) dot += m[a * 5 + k] * m[b * 5 + k];
        expect(dot).toBeCloseTo(a === b ? 1 : 0, 5);
      }
    }
  });

  it('comes back to rest when the dimension drops to three', () => {
    const turner = new Turner();
    for (let i = 0; i < 100; i++) turner.update(0.05, 5, true);
    for (let i = 0; i < 400; i++) turner.update(0.05, 3, true);
    for (const plane of PLANES) expect(turner.angles[plane]).toBe(0);
    expect(turner.flat).toBe(true);
  });

  it('eases only the fifth direction away when going from five to four', () => {
    const turner = new Turner();
    for (let i = 0; i < 100; i++) turner.update(0.05, 5, true);
    for (let i = 0; i < 400; i++) turner.update(0.05, 4, false);
    expect(turner.angles.xv).toBe(0);
    expect(turner.angles.wv).toBe(0);
    expect(turner.angles.xw).not.toBe(0);
  });
});
