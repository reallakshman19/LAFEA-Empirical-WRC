/** Resolve one source-owned, corroborated inner region, with distinct physical facet identities. */
export function selectInnerPressureRegion(snapshot,bodyId,regionId,observation){
 const owned=(snapshot.regionOwnership??[]).filter(r=>r.id===regionId);
 const mapped=(observation.regions??[]).filter(r=>r.id===regionId);
 if(owned.length!==1||mapped.length!==1)throw Error('Select one unambiguous physical pressure region');
 const o=owned[0],m=mapped[0];
 if(o.target!==bodyId||o.role!=='inner'||o.state!=='mapped'||m.role!=='inner'||!Array.isArray(m.facetIds)||!m.facetIds.length||new Set(m.facetIds).size!==m.facetIds.length||m.facetIds.some(id=>typeof id!=='string'||!id.trim()))throw Error('Choose one current inner pressure intent and corroborated shell region');
 return m;
}
export function retainManualPressure(zones,zone){
 const existing=zones.filter(z=>z.regionId===zone.regionId&&(z.wallSide??'reference')===(zone.wallSide??'reference'));
 const original=existing.length===1?existing[0].modellerSource:null;
 return [...zones.filter(z=>z.regionId!==zone.regionId||(z.wallSide??'reference')!==(zone.wallSide??'reference')),{...zone,...(original?{modellerSource:original}:{})}];
}
