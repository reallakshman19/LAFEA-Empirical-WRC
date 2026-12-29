/**
 * Decision 25, batch 2b: a pipe shoe through the existing WRC 537 calculator, where WRC 537 fits.
 *
 * The shoe becomes a rectangular attachment on a cylinder: the bounding box of its footprint (the union of its plates,
 * shoe-weld.js), with the pad as the pad. The vertical load pushes the shoe into the pipe (P = +W); the axial stop
 * load is the longitudinal shear Vl and the lateral guide load the circumferential shear Vc; their moments at the pipe
 * are Ml = WL·height and Mc = WC·height. WRC 537 treats the footprint as one stiff block, while a shoe is welded along
 * its plates only, so this is a second opinion next to Kellogg, never a replacement; where WRC 537 refuses (β above
 * 0.5, or γ below 15 with a pad), its own reasons are passed on. Pure: no DOM.
 */
import { DEFAULT_CASE, calculateWrcAttachment } from '../wrc/wrc-calc.js';
import { plateRectangles } from './shoe-weld.js';

/** k of an occasional case here, as it was when the WRC 537 tab took 1.2 too: the pipe is held to B31.3's Sh, not to VIII-2, and the owner's choice of 2026-12-29 was for that tab. */
const SHOE_OCCASIONAL_FACTOR = 1.2;

/** The WRC 537 input for a shoe (lengths mm, loads N and N·m, stresses MPa). */
export function wrcInputForShoe({ pipe, pad = null, plates, height, loads, pressure = 0, allowable = '', loadType = '' }) {
  const rects = plateRectangles(plates);
  const along = Math.max(...rects.map((r) => r.x1)) - Math.min(...rects.map((r) => r.x0));
  const around = Math.max(...rects.map((r) => r.y1)) - Math.min(...rects.map((r) => r.y0));
  const W = Number(loads.W) || 0; const WL = Number(loads.WL) || 0; const WC = Number(loads.WC) || 0;
  return {
    ...DEFAULT_CASE,
    title: 'Pipe shoe',
    shellType: 'CYLINDER',
    shellOutsideDiameter: Number(pipe.outsideDiameter),
    shellThickness: Number(pipe.wall),
    corrosionAllowance: Number(pipe.corrosionAllowance) || 0,
    attachmentType: 'RECTANGULAR',
    attachmentLength: along,
    attachmentWidth: around,
    padLength: pad ? Number(pad.length) : '',
    padWidth: pad ? Number(pad.width) : '',
    padThickness: pad ? Number(pad.thickness) : '',
    cylinderLength: Math.max(3000, 10 * along),
    attachmentStation: Math.max(3000, 10 * along) / 2,
    forceUnit: 'N',
    momentUnit: 'N·m',
    designPressure: Number(pressure) || 0,
    allowableS: allowable,
    occasionalFactor: SHOE_OCCASIONAL_FACTOR,
    padEdgeLimits: 'APP', // the ASME limits at a pad's edge were chosen for the WRC 537 tab only (wrc-load-types.js)
    ...(loadType ? { loadType } : {}),
    loads: { P: W, Vc: WC, Vl: WL, Mc: (WC * Number(height)) / 1000, Ml: (WL * Number(height)) / 1000, Mt: 0 },
  };
}

/** The WRC 537 result for a shoe: { input, result } with result from calculateWrcAttachment (ok, reasons, governing…). */
export function shoeWrcCheck(shoe) {
  const input = wrcInputForShoe(shoe);
  return { input, result: calculateWrcAttachment(input) };
}
