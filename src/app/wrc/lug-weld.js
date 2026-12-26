/**
 * A rectangular lug solved with its weld, for the WRC 537 tab's fatigue screen (docs/FATIGUE.md section 12): vessel-mesh/vessel-fe.js with one BLOCK,
 * given back in the shape trunnion-fe.js gives a trunnion, so that the same run (wrc-weld-run.js) and the same screen read both.
 * Pure; no DOM. Units: mm, MPa per 1 kN or 1 kN·m.
 */
import { solveVesselFe, vesselFeProblems } from '../vessel-mesh/vessel-fe.js';

const ID = 'Lug';
/** The load's height above the shell: the weld's leg and this many times the lug's longer side. A lug shorter than that is held by its rigid end against
 * warping, and its hot spot under torsion reads lower; from here on it stays within 1 %. */
export const LUG_ARM = 1.5;
/** How far a lug's pad has to reach past the weld, times the shell and pad's thickness together: past where the stress beside the weld is read. */
export const LUG_PAD_REACH = 1.2;

/** Where round a lug a point is, in words. at: [round the shell, along it] from the lug's middle; half: the half widths of what is read. */
export function lugWords(at, half, long) {
  const [side, reach] = [at[1 - long], at[long]].map(Math.abs);
  const along = reach / half[long];
  const place = along > 0.85 ? 'at its end' : along < 0.15 ? 'at its middle' : `${Math.round(100 * along)} % of the way from its middle to its end`;
  return { beyond: side < 0.85 * half[1 - long] && along > 0.99, place };
}

/** input: { shell (vessel-fe.js), halfRound, halfAlong (the lug's own), weldLeg, arm, station, pad: null or { width (from the weld's toe to its edge), thickness } }. The result of one mesh. */
export function solveLugWeld(input, { level = 1 } = {}) {
  const { shell, halfRound, halfAlong, weldLeg, arm, station, pad = null } = input;
  const model = { shell, attachments: [{ id: ID, kind: 'BLOCK', station, angle: 0, halfRound, halfAlong, weldLeg, arm, ...(pad ? { pad } : {}) }] };
  const problems = vesselFeProblems(model, { level });
  if (problems.length) throw new Error(problems.map((text) => text.replace(`${ID}: it is`, 'The lug is').replace(`${ID}: `, 'The lug: ')).join(' '));
  const r = solveVesselFe(model, { level, poissonRatio: 0.3 });
  const long = halfAlong >= halfRound ? 1 : 0; const lug = [halfRound, halfAlong]; const toe = lug.map((v) => v + weldLeg); const edge = toe.map((v) => v + (pad?.width ?? 0));
  const where = (p) => {
    const onShell = p.place !== 'WELD_LUG'; const { beyond, place } = lugWords(p.at, p.place === 'PAD_EDGE' ? edge : onShell ? toe : lug, long);
    return onShell ? `${p.face}, ${beyond ? 'beyond the end of the lug' : `beside the lug, ${place}`}` : `on its side, ${place}`;
  };
  const cases = Object.fromEntries(r.cases.map((c) => [c.load, {
    equilibrium: c.equilibrium,
    round: c.points[ID].round.map((p) => ({ place: p.place === 'WELD_LUG' ? 'WELD_TUBE' : p.place, face: p.face, at: p.at, where: where(p), across: p.across, along: p.along, shear: p.shear })),
  }]));
  const T = shell.wall;
  return {
    level, mesh: { unknowns: r.mesh.unknowns }, cases,
    geometry: { lug: true, T, Tpad: T + (pad?.thickness ?? 0), tw: 2 * Math.min(halfRound, halfAlong), H: arm, open: false, toeWeld: weldLeg, toePad: pad ? weldLeg + pad.width : null, weld: { link: 'RIGID' } },
  };
}
