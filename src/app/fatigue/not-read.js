/**
 * What each tab's fatigue screen does not read (docs/FATIGUE.md section 8). Every screen reads the pipe's or shell's side of the weld, at the
 * axis points only; CalculiX solids of 30 joints and 4 lugs (tools/calculix/solid/README.md) have a higher stress elsewhere: on the attachment's own side,
 * or between the axis points under torsion. So a screen named here says so above its results and gives no cycles, allowed load or "Fits"
 * (`withhold`); a hot spot that already fails is still said to fail. The figures are worked out again from tools/calculix/solid/more.json and
 * lugs.json by scripts/wrc-fatigue-not-read-check.mjs. They warn; nothing multiplies a stress by them. Pure; no DOM.
 */
export const AGAINST_SOLIDS = Object.freeze({
  /** Times what the screen reads, on the branch's side, over the tab's three moments; and the run's own torsion (% low). */
  branch: Object.freeze({ models: 10, bare: Object.freeze(['1.5', '3.4']), padded: Object.freeze(['1.8', '6.7']), torsionLow: 53 }),
  trunnion: Object.freeze({ models: 9, loaded: '2.0', torsion: Object.freeze(['2.7', '5.4']), torsionLow: Object.freeze([19, 49]) }),
  nozzle: Object.freeze({ models: 10, loaded: '3.8', torsion: Object.freeze(['1.8', '5.1']), torsionLow: Object.freeze([9, 64]), alongLow: 46 }),
  lug: Object.freeze({ models: 4, torsionLow: Object.freeze([59, 77]), otherLow: 23 }),
});
const { branch: B, trunnion: T, nozzle: N, lug: L } = AGAINST_SOLIDS;
const TITLE = 'No fatigue pass from this screen: the weld has higher stress in places it does not read.';
const SHOWN = 'The stress ranges below are shown, without cycles. A hot spot that already fails still says so.';

export const NOT_READ = Object.freeze({
  branch: Object.freeze({ withhold: true, title: TITLE,
    text: `It reads the run's side of the weld only. In solid models of ${B.models} branches, each with half the run's wall, the branch's own side had the higher stress in every one: ${B.bare[0]} to ${B.bare[1]} times what this screen reads without a pad, and ${B.padded[0]} to ${B.padded[1]} times with one. On the run itself, torsion read up to ${B.torsionLow} % low. ${SHOWN}` }),
  trunnion: Object.freeze({ withhold: true, title: TITLE,
    text: `It reads the pipe's side of the weld only, at four points. In solid models of ${T.models} trunnions, each with half the pipe's wall, the trunnion's own side had up to ${T.loaded} times the stress this screen reads under a pull or bending, and ${T.torsion[0]} to ${T.torsion[1]} times under torsion. On the pipe itself, torsion read ${T.torsionLow[0]} to ${T.torsionLow[1]} % low. ${SHOWN}` }),
  nozzle: Object.freeze({ withhold: true, title: TITLE,
    text: `It reads the shell's side only, at four points beside a stiff plug. In solid models of ${N.models} nozzles, the nozzle's own side had up to ${N.loaded} times the stress this screen reads under a pull or bending, and ${N.torsion[0]} to ${N.torsion[1]} times under torsion. On the shell itself, torsion read ${N.torsionLow[0]} to ${N.torsionLow[1]} % low, and the moment along the shell up to ${N.alongLow} % low. ${SHOWN}` }),
  lug: Object.freeze({ withhold: true, title: TITLE,
    text: `It reads the middles of the attachment's four sides only. In solid models of ${L.models} lugs the highest stress under torsion was towards a corner, where this screen read ${L.torsionLow[0]} to ${L.torsionLow[1]} % low; under the other loads it read up to ${L.otherLow} % low. The attachment's own side of the weld was not compared. ${SHOWN}` }),
  shoe: Object.freeze({ withhold: false, title: 'This screen reads the pipe\'s side of the weld only.',
    text: 'The stress in the shoe\'s own plates beside the weld is not read, and has not been compared with a solid model. On branches and trunnions the attachment\'s side was the higher one, so check the plates yourself.' }),
});
