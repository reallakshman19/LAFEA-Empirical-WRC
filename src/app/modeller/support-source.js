/** Source custody for copied boundary intent. Advisory only; never change a user's support. */
const axes=a=>Array.isArray(a)&&a.every(x=>['x','y','z'].includes(x))&&new Set(a).size===a.length?[...a].sort():null;
export function copiedSupport(transfer,bundle,loopId){
 const fixed=axes(transfer.fixedTranslations);
 if(!fixed||transfer.condition!==(fixed.length?'translations':'free')||!bundle.sourceBinding||!Number.isSafeInteger(bundle.sourceRevision)||!loopId||!transfer.intentId||!transfer.regionId)throw Error('Incomplete mapped support source');
 return {intentId:transfer.intentId,regionId:transfer.regionId,bodyId:bundle.bodyId,loopId,sourceBinding:bundle.sourceBinding,revision:bundle.sourceRevision,condition:transfer.condition,fixedTranslations:fixed};
}
export function supportSourceEvidence(boundaries,bundle,review){
 const warnings=[],sources=[];
 const result=review?.results?.find(r=>r.id===bundle.bodyId&&r.bound&&r.state==='audited');
 for(const a of boundaries){
  const s=a.modellerSupport;if(!s)continue;
  const actual=axes(a.condition==='free'?[]:a.fixedTranslations),expected=axes(s.fixedTranslations);
  const corroborated=(result?.audit?.termination?.regionCandidates??[]).filter(r=>r.loopId===a.loopId&&r.state==='corroborated'&&['start','end'].includes(r.role));
  const current=!!review?.currentSource&&review.currentRevision===bundle.sourceRevision&&s.sourceBinding===bundle.sourceBinding&&!!bundle.sourceBinding&&s.revision===bundle.sourceRevision&&s.bodyId===bundle.bodyId&&s.condition===a.condition&&actual!==null&&expected!==null&&JSON.stringify(actual)===JSON.stringify(expected)&&corroborated.length===1&&corroborated[0].id===s.regionId&&(result.audit.termination.regionCandidates??[]).filter(r=>r.id===s.regionId&&r.state==='corroborated'&&['start','end'].includes(r.role)).length===1;
  const state=current?'copied-current-source':'edited-or-stale';
  sources.push({intentId:s.intentId,regionId:s.regionId,originalLoopId:s.loopId,loopId:a.loopId,state,sourceRevision:s.revision});
  if(!current)warnings.push(a.loopId+': copied support differs from current source or boundary; review the explicit restraints. No conditions changed.');
 }
 return {sources,warnings};
}
