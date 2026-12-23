/**
 * Roadmap 2.3: the local shell FE's three meshes: the one the feature asks for, which is shown, and a coarser and a finer
 * one that judge it (physical-shell-sections.js). The model's own limits (LOCAL_FE_LIMIT) are not a matter of the mesh. Pure.
 */
import { LOCAL_SHELL_DIVISIONS, judgingMeshes } from './fe-meshes.js';
import { surfaceFrame } from './surface-frame.js';

/**
 * Why no limit is applied. Measured with the WRC 537 tab's FE (scripts/lafea-modeller-fe-verdict-check.mjs holds the
 * trend): pipe mean radius 500, wall 10, rigid attachment radius 50, radial load 10 kN. Its ends clamped 2000 mm from
 * the attachment give 131 MPa at the side; clamped 240 mm from it, 79 MPa.
 */
export const LOCAL_FE_LIMIT = 'Not held to an allowable stress: this FE clamps the host at the edge of its patch, which lies within half the host\'s radius, and a clamp that near lowers the stress. In a check on a pipe of 500 mm radius, moving the clamped ends from 2000 mm to 240 mm away lowered the highest stress from 131 to 79 MPa. A mesh that has converged does not remove this.';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Where the mesh's sectors lie: the angle from the first one to the host's own direction, in sectors. frame: surfaceFrame(host, placement). */
export function junctionAxes({ frame, sectors, hostRings, edgeRadius, patchRadius }) {
  const turn = (Math.atan2(dot(frame.y, frame.tangent), dot(frame.x, frame.tangent)) * sectors) / (2 * Math.PI);
  return { sectors, hostRings, edgeRadius, patchRadius, first: Math.round(turn), onAxis: Math.abs(turn - Math.round(turn)) < 1e-6 };
}

/** The three jobs, the shown one first: { jobs: [{ mesh, axes }], reason } with a reason when only the shown one can be run. build(settings) makes a mesh of the plan. */
export function localShellStudy(plan, build) {
  const { settings, host, placement, tube } = plan;
  const first = build(settings); // its own message first, when the plan cannot be meshed
  const frame = surfaceFrame(host, placement);
  const job = (s, mesh = build(s)) => ({ mesh, axes: junctionAxes({ frame, sectors: s.sectors, hostRings: s.hostRings, edgeRadius: (tube.section.outer + tube.section.inner) / 2, patchRadius: s.patchRadius }) });
  const shown = job(settings, first);
  const { coarse, fine, reason } = judgingMeshes(settings, LOCAL_SHELL_DIVISIONS);
  if (reason) return { jobs: [shown], reason };
  try {
    return { jobs: [shown, job({ ...settings, ...coarse }), job({ ...settings, ...fine })], reason: '' };
  } catch (error) {
    return { jobs: [shown], reason: String(error?.message ?? error) };
  }
}
