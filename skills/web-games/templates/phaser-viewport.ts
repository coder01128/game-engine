import type Phaser from 'phaser';

/**
 * w and h are layout units. They equal CSS pixels except on large screens, where the whole
 * interface is scaled up by `k`. `dpr` is canvas pixels per layout unit.
 */
export const view = { w: 360, h: 640, dpr: 1, k: 1 };
export const VIEWPORT = 'viewport-changed';

let cssWidth = view.w;

export function readViewport(): boolean {
  const w = window.innerWidth;
  const h = window.innerHeight;
  // some embeds report 0 before they are shown
  if (!(w > 0 && h > 0)) return false;
  const k = Math.max(1, Math.min(w / 1000, h / 700));
  const density = Math.min(window.devicePixelRatio || 1, 3, 4096 / Math.max(w, h));
  cssWidth = w;
  view.k = k;
  view.w = w / k;
  view.h = h / k;
  view.dpr = density * k;
  return true;
}

export const canvasSize = () => ({ width: Math.round(view.w * view.dpr), height: Math.round(view.h * view.dpr) });

/** CSS pixels per canvas pixel. */
export const canvasZoom = () => cssWidth / canvasSize().width;

export function applyViewport(game: Phaser.Game): void {
  const { width, height } = canvasSize();
  game.scale.resize(width, height);
  game.scale.setZoom(canvasZoom());
  game.events.emit(VIEWPORT);
}
