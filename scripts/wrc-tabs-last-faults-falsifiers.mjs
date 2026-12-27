/** Falsifiers for scripts/wrc-tabs-last-faults-check.mjs (docs/TABS-2-TO-7-REVIEW.md, section 3): each break must fail the check. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const one = (name, file, find, replace) => ({ name, covers: ['WRC-TABS-LAST-FAULTS'], mutations: [{ file: `src/app/${file}`, find, replace }] });

export const CHECK = 'scripts/wrc-tabs-last-faults-check.mjs';
export const FALSIFIERS = [
  one('the plan is drawn with a blank size', 'shoe/shoe-plan.js', 'if (!planDrawable(plates)) return', 'if (!plates.length) return'),
  one('a blank place is not looked at', 'shoe/shoe-plan.js', "['x', 'y', 'length', 'thickness'].every(", "['length', 'thickness'].every("),
  one('a blank thickness is not looked at', 'shoe/shoe-plan.js', "['x', 'y', 'length', 'thickness'].every(", "['x', 'y', 'length'].every("),
  one('the plan is never drawn', 'shoe/shoe-plan.js', 'if (!planDrawable(plates)) return', 'if (planDrawable(plates)) return'),
  one('the section is drawn with a blank pad', 'joint/joint-view.js', ' && leg > 0 && padThickness >= 0', ' && leg > 0'),
  one('a section without a pad is not drawn', 'joint/joint-view.js', ' && leg > 0 && padThickness >= 0', ' && leg > 0 && padThickness > 0'),
  one('the converted number is shown whole', 'ui-kit/field-view.js', 'if (figures.length <= 12) return v;', 'return v;'),
  one('a typed number is rounded', 'ui-kit/field-view.js', 'if (figures.length <= 12) return v;', 'if (figures.length <= 5) return v;'),
  one('a large number loses its whole part', 'ui-kit/field-view.js', 'Math.max(5, String(Math.trunc(Math.abs(v))).length + 2)', '5'),
  one('the boxes stay with a material table', 'extpressure/ug28-case.js', 'export const usesTypedB = (c) => !MATERIAL_CHARTS[c.ug28?.chart];', 'export const usesTypedB = (c) => c.ug28 !== null;'),
  one('the boxes go before anything is chosen', 'extpressure/ug28-case.js', 'export const usesTypedB = (c) => !MATERIAL_CHARTS[c.ug28?.chart];', "export const usesTypedB = (c) => c.ug28?.chart === 'typed';"),
  one('no warning for a wall in metres', 'barepipe/barepipe-case.js', "hand.ok ? thinWallWarning(2 * num(c.pipe.outsideRadius), c.pipe.wall) : ''", "''"),
  one('the radius is taken for the diameter', 'barepipe/barepipe-case.js', 'thinWallWarning(2 * num(c.pipe.outsideRadius)', 'thinWallWarning(num(c.pipe.outsideRadius)'),
  one('a real thin pipe is warned about', 'ui-kit/possible-size.js', 'THIN_WALL_RATIO = 1000', 'THIN_WALL_RATIO = 150'),
  one('a small pipe\'s wall in metres is missed', 'ui-kit/possible-size.js', 'THIN_WALL_RATIO = 1000', 'THIN_WALL_RATIO = 9000'),
  one('the record leaves the warning out', 'barepipe/barepipe-record.js', "${run.warning ? ` <strong", "${!run ? ` <strong"),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
