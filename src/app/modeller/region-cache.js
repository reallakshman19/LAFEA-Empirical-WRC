/** Region results own no OCCT handles. A session generation is monotonic across
 * replacement/removal; all region operands include their transitive geometry inputs. */
export function regionCacheKey(request,current){
  const ids=[...new Set([request.target,request.root,request.host,request.attachment].filter(Boolean))];
  return JSON.stringify([request,ids.map(id=>[id,current.get(id)?.generation??null])]);
}
export function planRegionReuse(requests,current,previous){
  const hits=new Map(),pending=[],keys=new Map();
  for(const request of requests){
    const key=regionCacheKey(request,current);keys.set(request.id,key);
    const old=previous.get(request.id);
    if(old?.key===key)hits.set(request.id,old.result);else pending.push(request);
  }
  return {hits,pending,keys};
}
export function finishRegionReuse(requests,plan,fresh){
  const results=new Map([...plan.hits,...fresh]);
  const cache=new Map(),ordered=[];
  for(const request of requests){
    if(!results.has(request.id))throw Error('Native region result unavailable: '+request.id);
    const result=results.get(request.id);
    // Retry unresolved results on the next observation; do not perpetuate transient failures.
    if(result.state!=='unresolved')cache.set(request.id,{key:plan.keys.get(request.id),result});
    ordered.push([request.id,result]);
  }
  return {cache,ordered,computed:plan.pending.length,reused:plan.hits.size};
}
