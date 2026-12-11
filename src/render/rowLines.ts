import * as THREE from 'three';
import type { Row } from '../rows';
import type { View } from './cloud';
import { ND_GLSL, shadow } from './nd';

/** The most pieces of line drawn at once. A straight row is one piece; a bent one has a piece per dot. */
const MAX_PIECES = 250_000;
/** Numbers stored per piece: both ends (five coordinates each), brightness, and which row it belongs to. */
const FLOATS = 12;

const VERTEX = /* glsl */ `
attribute vec3 a;
attribute vec2 aExt;
attribute vec3 b;
attribute vec2 bExt;
attribute float weight;
attribute float row;

uniform vec2 uViewport;
uniform float uWidth;
uniform float uHot;
uniform float uTint;
uniform vec3 uPrime;
uniform vec3 uNear;
uniform vec3 uFar;

varying vec3 vColor;
varying float vSide;
varying float vWeight;

${ND_GLSL}

// Each piece of line is a thin rectangle facing the screen. position.x says
// which end of the piece this corner is at, position.y which side of the line.
void main() {
  bool atB = position.x > 0.5;
  // The far end first, so the depth colouring is left holding this end's depth.
  vec4 other = ndShadow(atB ? a : b, atB ? aExt : bExt);
  vec4 here = ndShadow(atB ? b : a, atB ? bExt : aExt);
  float depth = clamp(ndDepth * uTint, -1.0, 1.0);
  vColor = depth > 0.0 ? mix(uPrime, uNear, depth) : mix(uPrime, uFar, -depth);

  vec4 viewHere = modelViewMatrix * vec4(here.xyz, 1.0);
  vec4 viewOther = modelViewMatrix * vec4(other.xyz, 1.0);
  // Cut the piece off where it passes behind the eye, or it would fold back across the screen.
  const float front = -0.006;
  if (viewHere.z > front && viewOther.z > front) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  if (viewHere.z > front) viewHere = mix(viewOther, viewHere, (front - viewOther.z) / (viewHere.z - viewOther.z));
  else if (viewOther.z > front) viewOther = mix(viewHere, viewOther, (front - viewHere.z) / (viewOther.z - viewHere.z));

  vec4 clipHere = projectionMatrix * viewHere;
  vec4 clipOther = projectionMatrix * viewOther;
  vec2 along = (clipOther.xy / clipOther.w - clipHere.xy / clipHere.w) * uViewport;
  float reach = length(along);
  vec2 heading = reach > 1e-4 ? along / reach : vec2(1.0, 0.0);
  if (atB) heading = -heading;
  vec2 across = vec2(-heading.y, heading.x);

  float hot = 1.0 - step(0.5, abs(row - uHot));
  float width = uWidth * mix(1.0, 2.0, hot);
  clipHere.xy += across * position.y * (width / uViewport) * clipHere.w;
  gl_Position = clipHere;
  vSide = position.y;
  vWeight = mix(weight, 1.6, hot);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uAlpha;
varying vec3 vColor;
varying float vSide;
varying float vWeight;

void main() {
  // Soft at the edges, so a line glows instead of looking cut out.
  float soft = 1.0 - smoothstep(0.35, 1.0, abs(vSide));
  gl_FragColor = vec4(vColor, uAlpha * vWeight * soft);
}
`;

type Uniforms = THREE.ShaderMaterial['uniforms'];

/**
 * The rows richest in primes, drawn as glowing lines a few pixels wide.
 *
 * They belong to one arrangement and are only shown once the dots have
 * landed, so unlike the dots they hold a single set of positions and do not morph.
 */
export class RowLines {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** How many rows are loaded and can be shown. */
  count = 0;

  private readonly data = new Float32Array(MAX_PIECES * FLOATS);
  private readonly buffer: THREE.InstancedInterleavedBuffer;
  /** Pieces, and length of line weighted by brightness, used by the first n rows. */
  private pieces = new Uint32Array(1);
  private ink = new Float32Array(1);
  private readonly scratch = new Float64Array(4);

  /** `shared` are the dots' uniforms: the same turn through 4D and 5D, the same colours. */
  constructor(shared: Uniforms) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0]), 3),
    );
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, FLOATS, 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('a', new THREE.InterleavedBufferAttribute(this.buffer, 3, 0));
    geometry.setAttribute('aExt', new THREE.InterleavedBufferAttribute(this.buffer, 2, 3));
    geometry.setAttribute('b', new THREE.InterleavedBufferAttribute(this.buffer, 3, 5));
    geometry.setAttribute('bExt', new THREE.InterleavedBufferAttribute(this.buffer, 2, 8));
    geometry.setAttribute('weight', new THREE.InterleavedBufferAttribute(this.buffer, 1, 10));
    geometry.setAttribute('row', new THREE.InterleavedBufferAttribute(this.buffer, 1, 11));
    geometry.instanceCount = 0;

    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uRot: shared.uRot,
          uEye: shared.uEye,
          uTint: shared.uTint,
          uPrime: shared.uPrime,
          uNear: shared.uNear,
          uFar: shared.uFar,
          uViewport: { value: new THREE.Vector2(1, 1) },
          uWidth: { value: 2 },
          uHot: { value: -1 },
          uAlpha: { value: 0 },
        },
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /**
   * Load rows, best first. `positions` holds five coordinates per number.
   * `bent` rows are drawn dot to dot because they curve with the arrangement;
   * straight ones as a single piece from end to end.
   */
  set(rows: Row[], positions: Float32Array, bent: boolean): void {
    const { data } = this;
    const best = rows.length > 0 ? rows[0].score : 1;
    this.pieces = new Uint32Array(rows.length + 1);
    this.ink = new Float32Array(rows.length + 1);
    let used = 0;
    let ink = 0;
    let loaded = 0;
    for (const row of rows) {
      const { numbers } = row;
      const stride = bent ? 1 : numbers.length - 1;
      const needs = Math.ceil((numbers.length - 1) / stride);
      if (used + needs > MAX_PIECES) break;
      // Brighter the further above chance.
      const weight = Math.min(1, Math.max(0.4, Math.sqrt(row.score / best)));
      for (let k = 0; k + stride < numbers.length; k += stride) {
        const from = numbers[k] * 5;
        const to = numbers[k + stride] * 5;
        const o = used * FLOATS;
        let length = 0;
        for (let c = 0; c < 5; c++) {
          data[o + c] = positions[from + c];
          data[o + 5 + c] = positions[to + c];
          length += (positions[to + c] - positions[from + c]) ** 2;
        }
        data[o + 10] = weight;
        data[o + 11] = loaded;
        ink += Math.sqrt(length) * weight;
        used++;
      }
      loaded++;
      this.pieces[loaded] = used;
      this.ink[loaded] = ink;
    }
    this.count = loaded;
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, used * FLOATS);
    this.buffer.needsUpdate = true;
    this.mesh.geometry.instanceCount = 0;
    this.hot = -1;
  }

  /** Show the best `rows` rows. Returns how much line that is, for choosing a brightness. */
  show(rows: number): number {
    const n = Math.max(0, Math.min(rows, this.count));
    this.mesh.geometry.instanceCount = this.pieces[n];
    return this.ink[n];
  }

  /** Where the end of a piece stored at `data[o … o+4]` is on screen, in CSS pixels. False when behind the eye. */
  private project(view: View, o: number, out: { x: number; y: number }): boolean {
    const { scratch } = this;
    shadow(this.data, o, view.rot, scratch);
    const e = view.viewProjection;
    const cw = e[3] * scratch[0] + e[7] * scratch[1] + e[11] * scratch[2] + e[15];
    if (cw <= 0) return false;
    out.x = (1 + (e[0] * scratch[0] + e[4] * scratch[1] + e[8] * scratch[2] + e[12]) / cw) * (view.width / 2);
    out.y = (1 - (e[1] * scratch[0] + e[5] * scratch[1] + e[9] * scratch[2] + e[13]) / cw) * (view.height / 2);
    return true;
  }

  /** The row passing within `reach` pixels of the pointer, among the best `rows`; -1 for none. */
  pick(view: View, x: number, y: number, reach: number, rows: number): number {
    const pieces = this.pieces[Math.max(0, Math.min(rows, this.count))];
    const a = { x: 0, y: 0 };
    const b = { x: 0, y: 0 };
    let best = -1;
    let nearest = reach * reach;
    for (let i = 0, o = 0; i < pieces; i++, o += FLOATS) {
      if (!this.project(view, o, a) || !this.project(view, o + 5, b)) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = dx * dx + dy * dy;
      const t = length > 0 ? Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / length)) : 0;
      const d = (a.x + dx * t - x) ** 2 + (a.y + dy * t - y) ** 2;
      // Rows come best first, so of two that cross under the pointer the richer one wins.
      if (d < nearest) {
        nearest = d;
        best = this.data[o + 11];
      }
    }
    return best;
  }

  /** How bright the lines are, 0 to 1. At 0 they are not drawn at all. */
  set alpha(alpha: number) {
    this.mesh.material.uniforms.uAlpha.value = alpha;
    this.mesh.visible = alpha > 0.004 && this.mesh.geometry.instanceCount > 0;
  }

  /** The row under the pointer, drawn wider and brighter; -1 for none. */
  set hot(row: number) {
    this.mesh.material.uniforms.uHot.value = row;
  }

  /** Size of the drawing surface and width of a line, both in device pixels. */
  resize(width: number, height: number, line: number): void {
    this.mesh.material.uniforms.uViewport.value.set(width, height);
    this.mesh.material.uniforms.uWidth.value = line;
  }
}
