/** Replicad faceGroups use index-buffer offsets, not triangle ordinals. Native hashes are session identities only. */
export function buildNativeFaceGroups(mesh, faces) {
  const fail=warning=>({groups:[],warning});
  const count=mesh.triangles?.length;
  if(!Number.isSafeInteger(count)||count<=0||count%3!==0||!Array.isArray(mesh.faceGroups)||!Array.isArray(faces))return fail('Native face mapping unavailable');
  const byId=new Map();
  for(const f of faces){
    if(!Number.isSafeInteger(f.faceId)||byId.has(f.faceId))return fail('Ambiguous native face identity');
    if(typeof f.type!=='string'||!Number.isFinite(f.area)||f.area<=0)return fail('Invalid native face properties');
    byId.set(f.faceId,f);
  }
  let next=0;
  const used=new Set(),groups=[];
  for(const g of mesh.faceGroups){
    if(!Number.isSafeInteger(g.start)||!Number.isSafeInteger(g.count)||g.start!==next||g.count<=0||g.count%3!==0||g.start+g.count>count)return fail('Invalid native triangle range');
    const f=byId.get(g.faceId);
    if(!f||used.has(g.faceId))return fail('Missing or ambiguous face ownership');
    groups.push({start:g.start,count:g.count,faceId:g.faceId,type:f.type,area:f.area,...(f.plane?{plane:f.plane}:{})});
    used.add(g.faceId);next+=g.count;
  }
  if(next!==count)return fail('Incomplete native triangle coverage');
  return {groups,warning:''};
}

export function nativeFaceAt(groups, key, triangleIndex) {
  if(typeof key!=='string'||!Number.isSafeInteger(triangleIndex)||triangleIndex<0||!Array.isArray(groups))return null;
  const index=triangleIndex*3;
  let low=0,high=groups.length-1;
  while(low<=high){
    const mid=Math.floor((low+high)/2),g=groups[mid];
    if(index<g.start)high=mid-1;
    else if(index>=g.start+g.count)low=mid+1;
    else return {...g,key};
  }
  return null;
}

export function currentNativeFace(pick,key,groups) {
  if(!pick||pick.key!==key||!Array.isArray(groups))return null;
  const group=groups.find(g=>g.faceId===pick.faceId&&g.start===pick.start&&g.count===pick.count);
  return group?{...group,key}:null;
}
