import {isSolid} from './solid-operations.js';
export function connectionInspection(kind,p,inputs){
 if(!Number.isFinite(p.tolerance)||p.tolerance<=0||!Number.isFinite(p.volumeTolerance)||p.volumeTolerance<=0)throw Error('Explicit positive geometry and volume tolerances required');
 if(inputs.length!==2||!inputs.every(isSolid))throw Error('Select two source solids');
 if(kind==='bore-inspection'){
  if(inputs[0].op!=='subtract'||inputs[1].op!=='trim-exterior'||!Number.isFinite(p.probeLength)||p.probeLength<=0)throw Error('Select opened host and trimmed attachment; enter positive probe length');
  return {kind,tolerance:p.tolerance,volumeTolerance:p.volumeTolerance,probeLength:p.probeLength};
 }
 if(inputs[0].op!=='curved-pad'||inputs[1].op!=='trim-exterior')throw Error('Select curved pad and trimmed attachment');
 return {kind,tolerance:p.tolerance,volumeTolerance:p.volumeTolerance};
}
