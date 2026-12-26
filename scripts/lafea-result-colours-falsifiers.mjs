/** Falsifiers for scripts/lafea-result-colours-check.mjs: each break must fail the check. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const NAMES = 'src/lafea-app/three-namespace.js'; const SCALE = 'src/workspace/lafea-canvas/result-colour-scale.js'; const VIEW = 'src/workspace/lafea-hybrid-result-viewport.js';
const one = (name, file, find, replace) => ({ name, covers: ['LAFEA-RESULT-COLOURS'], mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/lafea-result-colours-check.mjs';
export const FALSIFIERS = [
  one('the picker\'s part of three.js is left out', NAMES, 'Object.freeze({\n  BufferAttribute, BufferGeometry, Camera, DoubleSide, Mesh, MeshBasicMaterial, OrthographicCamera, Raycaster,', 'Object.freeze({\n  BufferAttribute, BufferGeometry, Camera, DoubleSide, Mesh, MeshBasicMaterial, OrthographicCamera,'),
  one('the scale runs the other way', SCALE, 'css(flat ? 0.5 : i / STOPS, field.colorMapId)', 'css(flat ? 0.5 : 1 - i / STOPS, field.colorMapId)'),
  one('the scale\'s numbers start at zero', SCALE, 'text(minimum + share * (maximum - minimum))', 'text(share * minimum)'),
  one('a second scale after a selection', SCALE, '?.remove();', ';'),
  one('no scale is drawn', VIEW, 'renderResultColourScale(root, model.resultRequest.renderPacket.field);', ''),
  one('the canvas keeps its own size', 'src/workspace/lafea-canvas/result-canvas-place.js', 'width: `${at.width}px`', 'width: `${canvas.width}px`'),
  one('the drawing has no frame', VIEW, '        frameDrawing(target, viewport);\n', ''),
  one('the mesh lines are beside the drawing', 'src/workspace/lafea-canvas/retained-mesh-overlay.js', "svg?.querySelector?.('svg') ?? svg", 'svg'),
  one('the SVG around the drawing has no height', 'src/workspace/lafea-canvas/hybrid-viewport.js', "  svg.style.height = '100%';\n", ''),
  one('no WebGL stops the workbench', VIEW, "            if (typeof error?.code === 'string') throw error;\n            return false;", '            throw error;'),
  one('a source of several elements is not shown', 'src/workspace/lafea-qualified-result-display-producer.js', '  if (elements.length === 1) return', '  if (elements.length > 1) return null;\n  if (elements.length === 1) return'),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
