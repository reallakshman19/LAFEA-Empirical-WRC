import {preparePhysicalShell} from './physical-shell.js';
import {extendToHost} from './physical-shell-host.js';
import {onAttachment} from './local-loads.js';

/** The whole host with its attachment, the typed load reversed onto the attachment. beyond: { start, end } mm, else the feature's own.
 * Generate on explicit request; do not regenerate a mesh on every load-only edit. */
export function buildPhysicalShell(plan,beyond=null){
  if(plan.frameWarning)throw Error(plan.frameWarning);
  if(!plan.placement||!plan.load)throw Error('Local shell source unavailable');
  const {host,placement,settings,worldFrame}=plan,straight=settings.beyondEnds??0;
  const load=plan.load.state==='mapped'?{...plan.load,global:onAttachment(plan.load.global)}:plan.load;
  const patch=preparePhysicalShell(host,placement,plan.tube,plan.intent,load,settings,worldFrame);
  return {...extendToHost(patch,{host,placement,settings,worldFrame,beyond:beyond??{start:straight,end:straight}}),sourceIds:plan.sourceIds,physicalBodyIds:plan.physicalBodyIds,sourceRevision:plan.sourceRevision,engineering:plan.engineering};
}
