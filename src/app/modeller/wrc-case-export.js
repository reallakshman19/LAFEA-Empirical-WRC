import {CASE_SCHEMA,SHELL_KEYS,VESSEL_SCHEMA,vesselFromFile} from '../wrc/vessel-model.js';

/** Existing WRC case file contract, not a new solver or project format. */
export function modellerWrcCase(plan,schema){
 if(plan?.state!=='ready'||typeof schema!=='string')throw Error('Existing WRC screen input unavailable');
 const input=plan.input,keys=['P','Vc','Vl','Mc','Ml','Mt'];
 if(!keys.every(k=>Number.isFinite(input.loads?.[k]))||!Number.isFinite(input.attachmentAngle))throw Error('Incomplete signed WRC case or orientation');
 return {schema,case:{allowableS:'',allowableSps:'',...input,title:plan.id,attachmentName:plan.id,loadCases:[{name:plan.caseName||plan.load,loads:{...input.loads}}],activeCase:0},
  modellerSource:{screenId:plan.id,loadId:plan.load,sourceRevision:plan.sourceRevision,thrustBasis:plan.thrustBasis,warning:plan.warning}};
}

export function modellerWrcVessel(plans,sourceRevision){
  if(plans.length<2||!plans[0].hostId||plans.some(p=>p.hostId!==plans[0].hostId)||
    new Set(plans.map(p=>p.attachment)).size!==plans.length)throw Error('Select distinct attachments on the same main pipe.');
  const models=plans.map(plan=>vesselFromFile(modellerWrcCase({...plan,sourceRevision},CASE_SCHEMA)));
  const shell=models[0].shell;
  for(const key of SHELL_KEYS.filter(k=>k!=='title')){
    if(!models.every(model=>JSON.stringify(model.shell[key])===JSON.stringify(shell[key])))
      throw Error('Different '+key+' settings. Use one shared shell basis for the vessel or open the cases separately.');
  }
  return {schema:VESSEL_SCHEMA,vessel:{shell:{...shell,title:'3D modeller vessel'},attachments:models.map(v=>v.attachments[0]),active:0}};
}
