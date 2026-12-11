import {buildAssembly} from './assembly-recipes.js';
import {createDocument,createEvaluator} from './document.js';
import {operations} from './analytic-operations.js';
import {wrcAllowableInputs} from './wrc-screen.js';
import {mountPipeCatalogue,pipeCatalogueRow} from './pipe-catalogue.js';

export const TEMPLATE_FAMILIES=Object.freeze({
  'nozzle-on-pipe':{host:'pipe',recipe:'cylinder-nozzle',nozzle:true},
  'trunnion-on-pipe':{host:'pipe',recipe:'pipe-trunnion',nozzle:false},
  'trunnion-on-elbow':{host:'elbow',recipe:'elbow-trunnion',nozzle:false},
  'nozzle-on-sphere':{host:'sphere',recipe:'sphere-nozzle',nozzle:true}
});
const feature=(id,op,params={},inputs=[])=>({id,op,params,inputs});
export function engineeringTemplate(family,p){
  const spec=TEMPLATE_FAMILIES[family];if(!spec)throw Error('Select a template');
  const number=k=>{if(typeof p[k]!=='number'||!Number.isFinite(p[k]))throw Error('Enter '+k);return p[k];};
  const positive=k=>{const n=number(k);if(n<=0)throw Error(k+' must be positive');return n;};
  const hostRadius=positive('hostOD')/2,thickness=positive('hostWall'),radius=positive('attachmentOD')/2;
  if(thickness>=hostRadius||radius>=hostRadius)throw Error('Shell and attachment dimensions are incompatible');
  const host=spec.host,section=host+'-section',path=host+'-path';
  const hostFeatures=host==='sphere'?[feature(host,'sphere-shell',{outerRadius:hostRadius,thickness})]:
    [feature(section,'annulus',{outerRadius:hostRadius,thickness}),feature(path,host==='pipe'?'line-path':'arc-path',host==='pipe'?{length:positive('hostLength')}:{radius:positive('bendRadius'),angle:positive('bendAngle')}),feature(host,'sweep-annulus',{},[section,path])];
  const hostCatalog=p.hostCatalogue?pipeCatalogueRow(p.hostCatalogue.nps,p.hostCatalogue.schedule):null;
  if(hostCatalog&&host!=='sphere'&&hostCatalog.odMm===p.hostOD&&hostCatalog.thicknessMm===p.hostWall)hostFeatures[0].params.catalogueSource=hostCatalog;
  const evaluated=createEvaluator(operations).evaluate(createDocument(hostFeatures,0));
  if(evaluated.diagnostics.size)throw Error([...evaluated.diagnostics.values()].join('; '));
  const offset=number('overlap');if(offset<=0)throw Error('Enter positive overlap into the host');
  const prefix=String(p.prefix??'').trim();if(!prefix)throw Error('Enter attachment name');
  const construction=spec.nozzle?'hollow':p.construction;
  if(!['solid','hollow'].includes(construction))throw Error('Choose construction');
  const recipe=buildAssembly({kind:spec.recipe,host,prefix,station:number('station'),azimuth:host==='elbow'?0:number('azimuth'),offset:-offset,inclination:0,roll:0,radius,length:positive('projection')+offset,section:construction,...(construction==='hollow'?{thickness:positive('attachmentWall')}:{}),pad:'no'},hostFeatures,evaluated.values);
  const attachmentCatalog=p.attachmentCatalogue?pipeCatalogueRow(p.attachmentCatalogue.nps,p.attachmentCatalogue.schedule):null;
  if(attachmentCatalog&&construction==='hollow'&&attachmentCatalog.odMm===p.attachmentOD&&attachmentCatalog.thicknessMm===p.attachmentWall){const section=recipe.features.find(f=>f.op==='annulus');if(section)section.params.catalogueSource=attachmentCatalog;}
  if(!['fillet','groove'].includes(p.weldType))throw Error('Choose weld type');
  const weld=prefix+'-weld',load=prefix+'-load';
  const loads=Object.fromEntries(['Fx','Fy','Fz','Mx','My','Mz'].map(k=>[k,number(k)]));
  const result=[...hostFeatures,...recipe.features,feature(weld,'weld-interface',{intent:recipe.intent,weldType:p.weldType,size:positive('weldSize'),tolerance:positive('tolerance')},[recipe.attachment,recipe.host]),feature(load,'local-load',{frame:'attachment',forceUnit:'N',momentUnit:'N·mm',...loads,rx:0,ry:0,rz:0},[weld])];
  if(host==='pipe'){
    const pressure=number('pressure'),ca=number('corrosionAllowance');
    if(pressure<0||ca<0||ca>=thickness)throw Error('Pressure or corrosion allowance is invalid');
    if(!['included','excluded','not-applicable'].includes(p.thrustBasis)||!['THIN','LAME'].includes(p.pressureMethod)||!['LINEAR_GAMMA','LOG_GAMMA'].includes(p.coordinate))throw Error('Choose WRC assumptions');
    result.push(feature(prefix+'-wrc','wrc-screen',{designPressure:pressure,corrosionAllowance:ca,pressureStressMethod:p.pressureMethod,coordinate:p.coordinate,thrustBasis:p.thrustBasis,Kn:positive('Kn'),Kb:positive('Kb'),...wrcAllowableInputs(p)},[load]));
  }
  if(p.createRegions===true){
    for(const role of ['inner','outer',...(host==='sphere'?[]:['start','end'])])result.push(feature(prefix+'-host-'+role,'engineering-region',{family:host,role,tolerance:positive('tolerance')},[recipe.host,host]));
  }
  return createDocument(result,0);
}
const labels={hostOD:'Host outside diameter (mm)',hostWall:'Host wall (mm)',hostLength:'Host length (mm)',bendRadius:'Bend centreline radius (mm)',bendAngle:'Bend angle (deg)',attachmentOD:'Attachment OD (mm)',attachmentWall:'Attachment wall (mm)',projection:'Projection (mm)',overlap:'Overlap into host (mm)',station:'Host station (0–1)',azimuth:'Azimuth (deg)',weldSize:'Weld size (mm)',tolerance:'Geometry tolerance (mm)',Fx:'Fx (N)',Fy:'Fy (N)',Fz:'Fz (N)',Mx:'Mx (N mm)',My:'My (N mm)',Mz:'Mz (N mm)',pressure:'Pressure (MPa)',corrosionAllowance:'Corrosion allowance (mm)',Kn:'Membrane SCF Kn',Kb:'Bending SCF Kb'};
export function mountEngineeringTemplate(host,{create}){
  const details=document.createElement('details'),summary=document.createElement('summary'),family=document.createElement('select'),inputs=document.createElement('div'),status=document.createElement('p'),button=document.createElement('button');
  summary.textContent='New model from engineering template';family.setAttribute('aria-label','Engineering template');family.add(new Option('Select template',''));
  for(const key of Object.keys(TEMPLATE_FAMILIES))family.add(new Option(key.replaceAll('-',' '),key));
  button.type='button';button.textContent='Create template model';status.setAttribute('role','status');details.append(summary,family,inputs,button,status);host.prepend(details);
  let hostCatalogue=()=>null,attachmentCatalogue=()=>null;
  function rebuild(){
    hostCatalogue=()=>null;attachmentCatalogue=()=>null;
    inputs.replaceChildren();const spec=TEMPLATE_FAMILIES[family.value];if(!spec)return;
    const add=(key,label,choices)=>{const row=document.createElement('label'),el=document.createElement(choices?'select':'input');row.textContent=label;el.name=key;if(choices){el.add(new Option('Select',''));for(const choice of choices)el.add(new Option(choice,choice));}else{el.type=key==='prefix'?'text':'number';if(el.type==='number')el.step='any';}row.append(el);inputs.append(row);};
    add('prefix','Attachment name');
    const keys=['hostOD','hostWall',...(spec.host==='pipe'?['hostLength']:spec.host==='elbow'?['bendRadius','bendAngle']:[]),'attachmentOD','attachmentWall','projection','overlap','station',...(spec.host==='elbow'?[]:['azimuth']),'weldSize','tolerance','Fx','Fy','Fz','Mx','My','Mz'];
    if(spec.host==='elbow'){const note=document.createElement('p');note.textContent='Extrados placement (0 degrees)';inputs.append(note);}
    if(!spec.nozzle)add('construction','Construction',['solid','hollow']);
    for(const key of keys)add(key,labels[key]);
    if(spec.host!=='sphere')hostCatalogue=mountPipeCatalogue(inputs,inputs.querySelector('[name=hostOD]'),inputs.querySelector('[name=hostWall]'),'Host NPS / schedule');
    attachmentCatalogue=mountPipeCatalogue(inputs,inputs.querySelector('[name=attachmentOD]'),inputs.querySelector('[name=attachmentWall]'),'Hollow attachment NPS / schedule');
    add('weldType','Weld type',['fillet','groove']);
    add('createRegions','Create physical host region references',['yes','no']);
    if(spec.host==='pipe'){for(const key of ['pressure','corrosionAllowance','Kn','Kb'])add(key,labels[key]);add('pressureMethod','Pressure stress method',['THIN','LAME']);add('coordinate','Gamma interpolation',['LINEAR_GAMMA','LOG_GAMMA']);add('thrustBasis','Pressure thrust',['included','excluded','not-applicable']);add('allowableS','Allowable S (MPa, optional)');add('allowableSps','Secondary limit SPS (MPa, blank uses calculator 3S rule)');add('bendingClass','WRC bending classification',['Q','PB']);const note=document.createElement('p');note.textContent='Optional screening only. Q = secondary bending; PB = primary bending. Leave S blank to calculate stresses without an allowables check.';inputs.append(note);}
  }
  family.addEventListener('change',rebuild);
  button.onclick=()=>{try{const p=Object.fromEntries([...inputs.querySelectorAll('input,select')].map(el=>[el.name,el.type==='number'?(el.value.trim()?Number(el.value):['allowableS','allowableSps'].includes(el.name)?'':NaN):el.value]));p.hostCatalogue=hostCatalogue();p.attachmentCatalogue=attachmentCatalogue();p.createRegions=p.createRegions==='yes';const model=engineeringTemplate(family.value,p);if(globalThis.confirm&&!globalThis.confirm('Replace current model? Save first if needed.'))return;create(model);status.textContent='Template created';details.open=false;}catch(error){status.textContent=error.message;}};
}
