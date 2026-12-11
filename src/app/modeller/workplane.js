/** Explicit right-handed frame; X hint is projected onto the requested plane. */
export function workplane(p){
  const origin=[p.ox,p.oy,p.oz],xHint=[p.ux,p.uy,p.uz],normal=[p.nx,p.ny,p.nz];
  if(![...origin,...xHint,...normal].every(Number.isFinite))throw Error('Enter explicit finite workplane origin, X direction and normal');
  const norm=v=>Math.hypot(...v),scale=(v,k)=>v.map(a=>a*k),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const n=norm(normal),u=norm(xHint);
  if(!n||!u||!Number.isFinite(n)||!Number.isFinite(u))throw Error('Workplane directions must be nonzero');
  const z=scale(normal,1/n),hint=scale(xHint,1/u),side=cross(z,hint),s=norm(side);
  if(s<1e-12)throw Error('Workplane X direction must not be parallel to normal');
  const y=scale(side,1/s),x=cross(y,z);
  return {origin,x,y,z};
}

export function sectorProfile(p){
  const {radius,angle,depth}=p;
  if(![radius,angle,depth].every(Number.isFinite)||radius<=0||depth<=0||angle<=0||angle>=360)throw Error('Sector needs positive radius, depth and angle strictly between 0 and 360 degrees');
  const a=angle*Math.PI/180;
  return {radius,angle,depth,points:[[radius,0,0],[radius*Math.cos(a/2),radius*Math.sin(a/2),0],[radius*Math.cos(a),radius*Math.sin(a),0]],volume:0.5*radius*radius*a*depth};
}
