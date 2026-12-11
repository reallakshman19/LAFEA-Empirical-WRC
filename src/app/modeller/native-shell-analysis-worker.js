import {prepareNativeShellAnalysis} from './native-shell-analysis.js';
import {calculateLocalShell} from '../../core/local-shell/calculate.js';
self.onmessage=({data})=>{
 try{
  const prepared=prepareNativeShellAnalysis(data.bundle,data.review,data.intent);
  if(data.action==='prepare'){self.postMessage({prepared});return;}
  if(data.action!=='solve')throw Error('Unknown analysis operation');
  const result=calculateLocalShell(prepared.model,{preconditioner:data.intent.preconditioner});
  const row=result.loadCaseResults?.[0];let maximum=null;
  for(const e of row?.elementResults??[])for(const p of e.integrationPoints)for(const s of p.surfaces)if(!maximum||s.vonMises>maximum.vonMises)maximum={elementId:e.elementId,surface:s.surface,integrationPoint:p.integrationPointId,vonMises:s.vonMises};
  self.postMessage({solved:{qualification:result.qualification,maximum,forceEquilibrium:row?.forceEquilibrium,momentEquilibrium:row?.momentEquilibrium,energyQualification:row?.energyQualification,solverEvidence:row?.solverEvidence,modelHash:prepared.model.semanticHash,evidence:prepared.evidence}});
 }catch(error){self.postMessage({error:String(error?.message??error)});}
};
