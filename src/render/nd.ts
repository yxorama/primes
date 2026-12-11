/**
 * Turning a cloud in four and five dimensions, and casting its shadow down to 3D.
 *
 * The camera already handles turning in x, y and z, so the only rotations kept
 * here are the ones that involve the hidden directions w and v.
 */

export const PLANES = ['xw', 'yw', 'zw', 'xv', 'yv', 'zv', 'wv'] as const;
export type Plane = (typeof PLANES)[number];

const AXES: Record<Plane, readonly [number, number]> = {
  xw: [0, 3],
  yw: [1, 3],
  zw: [2, 3],
  xv: [0, 4],
  yv: [1, 4],
  zv: [2, 4],
  wv: [3, 4],
};

/** Radians per second for the slow automatic turn. Unequal on purpose, so the motion never repeats quickly. */
const DRIFT: Record<Plane, number> = {
  xw: 0.21,
  yw: 0.13,
  zw: 0.08,
  xv: 0.11,
  yv: 0.17,
  zv: 0.06,
  wv: 0.045,
};

/** How far the eye sits along w and along v. Clouds fit a ball of radius 1, so both must stay well above 1. */
export const EYE_W = 2.2;
export const EYE_V = 2.6;

const TURN = Math.PI * 2;

export class Turner {
  readonly angles: Record<Plane, number> = { xw: 0, yw: 0, zw: 0, xv: 0, yv: 0, zv: 0, wv: 0 };
  /** 5 × 5 rotation, row by row. */
  readonly matrix = new Float32Array(25);
  /** True while nothing is turned, so callers can skip the maths. */
  flat = true;

  constructor() {
    this.rebuild();
  }

  /** Advance the turn. Planes the current dimension does not have ease back to rest. */
  update(dt: number, dim: number, drift: boolean): void {
    for (const plane of PLANES) {
      const live = plane.includes('v') ? dim >= 5 : dim >= 4;
      let a = this.angles[plane];
      if (live) {
        if (drift) a += DRIFT[plane] * dt;
      } else if (a !== 0) {
        a -= TURN * Math.round(a / TURN);
        a *= Math.exp(-3.5 * dt);
        if (Math.abs(a) < 1e-4) a = 0;
      }
      this.angles[plane] = a;
    }
    this.rebuild();
  }

  nudge(plane: Plane, by: number): void {
    this.angles[plane] += by;
  }

  private rebuild(): void {
    const m = this.matrix;
    m.fill(0);
    for (let i = 0; i < 5; i++) m[i * 6] = 1;
    let flat = true;
    for (const plane of PLANES) {
      const angle = this.angles[plane];
      if (angle === 0) continue;
      flat = false;
      const [a, b] = AXES[plane];
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      for (let j = 0; j < 5; j++) {
        const ra = m[a * 5 + j];
        const rb = m[b * 5 + j];
        m[a * 5 + j] = c * ra - s * rb;
        m[b * 5 + j] = s * ra + c * rb;
      }
    }
    this.flat = flat;
  }
}

/**
 * Shader source shared by the dots and the box outline.
 * Must stay in step with `shadow` below, which does the same sums for the hover readout.
 */
export const ND_GLSL = /* glsl */ `
uniform float uRot[25];
uniform vec2 uEye;

// The turned fourth coordinate of the last point passed to ndShadow, for depth colouring.
float ndDepth;

// Turn a five-coordinate point, then cast its shadow 5D -> 4D -> 3D.
// Returns the 3D position and, in the fourth slot, how much the shadow grew or shrank.
vec4 ndShadow(vec3 p, vec2 e) {
  float src[5];
  src[0] = p.x; src[1] = p.y; src[2] = p.z; src[3] = e.x; src[4] = e.y;
  float q[5];
  for (int i = 0; i < 5; i++) {
    float sum = 0.0;
    for (int j = 0; j < 5; j++) sum += uRot[i * 5 + j] * src[j];
    q[i] = sum;
  }
  float s5 = uEye.y / max(uEye.y - q[4], 0.25);
  float s4 = uEye.x / max(uEye.x - q[3] * s5, 0.25);
  float k = s5 * s4;
  ndDepth = q[3];
  return vec4(q[0] * k, q[1] * k, q[2] * k, k);
}
`;

/**
 * The same shadow on the CPU, for one point stored at `data[o … o+4]`.
 * Writes x, y, z and the size factor into `out`.
 */
export function shadow(
  data: ArrayLike<number>,
  o: number,
  rot: Float32Array,
  out: Float64Array,
): void {
  const p0 = data[o];
  const p1 = data[o + 1];
  const p2 = data[o + 2];
  const p3 = data[o + 3];
  const p4 = data[o + 4];
  const q0 = rot[0] * p0 + rot[1] * p1 + rot[2] * p2 + rot[3] * p3 + rot[4] * p4;
  const q1 = rot[5] * p0 + rot[6] * p1 + rot[7] * p2 + rot[8] * p3 + rot[9] * p4;
  const q2 = rot[10] * p0 + rot[11] * p1 + rot[12] * p2 + rot[13] * p3 + rot[14] * p4;
  const q3 = rot[15] * p0 + rot[16] * p1 + rot[17] * p2 + rot[18] * p3 + rot[19] * p4;
  const q4 = rot[20] * p0 + rot[21] * p1 + rot[22] * p2 + rot[23] * p3 + rot[24] * p4;
  const s5 = EYE_V / Math.max(EYE_V - q4, 0.25);
  const s4 = EYE_W / Math.max(EYE_W - q3 * s5, 0.25);
  const k = s5 * s4;
  out[0] = q0 * k;
  out[1] = q1 * k;
  out[2] = q2 * k;
  out[3] = k;
}
