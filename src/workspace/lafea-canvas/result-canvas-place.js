/**
 * Lays the coloured mesh exactly under the drawing. The drawing is an SVG inside another one, which the page scales and centres to the space it has. A frame that
 * is not seen, as large as the drawing, shows where it ended up on the screen; the canvas is given that place and size. (The drawing's own getScreenCTM does not
 * say it: the browser works that out from the outer SVG's height, not from the one the page's styles give.)
 */
const SVG_NS = 'http://www.w3.org/2000/svg';
const FRAME = 'lafea-drawing-frame';

/** Puts the frame into the drawing just made. */
export function frameDrawing(svg, viewport) {
  const drawing = svg.children?.[0];
  if (!drawing) return null;
  const frame = svg.ownerDocument.createElementNS(SVG_NS, 'rect');
  frame.dataset.role = FRAME;
  for (const [name, value] of Object.entries({ x: 0, y: 0, width: viewport.cssWidth, height: viewport.cssHeight, fill: 'none', stroke: 'none', 'pointer-events': 'none', 'aria-hidden': 'true' })) frame.setAttribute(name, String(value));
  drawing.append(frame);
  return frame;
}

/** Returns whether it could: a page without layout, as in the checks, or a view not on the page yet has no place to give. */
export function layResultCanvasUnderDrawing(root, canvas) {
  const at = canvas && root.querySelector?.(`[data-role="${FRAME}"]`)?.getBoundingClientRect?.();
  if (!at || !(at.width > 0) || !(at.height > 0)) return false;
  const box = root.getBoundingClientRect();
  Object.assign(canvas.style, {
    inset: 'auto', left: `${at.left - box.left - root.clientLeft}px`, top: `${at.top - box.top - root.clientTop}px`, width: `${at.width}px`, height: `${at.height}px`,
  });
  return true;
}
