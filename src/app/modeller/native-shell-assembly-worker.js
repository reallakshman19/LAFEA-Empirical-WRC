import {proposeBatchRemesh} from './native-shell-workspace.js';
import {assemblyFacetResults} from './native-shell-result-map.js';
import {proposeCommonShellTrace} from './common-shell-refinement.js';
import {inspectShellAssembly,buildNativeShellAssembly} from './native-shell-assembly.js';
import {solveOffsetShellCases} from './physical-shell-solve.js';
import {calculateLocalShell} from '../../core/local-shell/calculate.js';
self.onmessage=({data})=>{
 try{
  const {workspace,current,tolerances,action}=data;
  if(action==='refine'){self.postMessage({refinement:proposeCommonShellTrace(workspace,current,tolerances,data.settings)});return;}
  const observed=inspectShellAssembly(workspace,current,tolerances);
  if(action==='remesh'){
   const replacements=data.settings.replacements;
   const fresh=inspectShellAssembly({...workspace,bodies:replacements.map(bundle=>({bundle,intent:{boundaries:[]}}))},current,tolerances);
   self.postMessage({remesh:proposeBatchRemesh(workspace,replacements,observed,fresh,data.settings.tolerance)});return;
  }
  if(action==='inspect'){self.postMessage({observed});return;}
  const prepared=buildNativeShellAssembly(workspace,current,tolerances,observed);
  if(action==='prepare'){self.postMessage({prepared});return;}
  if(action!=='solve')throw Error('Unknown assembly action');
  let solved;
  if(prepared.pairs.length)solved=solveOffsetShellCases(prepared.model,prepared.pairs,prepared.fixedIds,prepared.tolerance);
  else {const result=calculateLocalShell(prepared.model,{preconditioner:workspace.preconditioner});solved={qualification:result.qualification,loadCaseResults:result.loadCaseResults};}
  self.postMessage({solved,bodyResults:assemblyFacetResults(solved),modelHash:prepared.model.semanticHash,jointEvidence:prepared.jointEvidence,evidence:prepared.evidence,limitations:prepared.limitations});
 }catch(error){self.postMessage({error:String(error?.message??error)});}
};
