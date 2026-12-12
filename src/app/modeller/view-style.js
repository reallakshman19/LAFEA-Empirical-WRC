// Display-only: ordered body identities do not depend on visible, meshed or selected bodies.
export const DEFAULT_BODY_COLOR=0x7baac9;
export const BODY_COLOURS=Object.freeze([DEFAULT_BODY_COLOR,0xeb8d73,0x9ccc8a,0xb69bdf,0xdebc68,0x6ac4b2,0xd989b2,0x91a6ed]);
export function bodyColours(orderedIds) {
  return new Map([...new Set(orderedIds)].map((id,i)=>[id,BODY_COLOURS[i%BODY_COLOURS.length]]));
}
export function snapshotName(revision) {
  if(!Number.isSafeInteger(revision)||revision<0)throw Error('Invalid model revision');
  return 'local-stress-model-r'+revision+'.png';
}
