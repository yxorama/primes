import * as THREE from 'three';
import { NO_ROW } from '../rows';
import { EYE_V, EYE_W, ND_GLSL, shadow } from './nd';

/** How much later the last number starts moving than the first, as a share of the morph. */
const STAGGER = 0.6;

/**
 * Shader source shared by the dots and the lines: where a number is right now
 * and what colour its depth gives it. Both are drawn from the same buffers, so
 * a line's ends always sit exactly on its two dots, mid-flight included.
 */
const PLACED_GLSL = /* glsl */ `
attribute vec2 extA;
attribute vec3 posB;
attribute vec2 extB;

uniform float uMorph;
uniform float uStagger;
uniform float uCount;
uniform float uTint;
uniform vec3 uPrime;
uniform vec3 uNear;
uniform vec3 uFar;
uniform vec3 uOther;

${ND_GLSL}

// Part-way from the old arrangement to the new one, then turned and cast down to 3D.
// Small numbers set off first, so a change of arrangement sweeps along the number line.
vec4 placed() {
  float t = clamp(uMorph * (1.0 + uStagger) - (float(gl_VertexID) / uCount) * uStagger, 0.0, 1.0);
  t = t * t * (3.0 - 2.0 * t);
  return ndShadow(mix(position, posB, t), mix(extA, extB, t));
}

// Depth in the hidden fourth direction: warm when near, cool when far.
vec3 lit() {
  float d = clamp(ndDepth * uTint, -1.0, 1.0);
  return d > 0.0 ? mix(uPrime, uNear, d) : mix(uPrime, uFar, -d);
}
`;

const DOT_VERTEX = /* glsl */ `
attribute float kind;
attribute float rank;

uniform float uSize;
uniform float uPxScale;
uniform float uMinPx;
uniform float uOthers;
uniform float uShow;
uniform float uShrink;
uniform float uRows;
uniform float uRowDim;

varying vec3 vColor;
varying float vAlpha;

${PLACED_GLSL}

void main() {
  vec4 nd = placed();
  vec4 mv = modelViewMatrix * vec4(nd.xyz, 1.0);
  gl_Position = projectionMatrix * mv;

  float isPrime = step(0.5, kind);
  float px = uSize * nd.w * uPxScale / max(-mv.z, 0.001) * mix(0.75, 1.0, isPrime);
  // While lines show, big dots step back to let them be seen. Small dots stay
  // as they are: they hide nothing, and shrinking would only dim them.
  px = max(px * uShrink, min(px, uMinPx * 2.0));

  // A dot smaller than a pixel is drawn one pixel wide and dimmed instead, so it never flickers.
  float shrink = min(px / uMinPx, 1.0);
  gl_PointSize = max(px, uMinPx);
  vAlpha = mix(uOthers, 1.0, isPrime) * shrink * shrink * uShow;
  // While the richest rows are picked out, everything not on one of them steps back.
  float offRow = step(uRows, rank + 0.5);
  vAlpha *= 1.0 - uRowDim * offRow * mix(0.5, 0.6, isPrime);
  vColor = mix(uOther, lit(), isPrime);

  if (vAlpha < 0.003) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const DOT_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r = length(c);
  if (r > 1.0) discard;
  gl_FragColor = vec4(vColor, vAlpha * (1.0 - smoothstep(0.55, 1.0, r)));
}
`;

const LINE_VERTEX = /* glsl */ `
uniform float uPlain;
varying vec3 vColor;

${PLACED_GLSL}

void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(placed().xyz, 1.0);
  // Lines between primes take the primes' colour; the line through every number, the others'.
  vColor = mix(lit(), uOther, uPlain);
}
`;

const LINE_FRAGMENT = /* glsl */ `
uniform float uLineAlpha;
varying vec3 vColor;

void main() {
  gl_FragColor = vec4(vColor, uLineAlpha);
}
`;

export interface View {
  /** Camera projection × view, column by column as three.js stores it. */
  viewProjection: ArrayLike<number>;
  rot: Float32Array;
  flat: boolean;
  width: number;
  height: number;
}

/**
 * Every number as a dot, and lines between chosen pairs of them. One draw call
 * each; all movement happens on the graphics card.
 */
export class Cloud {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly lines: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  count = 0;
  /** Progress of the current morph, 0 to 1. */
  progress = 1;

  private from = new Float32Array(0);
  private to = new Float32Array(0);
  private kind: Uint8Array = new Uint8Array(0);
  private rank = new Uint16Array(0);
  private links = new Uint32Array(0);
  private bufferFrom: THREE.InterleavedBuffer | null = null;
  private bufferTo: THREE.InterleavedBuffer | null = null;
  private readonly scratch = new Float64Array(4);

  constructor(rot: Float32Array) {
    // The same uniform objects go to both materials, so one write moves dots and lines together.
    const shared = {
      uMorph: { value: 1 },
      uStagger: { value: STAGGER },
      uCount: { value: 1 },
      uTint: { value: 1.6 },
      uRot: { value: rot },
      uEye: { value: new THREE.Vector2(EYE_W, EYE_V) },
      uPrime: { value: new THREE.Color() },
      uNear: { value: new THREE.Color() },
      uFar: { value: new THREE.Color() },
      uOther: { value: new THREE.Color() },
    };
    const glow = {
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    };

    this.points = new THREE.Points(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        ...glow,
        vertexShader: DOT_VERTEX,
        fragmentShader: DOT_FRAGMENT,
        uniforms: {
          ...shared,
          uSize: { value: 0.01 },
          uPxScale: { value: 1 },
          uMinPx: { value: 1.5 },
          uOthers: { value: 0.1 },
          uShow: { value: 1 },
          uShrink: { value: 1 },
          uRows: { value: 0 },
          uRowDim: { value: 0 },
        },
      }),
    );
    this.points.frustumCulled = false;

    this.lines = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        ...glow,
        vertexShader: LINE_VERTEX,
        fragmentShader: LINE_FRAGMENT,
        uniforms: { ...shared, uLineAlpha: { value: 0 }, uPlain: { value: 0 } },
      }),
    );
    this.lines.frustumCulled = false;
    this.lines.visible = false;
  }

  get uniforms(): THREE.ShaderMaterial['uniforms'] {
    return this.points.material.uniforms;
  }

  /** How many lines `setLinks` can take. */
  get linkLimit(): number {
    return this.links.length / 2;
  }

  /** Start over with a different set of numbers. `flags[n]` is 1 when n is prime. */
  reset(flags: Uint8Array, positions: Float32Array): void {
    this.count = flags.length;
    this.kind = flags;
    this.rank = new Uint16Array(this.count).fill(NO_ROW);
    this.from = positions.slice();
    this.to = positions.slice();
    // Room for one line per number: enough for the line through all of them.
    this.links = new Uint32Array(Math.max(16, this.count) * 2);
    this.progress = 1;

    this.points.geometry.dispose();
    this.lines.geometry.dispose();
    this.bufferFrom = new THREE.InterleavedBuffer(this.from, 5).setUsage(THREE.DynamicDrawUsage);
    this.bufferTo = new THREE.InterleavedBuffer(this.to, 5).setUsage(THREE.DynamicDrawUsage);
    const where = {
      position: new THREE.InterleavedBufferAttribute(this.bufferFrom, 3, 0),
      extA: new THREE.InterleavedBufferAttribute(this.bufferFrom, 2, 3),
      posB: new THREE.InterleavedBufferAttribute(this.bufferTo, 3, 0),
      extB: new THREE.InterleavedBufferAttribute(this.bufferTo, 2, 3),
    };

    const dots = new THREE.BufferGeometry();
    const lines = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(where)) {
      dots.setAttribute(name, attribute);
      lines.setAttribute(name, attribute);
    }
    dots.setAttribute('kind', new THREE.BufferAttribute(this.kind, 1));
    dots.setAttribute('rank', new THREE.BufferAttribute(this.rank, 1).setUsage(THREE.DynamicDrawUsage));
    dots.setDrawRange(0, this.count);
    lines.setIndex(new THREE.BufferAttribute(this.links, 1).setUsage(THREE.DynamicDrawUsage));
    lines.setDrawRange(0, 0);

    this.points.geometry = dots;
    this.lines.geometry = lines;
    this.uniforms.uCount.value = Math.max(1, this.count);
  }

  /**
   * Join these pairs of numbers with lines: [a0, b0, a1, b1, …]. Null or empty
   * clears them. `plain` draws them in the colour of the non-primes.
   */
  setLinks(pairs: Uint32Array | null, plain = false): void {
    this.lines.material.uniforms.uPlain.value = plain ? 1 : 0;
    const length = pairs ? Math.min(pairs.length, this.links.length) : 0;
    if (pairs && length > 0) {
      this.links.set(length === pairs.length ? pairs : pairs.subarray(0, length));
      this.lines.geometry.index!.needsUpdate = true;
    }
    this.lines.geometry.setDrawRange(0, length);
  }

  /**
   * Tell every dot the best row it is on (see `ranksOf`), or null for none.
   * `uRows` then says how many rows are picked out, and `uRowDim` how far the rest step back.
   */
  setRanks(rank: Uint16Array | null): void {
    if (rank) this.rank.set(rank);
    else this.rank.fill(NO_ROW);
    this.points.geometry.getAttribute('rank').needsUpdate = true;
  }

  /** The best row number i is on, or NO_ROW. */
  rankOf(i: number): number {
    return this.rank[i];
  }

  /** How strongly the dots show, 0 to 1. At 0 they are not drawn at all. */
  set dotAlpha(alpha: number) {
    this.uniforms.uShow.value = alpha;
    this.points.visible = alpha > 0.004;
  }

  /** How bright the lines are, 0 to 1. At 0 they are not drawn at all. */
  set lineAlpha(alpha: number) {
    this.lines.material.uniforms.uLineAlpha.value = alpha;
    this.lines.visible = alpha > 0.004;
  }

  /** Fly every dot from where it is now to `positions`. Safe to call mid-flight. */
  morphTo(positions: Float32Array): void {
    this.settle();
    this.to.set(positions);
    this.progress = 0;
    this.bufferFrom!.needsUpdate = true;
    this.bufferTo!.needsUpdate = true;
  }

  /** Jump straight to `positions`, for scrubbing a slider. */
  snapTo(positions: Float32Array): void {
    this.to.set(positions);
    this.progress = 1;
    this.bufferTo!.needsUpdate = true;
  }

  /** Call once a frame, after changing `progress`. */
  sync(): void {
    this.uniforms.uMorph.value = this.progress;
  }

  /** How far along its own flight dot i is. Mirrors `placed()` in the shader. */
  private flight(i: number): number {
    const t = Math.min(
      1,
      Math.max(0, this.progress * (1 + STAGGER) - (i / Math.max(1, this.count)) * STAGGER),
    );
    return t * t * (3 - 2 * t);
  }

  /** Make the dots' current positions the starting point of the next morph. */
  private settle(): void {
    if (this.progress >= 1) {
      this.from.set(this.to);
      return;
    }
    const { from, to } = this;
    for (let i = 0, o = 0; i < this.count; i++) {
      const t = this.flight(i);
      for (let k = 0; k < 5; k++, o++) from[o] += (to[o] - from[o]) * t;
    }
  }

  /**
   * The number under the pointer, or -1. Primes win over other numbers unless
   * the other number is much closer. Only meaningful once a morph has finished.
   */
  pick(view: View, x: number, y: number, reach: number, others: boolean): number {
    const { to, kind, scratch } = this;
    const e = view.viewProjection;
    const halfW = view.width / 2;
    const halfH = view.height / 2;
    let best = -1;
    let bestScore = reach * reach;
    for (let i = 0, o = 0; i < this.count; i++, o += 5) {
      const prime = kind[i] === 1;
      if (!prime && !others) continue;
      let px: number;
      let py: number;
      let pz: number;
      if (view.flat) {
        px = to[o];
        py = to[o + 1];
        pz = to[o + 2];
      } else {
        shadow(to, o, view.rot, scratch);
        px = scratch[0];
        py = scratch[1];
        pz = scratch[2];
      }
      const cw = e[3] * px + e[7] * py + e[11] * pz + e[15];
      if (cw <= 0) continue;
      const dx = (1 + (e[0] * px + e[4] * py + e[8] * pz + e[12]) / cw) * halfW - x;
      if (dx > reach || dx < -reach) continue;
      const dy = (1 - (e[1] * px + e[5] * py + e[9] * pz + e[13]) / cw) * halfH - y;
      const score = (dx * dx + dy * dy) * (prime ? 1 : 4);
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  }

  /** Where number i is on screen right now, in CSS pixels, or null when it is behind the camera. */
  screenOf(view: View, i: number): { x: number; y: number } | null {
    const { scratch } = this;
    shadow(this.to, i * 5, view.rot, scratch);
    const e = view.viewProjection;
    const cw = e[3] * scratch[0] + e[7] * scratch[1] + e[11] * scratch[2] + e[15];
    if (cw <= 0) return null;
    return {
      x: (1 + (e[0] * scratch[0] + e[4] * scratch[1] + e[8] * scratch[2] + e[12]) / cw) * (view.width / 2),
      y: (1 - (e[1] * scratch[0] + e[5] * scratch[1] + e[9] * scratch[2] + e[13]) / cw) * (view.height / 2),
    };
  }
}
