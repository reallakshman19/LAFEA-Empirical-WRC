import {linkedFeatureChanges} from './assembly-links.js';
import {alignedFootprint} from './rectangular-attachment.js';
import {wrapAngle} from '../sketch/canvas-snap.js';
import {spacingLimit,footprint,edgeGap} from '../wrc/vessel-checks.js';
import {stressMap} from '../wrc/vessel-stressmap.js';
/** Stable document identity, not merely a reusable revision number after reopening. */
export function currentScreenEntries(store,doc){
  return store?.source===doc?store.entries:new Map();
}
export function moveAssembly(doc,link,x,y){
  if(![x,y].every(Number.isFinite)||!(link.hostPath?.params.length>0))throw Error('Invalid attachment movement.');
  const placement=doc.features.find(f=>f.id===link.placement.id);
  if(!placement)throw Error('Attachment was removed.');
  return linkedFeatureChanges(doc,{...placement,params:{...placement.params,station:Math.min(1,Math.max(0,x/link.hostPath.params.length)),azimuth:wrapAngle(y)}});
}
export function supportedFootprint(l){
  return l.placement.params.inclination===0&&(!l.rectangle||!!alignedFootprint(l.rectangle,l.placement.params))&&!l.unresolved;
}
export function spacingRows(cases,links,corrosion){
  if(!cases.length||!Number.isFinite(corrosion)||corrosion<0||corrosion>=cases[0].shellThickness)return {rule:null,pairs:[],excluded:links.map(l=>l.trim.id)};
  const rule=spacingLimit({...cases[0],corrosionAllowance:corrosion}),pairs=[],excluded=[];
  const feet=cases.map((c,i)=>{if(!supportedFootprint(links[i])){excluded.push(links[i].trim.id);return null;}return footprint(c);});
  if(rule)for(let a=0;a<feet.length;a++)for(let b=a+1;b<feet.length;b++){
    if(!feet[a]||!feet[b])continue;
    const gap=edgeGap(feet[a],feet[b],rule.Rm);
    pairs.push({a,b,gap,close:gap<rule.limit,overlap:gap<=0});
  }
  return {rule,pairs,excluded};
}
/** The only map inputs are actual results from the existing WRC screen, bound to this document.
 * Reject mixed pressure/CA or geometry bases instead of inventing a synthetic load case. */
export function mapFromScreens(doc,links,cases,store,layout){
  const entries=currentScreenEntries(store,doc),bases=new Set(),mapCases=[],batches=[],excluded=[];
  for(const [i,l] of links.entries()){
    const expected=l.screens.map(f=>f.id),records=expected.map(id=>entries.get(id));
    const ok=supportedFootprint(l)&&records.length>0&&records.every(r=>r?.result?.ok&&r.plan?.attachment===l.trim.id);
    const same=ok&&records.every(r=>{const p=r.plan.input,c=cases[i];return ['shellOutsideDiameter','shellThickness','cylinderLength','attachmentStation','attachmentAngle','attachmentType'].every(k=>p[k]===c[k])&& (c.attachmentType==='RECTANGULAR'?p.attachmentLength===c.attachmentLength&&p.attachmentWidth===c.attachmentWidth:p.attachmentOutsideDiameter===c.attachmentOutsideDiameter)&&Number(p.padOutsideDiameter||0)===Number(c.padOutsideDiameter||0)&&Number(p.padThickness||0)===Number(c.padThickness||0);});
    const settings=same?new Set(records.map(r=>JSON.stringify([r.plan.input.corrosionAllowance,r.plan.input.designPressure,r.plan.input.pressureStressMethod]))):new Set();
    if(!same||settings.size!==1){mapCases.push({...cases[i],attachmentStation:''});batches.push({cases:[]});excluded.push(l.trim.id);continue;}
    bases.add([...settings][0]);mapCases.push({...records[0].plan.input,attachmentName:l.trim.id});batches.push({cases:records.map(r=>({name:r.plan.id,result:r.result}))});
  }
  if(bases.size>1)return {map:null,excluded:links.map(l=>l.trim.id),reason:'Different shell pressure/corrosion bases; no common estimated map.'};
  return {map:stressMap(mapCases,batches,layout),excluded,reason:''};
}
