import {selectInnerPressureRegion} from './region-intent-selection.js';
import {assertLinkedSnapshot} from './linked-source-binding.js';
/** Transfer only explicit engineering definitions to the existing native shell analysis editor.
 * A physical-region pressure is not a uniform pressure or automatic end thrust. */
export function linkedShellMaterial(snapshot,bodyId,review){
  assertLinkedSnapshot(snapshot,review);
  if(!review?.currentSource||review.currentRevision!==snapshot.revision||!review.results.some(r=>r.id===bodyId&&r.bound&&r.state==='audited'))throw Error('Current audited shell source required');
  const matches=(snapshot.assignments??[]).filter(a=>a.target===bodyId);
  if(matches.length!==1||!matches[0].materialId||!matches[0].properties)throw Error('Assign one explicit linked material to this body');
  const a=matches[0],p=a.properties;
  if(!Number.isFinite(p.elasticModulus)||p.elasticModulus<=0||!Number.isFinite(p.poissonRatio)||p.poissonRatio<=-1||p.poissonRatio>=.5||!p.grade?.trim()||!p.source?.trim())throw Error('Invalid referenced material properties');
  return {materialLabel:p.grade+' | '+p.source+' | '+a.materialId,elasticModulus:p.elasticModulus,poissonRatio:p.poissonRatio,nominalThicknessMm:a.thicknessMm,materialId:a.materialId};
}
export function linkedShellPressure(snapshot,bodyId,regionId,observation){
  const review=observation?.review;assertLinkedSnapshot(snapshot,review);
  if(!review?.currentSource||review.currentRevision!==snapshot.revision||!review.results.some(r=>r.id===bodyId&&r.bound&&r.state==='audited'))throw Error('Current audited shell source required');
  selectInnerPressureRegion(snapshot,bodyId,regionId,observation);
  const found=(snapshot.solverIntents??[]).filter(i=>i.regionId===regionId&&i.kind==='pressure-intent');
  if(found.length!==1||found[0].mapping!=='mapped')throw Error('Choose one current inner pressure intent and corroborated shell region');
  const p=found[0];
  if(!Number.isFinite(p.pressureMPa)||p.pressureMPa<0||!['included','excluded','not-applicable'].includes(p.thrustBasis))throw Error('Invalid pressure or thrust basis');
  return {zone:{regionId,pressure:p.pressureMPa,sense:'ALONG_ELEMENT_NORMAL',wallSide:'inner'},intentId:p.id,thrustBasis:p.thrustBasis};
}

/** Preserve the source basis in the editable case, not just a transient toast. */
export function adoptLinkedPressure(bodyCase,transfer,revision,sourceBinding){
  const zone={...transfer.zone,modellerSource:{intentId:transfer.intentId,revision,sourceBinding,thrustBasis:transfer.thrustBasis,pressure:transfer.zone.pressure,regionId:transfer.zone.regionId}};
  return [...(bodyCase.pressureZones??[]).filter(z=>z.regionId!==zone.regionId||(z.wallSide??'reference')!==zone.wallSide),zone];
}
/** Advisory only: manual edits remain legitimate, and no thrust is inferred or removed. */
export function pressureSourceEvidence(bodyCase,revision,sourceBinding){
  const warnings=[],sources=[];
  const thrusts=bodyCase.endThrusts??[];
  for(const z of bodyCase.pressureZones??[]){
    const s=z.modellerSource;if(!s)continue;
    const current=typeof sourceBinding==='string'&&sourceBinding.length>0&&s.sourceBinding===sourceBinding&&s.revision===revision&&s.pressure===z.pressure&&s.regionId===z.regionId&&z.wallSide==='inner'&&z.sense==='ALONG_ELEMENT_NORMAL';
    const state=current?'copied-current-source':'edited-or-stale';
    sources.push({intentId:s.intentId,regionId:z.regionId,sourceRevision:s.revision,sourceBinding:s.sourceBinding,thrustBasis:s.thrustBasis,state});
    if(!current)warnings.push(z.regionId+': copied pressure provenance differs from current case; reconcile the source and thrust basis.');
    if(thrusts.length&&s.thrustBasis!=='excluded')warnings.push(z.regionId+': explicit end thrust coexists with a copied '+s.thrustBasis+' thrust basis; verify no duplicate pressure thrust. No loads removed.');
  }
  return {sources,warnings};
}

/** A unique native end loop and mapped explicit global support are required; a wall face is not an end loop. */
export function linkedShellSupport(snapshot,bodyId,loopId,review){
 assertLinkedSnapshot(snapshot,review);
 if(!review?.currentSource||review.currentRevision!==snapshot.revision)throw Error('Inspect current shell source');
 const result=review.results.find(r=>r.id===bodyId&&r.bound&&r.state==='audited');
 if(!result)throw Error('Inspect current native shell body');
 const regions=(result.audit?.termination?.regionCandidates??[]).filter(r=>r.loopId===loopId&&r.state==='corroborated'&&['start','end'].includes(r.role));
 const candidates=regions.filter(r=>(snapshot.regionOwnership??[]).some(o=>o.id===r.id&&o.target===bodyId&&o.role===r.role&&o.state==='mapped'));
 const intents=(snapshot.solverIntents??[]).filter(i=>i.kind==='support-intent'&&i.frame==='global'&&i.mapping==='mapped'&&candidates.some(r=>r.id===i.regionId));
 if(candidates.length!==1||intents.length!==1||(result.audit?.termination?.regionCandidates??[]).filter(r=>r.id===candidates[0].id&&r.state==='corroborated'&&['start','end'].includes(r.role)).length!==1)throw Error('Select a uniquely corroborated end loop with one mapped global support');
 const i=intents[0];if(!Array.isArray(i.fixed)||new Set(i.fixed).size!==i.fixed.length||i.fixed.some(a=>!['x','y','z'].includes(a)))throw Error('Invalid support translation axes');
 return {condition:i.fixed.length?'translations':'free',fixedTranslations:[...i.fixed],intentId:i.id,regionId:i.regionId};
}
