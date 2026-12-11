/** Common native CAD station identity. Corroborate within each body using its
 * own CAD tolerance, then check the physical inter-body offset separately.
 * A plan ID associates receipts; it is not a cryptographic signature. */
const point=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
function checkedIds(trace,stations){
 const identity=trace.commonStationIdentity,n=stations.length,tol=trace.toleranceMm;
 if(!identity||typeof identity.planId!=='string'||!identity.planId||!Number.isFinite(tol)||tol<=0||n<3||!Array.isArray(identity.witnesses)||identity.witnesses.length!==n||!identity.witnesses.every(point)||!Array.isArray(identity.nodeIds)||identity.nodeIds.length!==n)return null;
 if(stations.some(p=>!Array.isArray(p)||p.length!==4||!Number.isSafeInteger(p[0])||!point(p.slice(1)))||new Set(stations.map(p=>p[0])).size!==n)return null;
 let ids=null;
 for(let shift=0;shift<n;shift++){
  if(distance(identity.witnesses[0],stations[shift].slice(1))>tol)continue;
  for(const direction of [1,-1]){
   const order=Array.from({length:n},(_,i)=>(shift+direction*i+n)%n);
   if(order.some((j,i)=>distance(identity.witnesses[i],stations[j].slice(1))>tol))continue;
   if(ids)return null;
   ids=order.map(j=>stations[j][0]);
  }
 }
 return ids&&ids.every((id,i)=>id===identity.nodeIds[i])?ids:null;
}
export function indexedNativePair(ra,rb,a,b,limit){
 if(!Number.isFinite(limit)||limit<=0||a.length!==b.length)return null;
 const ia=checkedIds(ra,a),ib=checkedIds(rb,b);
 if(!ia||!ib||ra.commonStationIdentity.planId!==rb.commonStationIdentity.planId)return null;
 const byB=new Map(b.map(p=>[p[0],p.slice(1)])),partner=new Map(ia.map((id,i)=>[id,ib[i]]));
 const stationPairs=a.map(p=>[p[0],partner.get(p[0])]);
 const maxActualOffsetMm=Math.max(...a.map(p=>distance(p.slice(1),byB.get(partner.get(p[0])))));
 return Number.isFinite(maxActualOffsetMm)&&maxActualOffsetMm<=limit?{stationPairs,maxActualOffsetMm,pairingMethod:'common-cad-station-index'}:null;
}
