/**
 * Private helpers for W7-nu-b (nu.cevns, nu.dbd-spectrum as 3D figures). Not a scene. No window/document access at module top level.
 *   createOverlay : a 2D canvas laid over the 3D view, for the small plots (insets) and their labels.
 *   viewRegion    : puts the 3D picture into a sub-rectangle of the panel (the rest is left to the insets) by a camera view offset,
 *                   with a smooth move between regions.
 *   poisson       : Poisson sample (normal approximation above 30).
 */
import type { PerspectiveCamera } from 'three';
import type { SceneContext } from '../shared/types';
import { gaussian } from '../shared/canvas2d';
import { dprCap } from '../../lib/device';

export interface Overlay {
  readonly canvas: HTMLCanvasElement;
  readonly g: CanvasRenderingContext2D;
  /** Size to the panel, clear, and set the CSS-pixel transform. */
  begin(w: number, h: number): void;
  dispose(): void;
}

export function createOverlay(ctx: SceneContext): Overlay {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
  ctx.container.appendChild(canvas);
  const g = canvas.getContext('2d')!;
  return {
    canvas,
    g,
    begin(w, h) {
      const dpr = dprCap();
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    },
    dispose() {
      canvas.remove();
    },
  };
}

/** Where the 3D picture sits in the panel: centre (px) and scale (1 = the whole panel). */
export interface Region {
  cx: number;
  cy: number;
  k: number;
}

/** Render the camera's normal picture shrunk by k and centred at (cx, cy) of a w x h panel. */
export function viewRegion(cam: PerspectiveCamera, w: number, h: number, r: Region) {
  if (Math.abs(r.k - 1) < 1e-3 && Math.abs(r.cx - w / 2) < 0.5 && Math.abs(r.cy - h / 2) < 0.5) {
    cam.clearViewOffset();
  } else {
    cam.setViewOffset(w * r.k, h * r.k, (w * r.k) / 2 - r.cx, (h * r.k) / 2 - r.cy, w, h);
  }
  cam.updateProjectionMatrix();
}

export function poisson(rnd: () => number, mean: number): number {
  if (mean <= 0) return 0;
  if (mean > 30) return Math.max(0, Math.round(mean + Math.sqrt(mean) * gaussian(rnd)));
  const l = Math.exp(-mean);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rnd();
  } while (p > l);
  return k - 1;
}
