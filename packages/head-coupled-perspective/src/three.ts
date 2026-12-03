import {
  HalfFloatType,
  Matrix3,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { offAxisFrustum, type OffAxisFrustum } from './offAxis.ts';
import type { ScreenRect, Vec3 } from './types.ts';

/**
 * Turns a three.js `camera` into an off-axis ("window") camera for an eye at
 * `eye` looking through `rect`. Both are in screen space (metres). The scene
 * is expected in the same units, laid out around the centre of `rect` with
 * the glass at z = 0: z < 0 is behind the screen, z > 0 pops out.
 *
 * Returns the frustum that was applied.
 */
export function applyOffAxis(
  camera: PerspectiveCamera,
  eye: Vec3,
  rect: ScreenRect,
  near = 0.01,
  far = 20,
): OffAxisFrustum {
  const f = offAxisFrustum(eye, rect, near, far);
  applyFrustum(camera, f);
  return f;
}

/** Applies a precomputed frustum to a three.js camera. */
export function applyFrustum(camera: PerspectiveCamera, f: OffAxisFrustum): void {
  camera.position.set(f.position[0], f.position[1], f.position[2]);
  camera.quaternion.identity();
  camera.updateMatrixWorld(true);
  camera.near = f.near;
  camera.far = f.far;
  camera.projectionMatrix.makePerspective(f.left, f.right, f.top, f.bottom, f.near, f.far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

/**
 * How the two eye images are mixed into red/cyan:
 * - `dubois`: least-squares colour matrices by Eric Dubois (2001), the usual
 *   choice: little ghosting, colours roughly kept.
 * - `halfColor`: left eye as grey in red, right eye in full colour in green
 *   and blue. Less rivalry than `color`.
 * - `gray`: both eyes as grey. Most comfortable, no colour.
 * - `color`: plain channel split. Saturated red or blue objects are seen by
 *   one eye only, which causes rivalry.
 */
export type AnaglyphMode = 'dubois' | 'halfColor' | 'gray' | 'color';

// Column-major 3x3 matrices: output rgb = L * left.rgb + R * right.rgb, in linear colour.
const Y = [0.2126, 0.7152, 0.0722];
const ANAGLYPH_MATRICES: Record<AnaglyphMode, [number[], number[]]> = {
  // From Dubois, "A projection method to generate anaglyph stereo images", ICASSP 2001
  // (values as in three.js' AnaglyphEffect).
  dubois: [
    [0.4561, -0.0400822, -0.0152161, 0.500484, -0.0378246, -0.0205971, 0.176381, -0.0157589, -0.00546856],
    [-0.0434706, 0.378476, -0.0721527, -0.0879388, 0.73364, -0.112961, -0.00155529, -0.0184503, 1.2264],
  ],
  halfColor: [
    [Y[0], 0, 0, Y[1], 0, 0, Y[2], 0, 0],
    [0, 0, 0, 0, 1, 0, 0, 0, 1],
  ],
  gray: [
    [Y[0], 0, 0, Y[1], 0, 0, Y[2], 0, 0],
    [0, Y[0], Y[0], 0, Y[1], Y[1], 0, Y[2], Y[2]],
  ],
  color: [
    [1, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 0, 0, 0, 1],
  ],
};

/**
 * Renders a scene as a red/cyan anaglyph with one off-axis projection per
 * eye. Compute the eyes with {@link stereoEyes}. Each eye is rendered into
 * its own render target, then both are mixed with a colour matrix (see
 * {@link AnaglyphMode}). The red filter belongs on the first eye passed to
 * {@link render}; pass the eyes the other way round for cyan/red glasses.
 */
export class AnaglyphRenderer {
  mode: AnaglyphMode;
  private readonly targets: [WebGLRenderTarget, WebGLRenderTarget];
  private readonly material: ShaderMaterial;
  private readonly quad: Mesh;
  private readonly quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly size = new Vector2();

  private readonly renderer: WebGLRenderer;

  constructor(renderer: WebGLRenderer, mode: AnaglyphMode = 'dubois') {
    this.renderer = renderer;
    this.mode = mode;
    const make = () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    this.targets = [make(), make()];
    this.material = new ShaderMaterial({
      uniforms: {
        mapLeft: { value: this.targets[0].texture },
        mapRight: { value: this.targets[1].texture },
        matrixLeft: { value: new Matrix3() },
        matrixRight: { value: new Matrix3() },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D mapLeft;
        uniform sampler2D mapRight;
        uniform mat3 matrixLeft;
        uniform mat3 matrixRight;
        varying vec2 vUv;
        void main() {
          vec3 l = texture2D(mapLeft, vUv).rgb;
          vec3 r = texture2D(mapRight, vUv).rgb;
          gl_FragColor = vec4(clamp(matrixLeft * l + matrixRight * r, 0.0, 1.0), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
  }

  /**
   * Renders `scene` for the two eyes (`[red eye, cyan eye]`, both in screen
   * space) looking through `rect`. `camera` is reused for both passes.
   */
  render(scene: Scene, camera: PerspectiveCamera, eyes: [Vec3, Vec3], rect: ScreenRect, near = 0.01, far = 20): void {
    const renderer = this.renderer;
    renderer.getDrawingBufferSize(this.size);
    const previous = renderer.getRenderTarget();
    for (let i = 0; i < 2; i++) {
      const target = this.targets[i];
      if (target.width !== this.size.x || target.height !== this.size.y) target.setSize(this.size.x, this.size.y);
      applyOffAxis(camera, eyes[i], rect, near, far);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    }
    renderer.setRenderTarget(previous);
    const [l, r] = ANAGLYPH_MATRICES[this.mode];
    this.material.uniforms.matrixLeft.value.fromArray(l);
    this.material.uniforms.matrixRight.value.fromArray(r);
    renderer.render(this.quad, this.quadCamera);
  }

  dispose(): void {
    this.targets.forEach((t) => t.dispose());
    this.material.dispose();
    this.quad.geometry.dispose();
  }
}
