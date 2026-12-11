import * as THREE from 'three';
import { EYE_V, EYE_W, ND_GLSL } from './nd';

const VERTEX = /* glsl */ `
attribute vec2 ext;
uniform float uHalf[5];
${ND_GLSL}

void main() {
  vec3 p = vec3(position.x * uHalf[0], position.y * uHalf[1], position.z * uHalf[2]);
  vec2 e = vec2(ext.x * uHalf[3], ext.y * uHalf[4]);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(ndShadow(p, e).xyz, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uLine;
uniform vec3 uGround;
uniform float uShow;

void main() {
  gl_FragColor = vec4(mix(uGround, uLine, uShow), 1.0);
}
`;

/**
 * The edges of the box the numbers sit in: a square, a cube, a tesseract or a
 * five-cube, depending on how many of its five sides have any length.
 *
 * It is always the same 80 edges of a five-cube. With a side of length zero,
 * edges fold onto each other, so the lines are drawn opaque: stacked copies
 * then look exactly like one.
 */
export class Frame {
  readonly lines: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly half = new Float32Array(5);
  private readonly from = new Float32Array(5);
  private readonly to = new Float32Array(5);
  private showFrom = 0;
  private showTo = 0;

  constructor(rot: Float32Array, line: THREE.Color, ground: THREE.Color) {
    const corners: number[] = [];
    const extras: number[] = [];
    const push = (corner: number) => {
      const sign = (bit: number) => (corner & (1 << bit) ? 1 : -1);
      corners.push(sign(0), sign(1), sign(2));
      extras.push(sign(3), sign(4));
    };
    for (let corner = 0; corner < 32; corner++) {
      for (let bit = 0; bit < 5; bit++) {
        if (corner & (1 << bit)) continue;
        push(corner);
        push(corner | (1 << bit));
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    geometry.setAttribute('ext', new THREE.Float32BufferAttribute(extras, 2));

    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
      uniforms: {
        uHalf: { value: this.half },
        uRot: { value: rot },
        uEye: { value: new THREE.Vector2(EYE_W, EYE_V) },
        uLine: { value: line },
        uGround: { value: ground },
        uShow: { value: 0 },
      },
    });
    this.lines = new THREE.LineSegments(geometry, material);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = -1;
    this.lines.visible = false;
  }

  /** Aim for a box with these half-sizes, or pass null to fade the outline away. */
  setTarget(half: ArrayLike<number> | null): void {
    this.from.set(this.half);
    this.showFrom = this.lines.material.uniforms.uShow.value as number;
    if (half) this.to.set(half);
    else this.to.set(this.half);
    this.showTo = half ? 1 : 0;
  }

  /** `eased` runs 0 to 1 over the morph. */
  update(eased: number): void {
    for (let k = 0; k < 5; k++) this.half[k] = this.from[k] + (this.to[k] - this.from[k]) * eased;
    const show = this.showFrom + (this.showTo - this.showFrom) * eased;
    this.lines.material.uniforms.uShow.value = show;
    this.lines.visible = show > 0.01;
  }
}
