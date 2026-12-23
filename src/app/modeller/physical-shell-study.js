/**
 * Roadmap 2.3: the local shell FE's runs: the mesh the feature asks for, which is shown; a coarser and a finer one that
 * judge it (physical-shell-sections.js); and the shown mesh again with the host's clamped ends twice as far from the
 * attachment, on straight pipe, which shows whether the ends are in the answer (physical-shell-categories.js). Pure.
 */
import { LOCAL_SHELL_DIVISIONS, judgingMeshes } from './fe-meshes.js';
import { hostEnds } from './physical-shell-host.js';
import { surfaceFrame } from './surface-frame.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Where the mesh's sectors lie: the angle from the first one to the host's own direction, in sectors. frame: surfaceFrame(host, placement). */
export function junctionAxes({ frame, sectors, hostRings, edgeRadius, patchRadius }) {
  const turn = (Math.atan2(dot(frame.y, frame.tangent), dot(frame.x, frame.tangent)) * sectors) / (2 * Math.PI);
  return { sectors, hostRings, edgeRadius, patchRadius, first: Math.round(turn), onAxis: Math.abs(turn - Math.round(turn)) < 1e-6 };
}

/** The straight pipe past each drawn end that puts both clamped ends twice as far from the attachment as `straight` does, mm. */
export function twiceAsFar(host, placement, straight = 0) {
  const { start, end } = hostEnds(host, placement);
  return { start: start + 2 * straight, end: end + 2 * straight };
}

/**
 * { jobs: [{ mesh, axes }], reason, further }: the shown job first, with a reason when only the shown one can be judged;
 * further: the job with the ends twice as far. build(settings, beyond) makes a mesh of the plan.
 */
export function localShellStudy(plan, build) {
  const { settings, host, placement, tube } = plan;
  const first = build(settings); // its own message first, when the plan cannot be meshed
  const frame = surfaceFrame(host, placement);
  const job = (s, mesh = build(s)) => ({ mesh, axes: junctionAxes({ frame, sectors: s.sectors, hostRings: s.hostRings, edgeRadius: (tube.section.outer + tube.section.inner) / 2, patchRadius: s.patchRadius }) });
  const shown = job(settings, first);
  const { coarse, fine, reason } = judgingMeshes(settings, LOCAL_SHELL_DIVISIONS);
  if (reason) return { jobs: [shown], reason, further: null };
  try {
    return { jobs: [shown, job({ ...settings, ...coarse }), job({ ...settings, ...fine })], reason: '', further: job(settings, build(settings, twiceAsFar(host, placement, settings.beyondEnds ?? 0))) };
  } catch (error) {
    return { jobs: [shown], reason: String(error?.message ?? error), further: null };
  }
}
