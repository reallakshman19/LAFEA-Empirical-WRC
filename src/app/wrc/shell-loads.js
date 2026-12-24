/**
 * WRC 537 loads (N, N·mm) as the forces and moments on the shell, in the directions of the FE models with a real tube (trunnion/trunnion-fe.js,
 * vessel-mesh/vessel-fe.js): x along the shell from the station end, FA out of the shell. vessel-mesh/whole-shell.js says why each sign is so.
 */
export function shellLoads(loads) {
  const v = (key) => Number(loads?.[key] ?? 0);
  return { FA: -v('P'), FL: -v('Vl'), FC: v('Vc'), ML: v('Ml'), MC: v('Mc'), MT: v('Mt') };
}
