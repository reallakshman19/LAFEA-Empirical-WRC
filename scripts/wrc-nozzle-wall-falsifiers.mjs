/**
 * Falsifiers for scripts/wrc-nozzle-wall-check.mjs: each breaks the section, the pressure, the stress intensity, the limit,
 * the verdict, the limits search or the report in memory (scripts/lib/falsify.mjs); the check must fail.
 */
import { isMain, runFalsifiers } from './lib/falsify.mjs';

const MODULE = 'src/app/wrc/wrc-nozzle-wall.js';
const CALC = 'src/app/wrc/wrc-calc.js';
const REPORT = 'src/app/wrc/wrc-report.js';
const WALL = 'src/app/wrc/wrc-attachment-wall.js';
const SIDE = 'src/app/wrc/wrc-attachment-side.js';
const SPHERE = 'src/app/wrc/wrc-sphere-calc.js';
const RUN = 'src/app/wrc/wrc-weld-run.js';
const LIMITS = 'src/app/wrc/allowable-loads.js';
const one = (name, file, find, replace) => ({ name, mutations: [{ file, find, replace }] });

export const CHECK = 'scripts/wrc-nozzle-wall-check.mjs';
export const FALSIFIERS = [
  one('a pipe taken as a solid bar', MODULE, 'const ri = t === null ? 0 : ro - t;', 'const ri = 0;'),
  one('J as I', MODULE, 'J: 2 * I', 'J: I'),
  one('the mean shear, not the highest', MODULE, 'shearFactor: (4 / 3) * (ro ** 2 + ro * ri + ri ** 2) / (ro ** 2 + ri ** 2)', 'shearFactor: 1'),
  one('external pressure on the bore', MODULE, 'const r = p > 0 ? ri : ro;', 'const r = ri;'),
  one('the hoop stress halved', MODULE, 'around: p * r / (ro - ri)', 'around: p * r / (2 * (ro - ri))'),
  one('no stress through the wall', MODULE, 'through: -Math.abs(p) / 2', 'through: 0'),
  one('the stress through the wall left out of the intensity', MODULE, 'Math.min(mid - R, through)', '(mid - R)'),
  one('shear counted once', MODULE, 'Math.hypot((along - around) / 2, tau)', 'Math.hypot((along - around) / 2, tau / 2)'),
  one('the sign of P turned round', MODULE, 'const axial = -loads.P / section.A;', 'const axial = loads.P / section.A;'),
  one('one moment left out', MODULE, 'Math.hypot(loads.Mc, loads.Ml)', 'Math.abs(loads.Ml)'),
  one('the moments added, not their resultant', MODULE, 'Math.hypot(loads.Mc, loads.Ml)', '(Math.abs(loads.Mc) + Math.abs(loads.Ml))'),
  one('one shear force left out', MODULE, 'Math.hypot(loads.Vc, loads.Vl)', 'Math.abs(loads.Vl)'),
  one('torsion taken off the shear', MODULE, 'shear + torsion, pressure.through', 'shear - torsion, pressure.through'),
  one('only the tension side of the bending', MODULE, 'for (const bend of [bending, -bending])', 'for (const bend of [bending])'),
  one('the end pull always in', MODULE, 'for (const pull of [0, pressure.pull])', 'for (const pull of [pressure.pull])'),
  one('every direction not tried', MODULE, "input.loadDirections === 'WORST' ? [axial, -axial] : [axial]", '[axial]'),
  one('every direction always tried', MODULE, "input.loadDirections === 'WORST' ? [axial, -axial] : [axial]", '[axial, -axial]'),
  one('a trunnion under pressure', MODULE, "noun === 'nozzle' ? Number(input.designPressure) || 0 : 0", 'Number(input.designPressure) || 0'),
  one('the shell\'s allowable used', MODULE, 'const S = Number(input.nozzleAllowable);', 'const S = Number(input.allowableS);'),
  one('k on every case', MODULE, 'const k = occasional ? occasionalFactor(input) : 1;', 'const k = occasionalFactor(input);'),
  one('k left out', MODULE, 'const limit = k * S;', 'const limit = S;'),
  one('a failing wall does not fail the check', MODULE, 'pass: codeCheck.pass && item.pass', 'pass: codeCheck.pass'),
  one('a passing wall saves a failing shell', MODULE, 'pass: codeCheck.pass && item.pass', 'pass: item.pass'),
  one('the worst ratio without the wall', MODULE, 'item.ratio > codeCheck.worst.ratio ? item : codeCheck.worst', 'codeCheck.worst'),
  one('a lug checked', MODULE, "input?.attachmentType !== 'RECTANGULAR' && ", ''),
  one('a missing wall not told', MODULE, 'if (!(nominal > 0 && nominal', 'if (nominal > 0 && !(nominal > 0 && nominal'),
  one('a solid trunnion asked for a wall', MODULE, "  if (isSolid(input)) return '';\n", ''),
  one('a bad allowable accepted', MODULE, 'if (!(Number(input.nozzleAllowable) > 0)) return', 'if (Number(input.nozzleAllowable) === -1) return'),
  one('no word when the shell has no allowable', MODULE, "return { status: 'NO_S', noun };", 'return null;'),
  one('the loads in the case\'s own units', CALC, 'nozzleWall(input, loadsToBase(input))', 'nozzleWall(input, input.loads)'),
  one('not in the code check', CALC, '  codeCheck = withWall(codeCheck, wall);', ''),
  one('asked for, impossible, and passed over', CALC, '...(wallProblem ? [reason(', '...(false ? [reason('),
  one('the FE cross-check stopped by it', CALC, "allowableS: '', nozzleAllowable: '', curveEnd", "allowableS: '', curveEnd"),
  one('a thicker shell searched for all the same', LIMITS, "if (batch.cases.some((c) => c.result.codeCheck?.wall?.pass === false)) return 'WALL';", ''),
  one('the notes still say nothing in the trunnion is calculated', MODULE, "return wall?.status === 'OK' ? `${peak || ', apart from'}", "return wall?.none ? `${peak || ', apart from'}"),
  one('the report without it', REPORT, '${nozzleWallSection(r.nozzleWall)}', ''),
  one('the report\'s check table without it', REPORT, '${checkTable(r.locations, padded, cc.wall)}', '${checkTable(r.locations, padded)}'),
  one('the joint\'s own bending not named as missing', MODULE, 'the extra local bending right at the joint (use FE), ', ''),
  one('the corrosion allowance not taken off', WALL, 'nominal - corrosion : NaN', 'nominal : NaN'),
  one('the corrosion allowance added', WALL, 'nominal - corrosion : NaN', 'nominal + corrosion : NaN'),
  one('the shell\'s allowance taken off by itself', WALL, 'const corrosion = given ? Number(input.attachmentCorrosion) : 0;', 'const corrosion = Number(given ? input.attachmentCorrosion : input.corrosionAllowance) || 0;'),
  one('an allowance of 0 read as blank', WALL, 'const given = !blank(input?.attachmentCorrosion);', 'const given = Number(input?.attachmentCorrosion) > 0;'),
  one('a negative allowance thickens the wall', WALL, 'if (!(corrosion >= 0)) return', 'if (Number.isNaN(corrosion)) return'),
  one('an allowance of the whole wall accepted', WALL, '!(corrosion < nominal)', 'corrosion > nominal'),
  one('nothing said while the wall is not corroded', MODULE, '!solid && !wall.given && shellCorrosion > 0', 'false'),
  one('the wrong ratio announced', MODULE, 'attachmentCorrosion: shellCorrosion }, loads)', 'attachmentCorrosion: 0 }, loads)'),
  one('the fillet\'s stress on the full wall', SIDE, 'const { t } = attachmentWall(input);', 'const t = Number(input.attachmentThickness);'),
  one('the sphere charts on the full wall', SPHERE, 'attachmentWall(input).t : NaN', 'num(input.attachmentThickness) : NaN'),
  one('the fatigue screen on the full wall', RUN, 'trunnionWall: attachmentWall(c).t', 'trunnionWall: Number(c.attachmentThickness)'),
  one('the report silent about the full wall', REPORT, '${w.uncorroded ? `', '${w.none ? `'),
];

if (isMain(import.meta.url)) runFalsifiers(CHECK, FALSIFIERS);
