/** Map canonical namespaced element IDs to original returned mesh facet ordinals. */
export function assemblyFacetResults(solved){
 const cases=Array.isArray(solved)?solved:solved.loadCaseResults??[];
 return cases.map(c=>{
  const peaks=c.facetPeaks??(c.elementResults??[]).map(e=>[e.elementId,e.integrationPoints.reduce((m,p)=>p.surfaces.reduce((v,s)=>Math.max(v,s.vonMises),m),-Infinity)]);
  const bodies=new Map();
  for(const [key,stress] of peaks){
   const [body,id]=JSON.parse(key),match=/^facet-(\d+)$/.exec(id);
   if(!match||!Number.isFinite(stress))continue;
   if(!bodies.has(body))bodies.set(body,[]);
   bodies.get(body).push({index:Number(match[1]),stress});
  }
  return {caseId:c.loadCaseId,bodies:[...bodies].map(([bodyId,facets])=>({bodyId,facets,maximum:facets.reduce((a,b)=>a.stress>=b.stress?a:b)}))};
 });
}
export function selectQualityFacets(bundle,quality,threshold){
 if(!Number.isFinite(threshold)||threshold<=0||threshold>1)throw Error('Enter quality threshold in (0,1]');
 if(!quality||quality.length!==bundle.triangles.length)throw Error('Inspect current mesh quality first');
 let minimum=Infinity;const indices=[];
 for(let i=0;i<quality.length;i++){const q=quality[i];if(!Number.isFinite(q))continue;minimum=Math.min(minimum,q);if(q<threshold)indices.push(i);}
 return {indices,minimum:Number.isFinite(minimum)?minimum:null,total:quality.length};
}
