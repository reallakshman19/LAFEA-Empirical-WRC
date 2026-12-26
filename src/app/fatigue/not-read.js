/**
 * What each tab's fatigue screen reads and does not read, said above its results (docs/FATIGUE.md sections 8 and 9), with figures from CalculiX solids of 30
 * joints, 17 lugs and 9 shoes (tools/calculix/solid/README.md). The Branch and Trunnion tabs read both sides of the weld the whole way round, and say how that
 * compares; torsion still reads low on some branches and on one trunnion, so it gets no pass on any of them (BRANCH_TORSION_HELD and the two after it). The WRC 537 tab does the same for a nozzle or pipe
 * trunnion solved with its weld (section 10), and for a lug (section 12), whose torsion is judged only where the lug is no more than 2 shell walls thick; from its cross-check alone it reads the shell's side at four points, and the solids have a higher stress elsewhere: that screen gives no cycles
 * or "Fits" (`withhold`); a hot spot that already fails is still said to fail. The figures are worked out again from tools/calculix/solid/more.json and
 * lugs.json by scripts/wrc-fatigue-not-read-check.mjs. They inform; nothing multiplies a stress by them. Pure; no DOM.
 */
export const AGAINST_SOLIDS = Object.freeze({
  /** The branch's side, times what the rigid weld reads at the run's four axis points (the Branch tab's joint table), over the three moments. */
  joint: Object.freeze({ models: 10, bare: Object.freeze(['1.5', '3.4']), padded: Object.freeze(['1.7', '6.4']) }),
  /** The screen's highest range against the solid's highest on either side of the weld, %: bending (and a pull), and torsion; and on how many torsion is low. */
  branch: Object.freeze({ models: 10, bending: Object.freeze([21, 50]), torsion: Object.freeze([-11, 20]), torsionLowOn: 5 }),
  trunnion: Object.freeze({ models: 10, bending: Object.freeze([20, 58]), torsion: Object.freeze([-6, 17]), torsionLowOn: 1 }),
  nozzle: Object.freeze({ models: 10, loaded: '3.8', torsion: Object.freeze(['1.8', '5.1']), torsionLow: Object.freeze([9, 64]), alongLow: 46 }),
  /** The nozzle with its weld, as branch and trunnion above. openLow: torsion low on so many of the solids of open tubes, these and the branches. */
  nozzleWeld: Object.freeze({ models: 10, bending: Object.freeze([2, 59]), torsion: Object.freeze([-1, 16]), openLow: Object.freeze([6, 20]) }),
  lug: Object.freeze({ models: 4, torsionLow: Object.freeze([59, 77]), otherLow: 23 }),
  /** The lug solved with its weld (section 12, lugs-weld.json), as the nozzle above. Under torsion the lug's own side is the one to look at: `thin` lugs, up to
   * LUG_TORSION_WALLS shell walls thick, and `thick` ones, whose own side reads low on so many (ownLow: at most, %, under any load). */
  lugWeld: Object.freeze({ models: 13, bending: Object.freeze([0, 54]), thin: Object.freeze({ models: 7, torsion: Object.freeze([39, 82]) }), thick: Object.freeze({ models: 6, lowOn: 4, low: 34 }), ownLow: 40 }),
  /** A lug on a pad, solved with its weld (section 12, lugs-pad.json): the highest of the pad beside the weld, the lug and the pad's edge, from `low` to `high`; and how low the edge reads. */
  lugPad: Object.freeze({ models: 8, low: 6, high: 65, edgeLow: 9 }),
  /** The pipe shoe's own shells, both sides (section 13, shoe-plates.json): how low each side reads, and the higher of the two from `low` to `high`; at most, %. */
  shoe: Object.freeze({ models: 9, pipeLow: 40, plateLow: 36, low: 33, high: 4 }),
});
/** Up to this many shell walls thick, a lug's torsion is judged (docs/FATIGUE.md section 12). */
export const LUG_TORSION_WALLS = 2;
const { branch: B, trunnion: T, nozzle: N, nozzleWeld: W, lug: L, lugWeld: P, lugPad: E, shoe: S } = AGAINST_SOLIDS;
const TITLE = 'No fatigue pass from this screen: the weld has higher stress in places it does not read.';
const READ = 'This screen reads both sides of the weld, the whole way round it.';
const SHOWN = 'The stress ranges below are shown, without cycles. A hot spot that already fails still says so.';

export const NOT_READ = Object.freeze({
  branch: Object.freeze({ withhold: false, read: true, title: READ,
    text: `Against solid models of ${B.models} branches, each with half the run's wall, the highest stress it reads was ${B.bending[0]} to ${B.bending[1]} % high under bending, and under torsion from ${-B.torsion[0]} % low to ${B.torsion[1]} % high. So a range with any torsion in it gets no "Fits", no cycles and no allowed moment; one that already fails still says so. A branch as thick as the run was not compared. The weld's own throat and root are not checked.` }),
  trunnion: Object.freeze({ withhold: false, read: true, title: READ,
    text: `Against solid models of ${T.models} trunnions, each with half the pipe's wall, the highest stress it reads was ${T.bending[0]} to ${T.bending[1]} % high under a pull or bending, and under torsion from ${-T.torsion[0]} % low to ${T.torsion[1]} % high. So a range with any torsion in it gets no "Fits" and no cycles; one that already fails still says so. A trunnion as thick as the pipe was not compared. The weld's own throat and root are not checked.` }),
  solidTrunnion: Object.freeze({ withhold: true, title: 'No fatigue pass from this screen: a solid trunnion is read on the pipe\'s side only.',
    text: `Its bar is a stiff stand-in in this model, so the stress on its own side of the weld cannot be read. On hollow trunnions that side was the higher one. ${SHOWN}` }),
  nozzle: Object.freeze({ withhold: true, title: TITLE,
    text: `It reads the shell's side only, at four points beside a stiff plug. In solid models of ${N.models} nozzles, the nozzle's own side had up to ${N.loaded} times the stress this screen reads under a pull or bending, and ${N.torsion[0]} to ${N.torsion[1]} times under torsion. On the shell itself, torsion read ${N.torsionLow[0]} to ${N.torsionLow[1]} % low, and the moment along the shell up to ${N.alongLow} % low. ${SHOWN}` }),
  nozzleWeld: Object.freeze({ withhold: false, read: true, title: READ,
    text: `Against solid models of ${W.models} nozzles, with half and all of the shell's wall, the highest stress it reads was ${W.bending[0]} to ${W.bending[1]} % high under a pull or bending, and under torsion from ${-W.torsion[0]} % low to ${W.torsion[1]} % high. On branches, solved the same way, torsion read up to ${-B.torsion[0]} % low, so a range with any torsion in it gets no "Fits" and no cycles; one that already fails still says so. A nozzle with a pad was compared as a branch only. The weld's own throat and root are not checked.` }),
  lug: Object.freeze({ withhold: true, title: TITLE,
    text: `It reads the middles of the attachment's four sides only. In solid models of ${L.models} lugs the highest stress under torsion was towards a corner, where this screen read ${L.torsionLow[0]} to ${L.torsionLow[1]} % low; under the other loads it read up to ${L.otherLow} % low. The attachment's own side of the weld is not read here; the run with the weld above reads it. ${SHOWN}` }),
  lugWeld: Object.freeze({ withhold: false, read: true, title: READ,
    text: `Against solid models of ${P.models} lugs, on shells of 5 to 40 walls' radius and with weld legs of 0.3 to 1 wall, the highest stress it reads was ${P.bending[0]} to ${P.bending[1]} % high under a pull or bending. Under torsion it was ${P.thin.torsion[0]} to ${P.thin.torsion[1]} % high on the ${P.thin.models} lugs up to ${LUG_TORSION_WALLS} shell walls thick. On ${P.thick.lowOn} of the ${P.thick.models} thicker ones the lug's own side read low under torsion, by up to ${P.thick.low} %, so there a range with any torsion in it gets no "Fits" and no cycles; one that already fails still says so. Under a pull, a thick lug's own side alone read up to ${P.ownLow} % low, but the shell's side was far higher there. A lug on a pad was not compared and cannot be solved. The weld's own throat and root are not checked.` }),
  lugPad: Object.freeze({ withhold: true, title: 'No fatigue pass from this screen: on a pad it can read the highest stress too low.',
    text: `It reads both sides of the lug's weld and the pad's edge. In solid models of ${E.models} lugs on a pad, the pad's edge often had the highest stress, and there this screen read up to ${E.edgeLow} % low. The highest stress anywhere read from ${E.low} % low to ${E.high} % high. ${SHOWN}` }),
  shoe: Object.freeze({ withhold: true, title: 'No fatigue pass from this screen: it reads the stress beside a plate\'s weld too low.',
    text: `It reads both the pipe's side of the weld and the plates' own. Against solid models of ${S.models} shoes with one plate, a web or a gusset, the highest stress it reads ran from ${S.low} % low to ${S.high} % high: up to ${S.pipeLow} % low on the pipe and ${S.plateLow} % low on the plate. Plates that cross each other and a shoe on a pad were not compared. ${SHOWN}` }),
});

/** Why a range with torsion in it gets no pass on the Branch tab (owner, 2026-12-24): said beside each one (branch-fatigue.js `held`). */
export const BRANCH_TORSION_HELD = `under torsion this screen reads up to ${-B.torsion[0]} % low (on ${B.torsionLowOn} of ${B.models} solid models), so a range with torsion in it gets no pass.`;

/** The same on a nozzle solved with its weld (wrc-fatigue.js): it is the branch's model. */
export const NOZZLE_TORSION_HELD = `under torsion this kind of model reads up to ${-B.torsion[0]} % low (on ${W.openLow[0]} of ${W.openLow[1]} solid models of branches and nozzles), so a range with torsion in it gets no pass.`;

/** The same on a trunnion, on its own tab (trunnion-fatigue.js) and on the WRC 537 tab. */
export const TRUNNION_TORSION_HELD = `under torsion this screen reads up to ${-T.torsion[0]} % low (on ${T.torsionLowOn} of ${T.models} solid models), so a range with torsion in it gets no pass.`;

/** The same on a lug solved with its weld, where it is more than LUG_TORSION_WALLS shell walls thick. */
export const LUG_TORSION_HELD = `under torsion the side of the lug itself reads up to ${P.thick.low} % low where the lug is more than ${LUG_TORSION_WALLS} shell walls thick (on ${P.thick.lowOn} of ${P.thick.models} solid models), so a range with torsion in it gets no pass.`;

/** The Trunnion tab's: a solid bar (wall 0) has no side of its own in the model. */
export const trunnionNotRead = (state) => (state.trunnion.wall !== '' && Number(state.trunnion.wall) === 0 ? NOT_READ.solidTrunnion : NOT_READ.trunnion);
