/**
 * Decision 25, batch 5a: the Pipe shoe tab's shoe, as the modeller's pipe-shoe recipe takes it (pipe-shoe-recipe.js).
 * The same plates the calculator checks (shoePlates: the arrangement's, or the shoe's own), its height, its pad and
 * its pipe's outside diameter and its weld leg (the weld feature, batch 5c2), so the 3D shoe is the checked shoe. Reads the case this browser has saved.
 */
import { normalizeShoeCase, shoePlates } from '../shoe/shoe-case.js';
import { storedShoeCase } from '../shoe/shoe-lazy.js';

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/** A shoe case (any shape; normalised here) → { outsideDiameter, plates, height, pad, weldLeg, title }. */
export function modellerShoe(raw) {
  const c = normalizeShoeCase(raw);
  return {
    title: c.title,
    outsideDiameter: num(c.pipe.outsideDiameter),
    plates: shoePlates(c.shoe).map(({ kind, x, y, length, thickness }) => ({ kind, x, y, length, thickness })),
    height: num(c.shoe.height),
    pad: c.pad.on ? { length: num(c.pad.length), width: num(c.pad.width), thickness: num(c.pad.thickness) } : null,
    weldLeg: num(c.shoe.weldLeg),
  };
}

/** The shoe the Pipe shoe tab has now (saved in this browser), for the recipe. */
export const pipeShoeTabShoe = () => modellerShoe(storedShoeCase());
