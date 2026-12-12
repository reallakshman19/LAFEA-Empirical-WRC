/** Retain exact material-copy provenance without overriding user-edited solver inputs. */
const valid=(e,nu)=>Number.isFinite(e)&&e>0&&Number.isFinite(nu)&&nu>-1&&nu<.5;
export function copiedMaterial(material,bundle){
 if(!material.materialId||!material.materialLabel?.trim()||!valid(material.elasticModulus,material.poissonRatio)||!bundle.bodyId||!bundle.sourceBinding||!Number.isSafeInteger(bundle.sourceRevision))throw Error('Incomplete linked material source');
 return {materialId:material.materialId,materialLabel:material.materialLabel,elasticModulus:material.elasticModulus,poissonRatio:material.poissonRatio,bodyId:bundle.bodyId,sourceBinding:bundle.sourceBinding,revision:bundle.sourceRevision};
}
export function materialSourceEvidence(intent,bundle,review){
 const source=intent.modellerMaterial;
 if(!source)return {source:null,warnings:[]};
 const current=review?.currentSource===true&&review.currentRevision===bundle.sourceRevision&&review.results?.some(r=>r.id===bundle.bodyId&&r.bound&&r.state==='audited')&&source.bodyId===bundle.bodyId&&!!bundle.sourceBinding&&source.sourceBinding===bundle.sourceBinding&&source.revision===bundle.sourceRevision&&source.materialLabel===intent.materialLabel&&source.elasticModulus===intent.elasticModulus&&source.poissonRatio===intent.poissonRatio&&valid(intent.elasticModulus,intent.poissonRatio);
 return {source:{...source,state:current?'copied-current-source':'edited-or-stale'},warnings:current?[]:['Copied material differs from current source or explicit properties; review the material basis. User inputs and native wall thickness retained.']};
}
