/** Bounds enclose native geometry; never infer a positive clearance from a display mesh.
 * Exact distance is still calculated for explicitly selected pairs and every candidate.
 * Sorted sweep enumerates possible close pairs without allocating all n(n-1)/2 pairs. */
export function validBounds(b){
  return Array.isArray(b)&&b.length===2&&b.every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))&&b[0].every((v,i)=>v<=b[1][i]);
}
export function gapLowerBound(a,b){
  if(!validBounds(a)||!validBounds(b))return null;
  return Math.hypot(...a[0].map((v,i)=>Math.max(0,v-b[1][i],b[0][i]-a[1][i])));
}
export function* candidatePairs(ids,bounds,limit){
  const good=[],unknown=[];
  for(const id of ids){const b=bounds.get(id);(validBounds(b)?good:unknown).push({id,b});}
  good.sort((a,b)=>a.b[0][0]-b.b[0][0]);
  // Unavailable/invalid native bounds must never cause a pair to disappear.
  for(const [i,a] of unknown.entries()){
    for(const b of good)yield [a.id,b.id];
    for(const b of unknown.slice(i+1))yield [a.id,b.id];
  }
  for(let i=0;i<good.length;i++){
    const a=good[i];
    for(let j=i+1;j<good.length;j++){
      const b=good[j];
      if(b.b[0][0]-a.b[1][0]>limit)break;
      if(gapLowerBound(a.b,b.b)<=limit)yield [a.id,b.id];
    }
  }
}
