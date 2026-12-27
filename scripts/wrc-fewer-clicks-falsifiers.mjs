/** Falsifiers for scripts/wrc-fewer-clicks-check.mjs (docs/TABS-2-TO-7-REVIEW.md): each break must fail the check. */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const one = (name, file, find, replace) => ({ name, covers: ['WRC-FEWER-CLICKS'], mutations: [{ file: `src/${file}`, find, replace }] });

export const CHECK = 'scripts/wrc-fewer-clicks-check.mjs';
export const FALSIFIERS = [
  one('the number wins over STD', 'data/engineering-db.js', '[...names.filter((n) => WEIGHTS.includes(n)), ...names.filter((n) => n && !WEIGHTS.includes(n))]', '[...names].filter(Boolean)'),
  one('a wall without a name is matched to another without one', 'data/engineering-db.js', '...names.filter((n) => n && !WEIGHTS.includes(n))', '...names.filter((n) => !WEIGHTS.includes(n))'),
  one('no word that Sch 40 is another wall', 'data/pipe-choice.js', 'scheduleTwinNote(pipe.nps, pipe.schedule)', "''"),
  one('the wall is left blank beside the kept schedule', 'data/pipe-choice.js', "(changed === 'schedule' || changed === 'nps')) pipe.wall", "changed === 'schedule') pipe.wall"),
  one('a typed wall is replaced by the new size\'s', 'data/pipe-choice.js', 'schedule: own ? scheduleInSize(', 'schedule: !isBlank(before.pipe.schedule) ? scheduleInSize('),
  one('the example\'s schedule is carried', 'data/pipe-choice.js', '(!start || (was.nps === start.nps && was.schedule === start.schedule))', '!start'),
  one('the WRC 537 tab carries it too', 'data/pipe-choice.js', "changed === 'nps' && (!start || (was.nps", "changed === 'nps' && (start && (was.nps"),
  ...[['branch/branch-case.js', 'BRANCH'], ['trunnion/trunnion-case.js', 'TRUNNION'], ['shoe/shoe-inputs.js', 'SHOE']].map(([file, name]) => one(`${file} does not keep the schedule`, `app/${file}`, `PIPES, TEMPERATURE, DEFAULT_${name}_CASE)`, 'PIPES, TEMPERATURE)')),
  one('the branch always takes the run\'s material', 'app/branch/branch-case.js', 'includes(path) && branchFollowsRun(before))', 'includes(path))'),
  one('the branch follows by its grade alone', 'app/branch/branch-case.js', 'MATERIAL_KEYS.every(', "['grade'].every("),
  one('the branch does not follow how the run is made', 'app/branch/branch-case.js', "['run.grade', 'run.seam'].includes(path)", "['run.grade'].includes(path)"),
  one('a typed skirt size is overwritten', 'app/skirt/skirt-case.js', 'if (f.from.includes(path) && follows(before, at))', 'if (f.from.includes(path))'),
  one('the skirt\'s inside follows Ri alone', 'app/skirt/skirt-case.js', "{ from: ['vessel.insideRadius', 'vessel.shellWall'], words", "{ from: ['vessel.insideRadius'], words"),
  one('a cleared wall ends the link', 'app/skirt/skirt-case.js', '? isBlank(now) && isBlank(theirs) :', '? false :'),
  one('the follower of a blank wall is asked for too', 'app/skirt/skirt-case.js', '!(named.has(path) && SKIRT_FOLLOWS[path]', '!(!named.has(path) && SKIRT_FOLLOWS[path]'),
  one('CS-2 for stainless too', 'app/extpressure/ug28-case.js', "'1 1/4Cr–1/2Mo–Si'].map(", "'1 1/4Cr–1/2Mo–Si', '18Cr–8Ni'].map("),
  one('the yield condition is not said', 'app/extpressure/extpressure-case.js', '${own?.chart === key ? `${own.why} ` : \'\'}', ''),
  one('a chosen table is replaced', 'app/extpressure/ug28-case.js', 'return free ? {', 'return true ? {'),
  one('a typed B is dropped for the table', 'app/extpressure/ug28-case.js', "u.chart === 'typed' && isBlank(u.B) && isBlank(u.headB)", "u.chart === 'typed'"),
  one('the table stays with a material it is not for', 'app/extpressure/ug28-case.js', '|| (was && u.chart === was)', ''),
  one('the tab opens with an error', 'app/extpressure/ug28-case.js', "'ug28.B': typed && !isBlank(c.material?.composition)", "'ug28.B': typed"),
  one('B is never asked for', 'app/extpressure/ug28-case.js', "'ug28.B': typed && !isBlank(c.material?.composition)", "'ug28.B': false"),
  one('a leg alone asks for the limits', 'app/trunnion/trunnion-weld.js', "!blank(weld.leg) && ['normal', 'shear', 'equivalent'].some((k) => !blank(weld[k]))", '!blank(weld.leg)'),
  one('the form still asks for them', 'app/trunnion/trunnion-case.js', "g === 'weld' && weldAsked(c.weld) ?", "g === 'weld' && c.weld.leg !== '' ?"),
  one('a standard shoe leaves the lists on Choose…', 'app/shoe/shoe-standard.js', 'chosen: choicesOfStandard(std) }', 'chosen: null }'),
  one('a shoe grade that gives another allowable is chosen', 'app/shoe/shoe-standard.js', 'const gives = (g, tempC, value) => like(value, allowableStress(g, tempC));', 'const gives = (g, tempC) => allowableStress(g, tempC).ok;'),
  one('the shoe tables\' diameter reads as an override', 'app/shoe/shoe-inputs.js', 'if (database(f.path) && Number(now) !== Number(filled)) continue;', 'if (database(f.path)) continue;'),
  one('a new temperature leaves the old Sh', 'app/shoe/shoe-inputs.js', 'c.materials.Sh = now.ok ? now.value : \'\';', ''),
  one('a new temperature overwrites a typed Sh', 'app/shoe/shoe-inputs.js', '!isBlank(filled) && Number(before.materials.Sh) === Number(filled))', '!isBlank(filled))'),
  one('a new temperature leaves the shoe\'s old allowable', 'app/shoe/shoe-inputs.js', ' || (!isBlank(before.source?.values?.[at]) && Number(getPath(before, at)) === Number(before.source.values[at]))', ''),
  one('a saved skirt is tidied on opening', 'app/skirt/skirt-case.js', 'vessel: { ...d.vessel, ...(r.vessel ?? {}) },', 'vessel: { ...d.vessel, ...(r.vessel ?? {}), headWall: r.vessel?.shellWall ?? d.vessel.headWall },'),
];
if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
