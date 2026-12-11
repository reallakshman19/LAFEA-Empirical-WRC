/** Transfer only explicit engineering definitions to the existing native shell analysis editor.
 * A physical-region pressure is not a uniform pressure or automatic end thrust. */
export function linkedShellMaterial(snapshot,bodyId,review){
  if(!review?.currentSource||review.currentRevision!==snapshot.revision||!review.results.some(r=>r.id===bodyId&&r.bound&&r.state==='audited'))throw Error('Current audited shell source required');
  const matches=(snapshot.assignments??[]).filter(a=>a.target===bodyId);
  if(matches.length!==1||!matches[0].materialId||!matches[0].properties)throw Error('Assign one explicit linked material to this body');
  const a=matches[0],p=a.properties;
  if(!Number.isFinite(p.elasticModulus)||p.elasticModulus<=0||!Number.isFinite(p.poissonRatio)||p.poissonRatio<=-1||p.poissonRatio>=.5||!p.grade?.trim()||!p.source?.trim())throw Error('Invalid referenced material properties');
  return {materialLabel:p.grade+' | '+p.source+' | '+a.materialId,elasticModulus:p.elasticModulus,poissonRatio:p.poissonRatio,nominalThicknessMm:a.thicknessMm,materialId:a.materialId};
}
export function linkedShellPressure(snapshot,bodyId,regionId,observation){
  const review=observation?.review;
  if(!review?.currentSource||review.currentRevision!==snapshot.revision||!review.results.some(r=>r.id===bodyId&&r.bound&&r.state==='audited'))throw Error('Current audited shell source required');
  const ownership=(snapshot.regionOwnership??[]).find(r=>r.id===regionId&&r.target===bodyId&&r.role==='inner'&&r.state==='mapped');
  const region=observation.regions?.find(r=>r.id===regionId&&r.role==='inner'&&r.facetIds?.length);
  const found=(snapshot.solverIntents??[]).filter(i=>i.regionId===regionId&&i.kind==='pressure-intent');
  if(!ownership||!region||found.length!==1||found[0].mapping!=='mapped')throw Error('Choose one current inner pressure intent and corroborated shell region');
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
