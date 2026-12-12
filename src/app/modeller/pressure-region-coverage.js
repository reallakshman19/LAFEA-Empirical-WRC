/** Finite reconstructed physical-wall area vs current native region area.
 * Advisory only. The numerical load and user-defined pressure remain unchanged.
 * Neither area agreement nor sampling establishes exact trimmed-domain identity. */
export function pressureRegionCoverage(zones,regions,evidence,areaRelativeTolerance,bodyId){
 const rows=[],warnings=[];
 for(const z of zones){
  if(z.regionId==='whole-body'||!['inner','outer'].includes(z.wallSide))continue;
  const source=(regions??[]).filter(r=>r.id===z.regionId&&r.target===bodyId&&r.role===z.wallSide&&r.state==='mapped');
  const facets=evidence.filter(r=>r.sourceReference==='native-region:'+z.regionId&&r.side===z.wallSide);
  const distinct=new Set(facets.map(r=>r.elementId));
  const area=facets.reduce((s,r)=>s+r.areaMm2,0),reference=source.length===1?source[0].nativeAreaMm2:null;
  const valid=source.length===1&&Number.isFinite(reference)&&reference>0&&facets.length>0&&distinct.size===facets.length&&facets.every(r=>Number.isFinite(r.areaMm2)&&r.areaMm2>0)&&Number.isFinite(area)&&Number.isFinite(areaRelativeTolerance)&&areaRelativeTolerance>0;
  const error=valid?Math.abs(area-reference)/reference:null;
  const state=!valid?'unavailable':error<=areaRelativeTolerance?'within-area-tolerance':'area-discrepancy';
  rows.push({regionId:z.regionId,wallSide:z.wallSide,facets:distinct.size,referenceAreaMm2:reference,loadedAreaMm2:Number.isFinite(area)?area:null,relativeAreaError:error,state});
  if(state!=='within-area-tolerance')warnings.push(z.regionId+' ('+z.wallSide+'): reconstructed pressure area '+state+'; inspect finite facet coverage. Explicit loads retained.');
 }
 return {rows,warnings};
}
