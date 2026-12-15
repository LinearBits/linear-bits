import type { ComponentType } from 'react';

const canvasViews = new WeakSet<object>();

export function markAlgorithmCanvasView<T extends ComponentType<any>>(View: T): T {
  canvasViews.add(View);
  return View;
}

export function isAlgorithmCanvasView(View: ComponentType<any>): boolean {
  return canvasViews.has(View);
}
