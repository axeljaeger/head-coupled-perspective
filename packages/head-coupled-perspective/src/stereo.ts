import type { Vec3 } from './types.ts';

/**
 * Splits a tracked eye position into a left and a right eye for stereo
 * rendering. `ipd` is the viewer's interpupillary distance in metres.
 *
 * `tracked` says which point `eye` is: the midpoint between the eyes
 * (default) or one of the eyes, matching {@link ViewerGeometry.eye}. The eyes
 * are assumed to lie on a line parallel to the screen's x axis (no head roll
 * or yaw), which is what a webcam estimate supports reliably.
 *
 * Returns `[left, right]` in screen space; the viewer's left eye has the
 * smaller x.
 */
export function stereoEyes(eye: Vec3, ipd: number, tracked: 'center' | 'left' | 'right' = 'center'): [Vec3, Vec3] {
  const h = ipd / 2;
  const cx = tracked === 'left' ? eye[0] + h : tracked === 'right' ? eye[0] - h : eye[0];
  return [
    [cx - h, eye[1], eye[2]],
    [cx + h, eye[1], eye[2]],
  ];
}
