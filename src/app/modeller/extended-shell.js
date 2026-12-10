/** Exact analytic source; ellipsoid uses explicit inner axes, not uniform normal thickness. */
export function extendedShell(op,p,inputs){
  if(inputs.length)throw Error('Extended shell is a native root');
  const pos=k=>{const n=p[k];if(!Number.isFinite(n)||n<=0)throw Error(k+' must be positive');return n;};
  if(op==='cone-shell'){
    const r0=pos('startRadius'),r1=pos('endRadius'),length=pos('length'),thickness=pos('thickness');
    const slope=(r1-r0)/length,gap=thickness*Math.hypot(1,slope);
    if(Math.min(r0,r1)<=gap)throw Error('Normal cone thickness consumes inner radius');
    const i0=r0-gap,i1=r1-gap;
    const V=(a,b)=>Math.PI*length*(a*a+a*b+b*b)/3;
    return {kind:'extended-shell',family:'cone',r0,r1,i0,i1,length,thickness,volume:V(r0,r1)-V(i0,i1)};
  }
  if(op==='ellipsoid-head'){
    const R=pos('outerRadius'),H=pos('outerDepth'),r=pos('innerRadius'),h=pos('innerDepth');
    if(R<H||r<h||r>=R||h>=H)throw Error('Require nested oblate semi-ellipses, with inner axes smaller than outer axes');
    return {kind:'extended-shell',family:'ellipsoid',R,H,r,h,volume:2*Math.PI*(R*R*H-r*r*h)/3};
  }
  if(op==='torisphere-head'){
    const R=pos('rimRadius'),C=pos('crownRadius'),K=pos('knuckleRadius'),thickness=pos('thickness');
    if(C<=R||K>=R||thickness>=K)throw Error('Require crown radius > rim radius > knuckle radius > normal thickness');
    const c=R-K,d=Math.sqrt((C-K)**2-c*c),a=Math.atan2(d,c);
    const V=(rc,rk)=>{
      const s=Math.sin(a);
      return Math.PI*(rk*(c*c*s+c*rk*(a+Math.sin(2*a)/2)+rk*rk*(s-s*s*s/3))+rc**3*(2/3-s+s*s*s/3));
    };
    const volume=V(C,K)-V(C-thickness,K-thickness);
    if(!Number.isFinite(volume)||volume<=0)throw Error('Invalid dished head volume');
    return {kind:'extended-shell',family:'torisphere',R,C,K,c,d,a,thickness,volume};
  }
  throw Error('Unknown extended shell');
}

export function extendedSurface(host,station,azimuth){
  const phi=azimuth*Math.PI/180,c=Math.cos(phi),s=Math.sin(phi);
  let r,z,dr,dz;
  if(host.family==='cone'){
    r=host.r0+(host.r1-host.r0)*station;z=host.length*station;dr=host.r1-host.r0;dz=host.length;
  }else if(host.family==='ellipsoid'){
    const a=Math.PI/2*station;r=host.R*Math.cos(a);z=host.H*Math.sin(a);dr=-host.R*Math.sin(a);dz=host.H*Math.cos(a);
  }else if(host.family==='torisphere'){
    const length=host.K*host.a+host.C*(Math.PI/2-host.a),distance=station*length;
    const knuckle=distance<=host.K*host.a;
    const a=knuckle?distance/host.K:host.a+(distance-host.K*host.a)/host.C;
    const rad=knuckle?host.K:host.C;
    r=(knuckle?host.c:0)+rad*Math.cos(a);z=(knuckle?0:-host.d)+rad*Math.sin(a);dr=-rad*Math.sin(a);dz=rad*Math.cos(a);
  }else throw Error('Unknown extended surface');
  const n=Math.hypot(dr,dz);
  return {point:[r*c,r*s,z],normal:[dz*c/n,dz*s/n,-dr/n],tangent:[dr*c/n,dr*s/n,dz/n]};
}

export function shellMeridian(host,inner){
  const line=(a,b)=>({kind:'line',a,b}),arc=(a,m,b)=>({kind:'arc',a,m,b}),P=(r,z)=>[r,0,z];
  if(host.family==='cone'){
    const a=inner?host.i0:host.r0,b=inner?host.i1:host.r1,L=host.length,p=[P(0,0),P(a,0),P(b,L),P(0,L)];
    return p.map((a,i)=>line(a,p[(i+1)%p.length]));
  }
  if(host.family==='ellipsoid'){
    const r=inner?host.r:host.R,h=inner?host.h:host.H;
    return [line(P(0,0),P(r,0)),{kind:'ellipse',r,h},line(P(0,h),P(0,0))];
  }
  const t=inner?host.thickness:0,C=host.C-t,K=host.K-t,a=host.a;
  const k=x=>P(host.c+K*Math.cos(x),K*Math.sin(x)),c=x=>P(C*Math.cos(x),-host.d+C*Math.sin(x));
  const j=k(a),top=P(0,C-host.d);
  return [line(P(0,0),k(0)),arc(k(0),k(a/2),j),arc(j,c((a+Math.PI/2)/2),top),line(top,P(0,0))];
}
