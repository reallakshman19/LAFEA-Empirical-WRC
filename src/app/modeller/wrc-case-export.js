/** Existing WRC case file contract, not a new solver or project format. */
export function modellerWrcCase(plan,schema){
 if(plan?.state!=='ready'||typeof schema!=='string')throw Error('Existing WRC screen input unavailable');
 const input=plan.input,keys=['P','Vc','Vl','Mc','Ml','Mt'];
 if(!keys.every(k=>Number.isFinite(input.loads?.[k]))||!Number.isFinite(input.attachmentAngle))throw Error('Incomplete signed WRC case or orientation');
 return {schema,case:{...input,title:plan.id,attachmentName:plan.id,allowableS:'',allowableSps:'',loadCases:[{name:plan.load,loads:{...input.loads}}],activeCase:0},
  modellerSource:{screenId:plan.id,loadId:plan.load,sourceRevision:plan.sourceRevision,thrustBasis:plan.thrustBasis,warning:plan.warning}};
}
