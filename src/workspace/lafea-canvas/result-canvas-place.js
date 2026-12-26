/**
 * Lays the coloured mesh exactly under the drawing. The drawing is an SVG that the page scales and centres to the space it has; the canvas is given the place
 * and size that the drawing's own corners have on the screen. Returns whether it could (a page without layout, as in the checks, has none).
 */
export function layResultCanvasUnderDrawing(root, canvas, viewport) {
  const m = canvas && root.querySelector?.('[data-layer="engineering-overlay"] svg')?.getScreenCTM?.();
  if (!m || !(m.a > 0) || !(m.d > 0)) return false;
  const box = root.getBoundingClientRect();
  Object.assign(canvas.style, {
    inset: 'auto', left: `${m.e - box.left - root.clientLeft}px`, top: `${m.f - box.top - root.clientTop}px`, width: `${m.a * viewport.cssWidth}px`, height: `${m.d * viewport.cssHeight}px`,
  });
  return true;
}
