/** Current face snapshot only; no persisted OCCT hash. */
export function planarFrame(plane){
  if(!plane||!Array.isArray(plane.origin)||plane.origin.length!==3||!Array.isArray(plane.normal)||plane.normal.length!==3||![...plane.origin,...plane.normal].every(Number.isFinite))throw Error('Current native planar face required');
  const n=Math.hypot(...plane.normal);if(n===0)throw Error('Invalid native normal');
  const z=plane.normal.map(v=>v/n),i=z.map(Math.abs).indexOf(Math.min(...z.map(Math.abs))),x=[0,0,0];x[i]=1;
  return {ox:plane.origin[0],oy:plane.origin[1],oz:plane.origin[2],ux:x[0],uy:x[1],uz:x[2],nx:z[0],ny:z[1],nz:z[2]};
}
