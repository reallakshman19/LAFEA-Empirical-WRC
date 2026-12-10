/** Semantic supports on exact native meridians, not generic topological naming.
 * Ellipsoid residual uses radial distance to the reference meridian, a conservative
 * distance witness. Native surface type and every sampled point must agree. */
export function extendedSupport(host,type,points,tolerance){
  if(host?.kind!=='extended-shell'||!Number.isFinite(tolerance)||tolerance<=0||
     !points.length||!points.every(p=>p.length===3&&p.every(Number.isFinite)))return [];
  const all=fn=>points.every(p=>fn(Math.hypot(p[0],p[1]),p[2]));
  const near=v=>Math.abs(v)<=tolerance,roles=[];
  if(type==='PLANE'){
    if(all((r,z)=>near(z)))roles.push('start');
    if(host.family==='cone'&&all((r,z)=>near(z-host.length)))roles.push('end');
    return roles;
  }
  for(const inner of [true,false]){
    let matches=false;
    if(host.family==='cone'&&['CONE','CYLINDRE','REVOLUTION_SURFACE'].includes(type)){
      const r0=inner?host.i0:host.r0,r1=inner?host.i1:host.r1,slope=(r1-r0)/host.length;
      matches=all((r,z)=>z>=-tolerance&&z<=host.length+tolerance&&near((r-r0-slope*z)/Math.hypot(1,slope)));
    }else if(host.family==='ellipsoid'&&['REVOLUTION_SURFACE','BSPLINE_SURFACE','SPHERE'].includes(type)){
      const R=inner?host.r:host.R,H=inner?host.h:host.H;
      matches=all((r,z)=>{
        const q=Math.hypot(r/R,z/H);
        return z>=-tolerance&&q>0&&near(Math.hypot(r,z)*(1-1/q));
      });
    }else if(host.family==='torisphere'&&['TORUS','SPHERE','REVOLUTION_SURFACE','BSPLINE_SURFACE'].includes(type)){
      const t=inner?host.thickness:0,K=host.K-t,C=host.C-t;
      const join=K*Math.sin(host.a);
      const knuckle=(r,z)=>z>=-tolerance&&z<=join+tolerance&&r>=host.c-tolerance&&near(Math.hypot(r-host.c,z)-K);
      const crown=(r,z)=>z>=join-tolerance&&z<=C-host.d+tolerance&&near(Math.hypot(r,z+host.d)-C);
      matches=type==='TORUS'?all(knuckle):type==='SPHERE'?all(crown):all((r,z)=>knuckle(r,z)||crown(r,z));
    }
    if(matches)roles.push(inner?'inner':'outer');
  }
  return roles;
}
