/** Compare physically anchored sectors, not identical material points or extrapolated stress. */
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const n=Math.hypot(...v);if(!Number.isFinite(n)||n<=0)throw Error('Invalid benchmark axis');return v.map(x=>x/n);};
export function traceSectorSummary(profiles,reference,axis,sectors){
 if(!Number.isSafeInteger(sectors)||sectors<3)throw Error('Explicit sector count required');
 const n=unit(axis),seed=[[1,0,0],[0,1,0],[0,0,1]].sort((a,b)=>Math.abs(dot(a,n))-Math.abs(dot(b,n)))[0],u=unit(cross(seed,n)),v=cross(n,u);
 const bins=new Map();
 for(const profile of profiles){
  for(const edge of profile.edges){
   const d=edge.midpointMm.map((x,i)=>x-reference[i]),angle=(Math.atan2(dot(d,v),dot(d,u))+2*Math.PI)%(2*Math.PI),sector=Math.min(sectors-1,Math.floor(angle*sectors/(2*Math.PI)));
   for(const f of edge.facets)for(const p of f.samples)for(const s of p.surfaces){
    const key=JSON.stringify([profile.jointId,profile.side,s.surface,sector]),w=edge.lengthMm*p.weight;
    if(!bins.has(key))bins.set(key,{jointId:profile.jointId,side:profile.side,surface:s.surface,sector,weightMm:0,meanWorldMPa:Array(6).fill(0),meanSquareVM:0,samples:0});
    const b=bins.get(key);b.weightMm+=w;b.samples++;b.meanSquareVM+=w*s.vonMisesMPa**2;s.worldStressMPa.forEach((x,i)=>b.meanWorldMPa[i]+=w*x);
   }
  }
 }
 return {reference,axis:n,basis:[u,v],sectors,meaning:'Chord-length and quadrature weighted adjacent-facet samples grouped by trace-edge midpoint sector; separate shell side and surface; not pointwise extrapolation.',profiles:profiles.map(({jointId,side,state,missingEdges,facetIncidences})=>({jointId,side,state,missingEdges,facetIncidences})),bins:[...bins.values()].map(b=>{const {meanSquareVM,...rest}=b;return {...rest,meanWorldMPa:b.meanWorldMPa.map(x=>x/b.weightMm),rmsVonMisesMPa:Math.sqrt(meanSquareVM/b.weightMm)};})};
}
