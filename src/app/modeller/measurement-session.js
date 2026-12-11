/** View-only current-native measurement picks, never part of the saved engineering model. */
export function createMeasurementSession(getDocument,getCurrentBody){
 let source=getDocument(),points=[];
 const copy=()=>points.map(p=>({...p,position:[...p.position]}));
 function reset(){source=getDocument();points=[];}
 function refresh(){
  if(source!==getDocument()||points.some(p=>{const b=getCurrentBody(p.id);return !b||b.stale||b.key!==p.key||b.generation!==p.generation;})){reset();return true;}
  return false;
 }
 return {reset,refresh,points:copy,pick(id,key,position,count){
  refresh();
  if(![2,3].includes(count)||!Array.isArray(position)||position.length!==3||!position.every(Number.isFinite))return {accepted:false,reason:'Pick a finite model-space point.'};
  const body=getCurrentBody(id);
  if(!key||!body||body.stale||body.key!==key||!Number.isSafeInteger(body.generation))return {accepted:false,reason:'Pick a current native surface, not an analytic or stale preview.'};
  if(points.length>=count)points=[];
  points.push({id,key,generation:body.generation,position:[...position]});
  return {accepted:true,points:copy()};
 }};
}
/** Reuse GPU data only when currentness and native generation agree as well as geometry identity. */
export function reusableDisplayBody(a,b){
 return a===b||!!(a&&b&&a.kind==='brep'&&b.kind==='brep'&&a.key===b.key&&!!a.stale===!!b.stale&&a.generation===b.generation&&a.mesh===b.mesh);
}
