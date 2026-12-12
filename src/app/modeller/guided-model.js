import { engineeringTemplate, TEMPLATE_FAMILIES } from './engineering-template.js';
import { mountPipeCatalogue } from './pipe-catalogue.js';

const pick = (name, label, options, optional = false) => ({ name, label, options, optional });
const num = (name, label, min, optional = false) => ({ name, label, min, optional });
const yesNo = [['yes','Yes'],['no','No']];
const names = {'nozzle-on-pipe':'Nozzle through a straight pipe wall','trunnion-on-pipe':'Trunnion on a straight pipe','trunnion-on-elbow':'Trunnion on a pipe bend','nozzle-on-sphere':'Nozzle on a spherical shell','trunnion-on-ellipsoidal-head':'Trunnion at an ellipsoidal head crown','rectangular-lug-on-pipe':'Rectangular lug footprint on a straight pipe'};
const loads = [
  num('Fx','Axial force Fx (N)'),num('Fy','Around-the-pipe force Fy (N)'),num('Fz','Outward force Fz (N)'),
  num('Mx','Moment about the axial direction Mx (N·mm)'),num('My','Moment about the around-the-pipe direction My (N·mm)'),num('Mz','Twisting moment Mz (N·mm)'),
];
const process = [
  num('pressure','Internal design pressure (MPa)',0),num('corrosionAllowance','Corrosion allowance (mm)',0),
  pick('thrustBasis','Do the entered nozzle loads include pressure thrust?',[['included','Yes — already included'],['excluded','No — excluded; review separately'],['not-applicable','Not applicable']]),
  pick('pressureMethod','Pressure stress method',[['THIN','Thin-wall membrane'],['LAME','Thick-wall (Lamé)']]),
  pick('coordinate','WRC chart interpolation',[['LINEAR_GAMMA','Linear in gamma'],['LOG_GAMMA','Logarithmic in gamma']]),
  num('Kn','Membrane stress factor Kn',0),num('Kb','Bending stress factor Kb',0),
  num('allowableS','Allowable stress S (MPa, optional)',0,true),num('allowableSps','Secondary limit SPS (MPa, optional)',0,true),
  pick('bendingClass','Bending stress classification',[['Q','Secondary bending (Q)'],['PB','Primary bending (Pb)']],true),
];
const advancedKeys = new Set(['pressureMethod','coordinate','Kn','Kb','allowableS','allowableSps','bendingClass']);
function el(tag,text){const node=document.createElement(tag);if(text!=null)node.textContent=text;return node;}
function axisGuide(mode){
  const figure=el('figure');figure.className='guided-axis';
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 330 110');svg.setAttribute('aria-hidden','true');
  svg.innerHTML=mode==='load'
    ? '<path d="M86 85H245l-8 -5m8 5 -8 5M86 85V18l-5 8m5-8 5 8M86 85 40 55l9 1m-9-1 3 8"/><text x="250" y="90">+Fx along pipe</text><text x="98" y="27">+Fz out of shell</text><text x="5" y="47">+Fy around</text>'
    : '<circle cx="85" cy="58" r="42"/><path d="M85 58h75m-75 0V10m30 48a30 30 0 0 0-30-30m0 0 7 5m-7-5 7-4"/><text x="171" y="63">0° / +X</text><text x="95" y="18">90° / +Y</text>';
  figure.append(svg,el('figcaption',mode==='load'?'Signed attachment axes (schematic)':'Angle around the shell, viewed in the global XY plane'));
  return figure;
}
function button(text,fn){const b=el('button',text);b.type='button';b.onclick=fn;return b;}

export function mountGuidedModel(host,{create,hasModel,getPipe,append}){
  const dialog=el('dialog');dialog.className='guided-model';dialog.setAttribute('aria-labelledby','guided-model-title');
  const title=el('h2','Build a 3D model');title.id='guided-model-title';
  const stepHeading=el('h3'), steps=el('ol'), body=el('div'), actions=el('div'), status=el('p');
  steps.className='guided-steps';body.className='guided-body';actions.className='guided-actions';status.setAttribute('role','status');
  dialog.append(title,steps,stepHeading,body,status,actions);
  const start=button('Start guided model',()=>{target=null;step=0;family='';vals={};catalogueData={};geometryOnly=false;title.textContent='Build a 3D model';dialog.showModal();render();});start.className='guided-start';
  const extend=button('Add attachment to main pipe',()=>{
    const pipe=getPipe();
    if(!pipe){start.focus();return;}
    target=pipe;step=0;family='';vals={};catalogueData={};geometryOnly=false;title.textContent='Add an attachment';dialog.showModal();render();
  });
  extend.hidden=true;host.prepend(start,extend);document.body.append(dialog);
  const stepNames=['Build geometry','Enter loads & pressure','Review & create'];
  let step=0,family='',geometryOnly=false,vals={},thisControls=[],target=null;
  let hostCatalogue=()=>null,attachmentCatalogue=()=>null,catalogueData={};
  const input=(field,target,value=vals[field.name])=>{
    const row=el('label',field.label),c=el(field.options?'select':'input');
    row.className='guided-field';c.name=field.name;
    if(field.options){
      c.add(new Option(field.optional?'Not specified':'Choose…',''));
      for(const [v,t] of field.options)c.add(new Option(t,v));
    }else{
      c.type=field.name==='prefix'?'text':'number';
      if(c.type==='number'){c.step='any';if(field.min!=null)c.min=String(field.min);}
    }
    c.value=value??'';c.required=!field.optional;row.append(c);target.append(row);thisControls.push([field,c]);return c;
  };
  function readStep(validate=false){
    for(const [f,c] of thisControls){
      vals[f.name]=c.value;
      if(validate&&!c.checkValidity()){
        c.closest('details')?.setAttribute('open','');c.reportValidity();throw Error('Check '+f.label+'.');
      }
    }
    if(step===0){
      if(validate&&!family)throw Error('Choose the geometry to model.');
      catalogueData={hostCatalogue:hostCatalogue(),attachmentCatalogue:attachmentCatalogue()};
    }
  }
  function geometry(){
    const selector=el('label','Geometry type'), select=el('select');select.add(new Option('Choose…',''));
    for(const key of Object.keys(TEMPLATE_FAMILIES).filter(k=>!target||TEMPLATE_FAMILIES[k].host==='pipe'))select.add(new Option(names[key]??key,key));
    select.value=family;selector.append(select);body.append(selector);
    select.onchange=()=>{const updated=select.value;family=updated;vals=target?{hostOD:String(target.od),hostWall:String(target.wall),hostLength:String(target.length)}:{};catalogueData={};geometryOnly=false;render();body.querySelector('select')?.focus();};
    const spec=TEMPLATE_FAMILIES[family];if(!spec)return;
    const purpose=el('label','Build geometry only (no load case or WRC result)'),check=el('input');check.type='checkbox';check.checked=geometryOnly;
    check.onchange=()=>{geometryOnly=check.checked;};purpose.append(check);body.append(purpose);
    if(spec.host==='elbow')body.append(el('p','Elbow geometry and local loads can be modelled. This workflow does not calculate WRC on an elbow.'));
    input({name:'prefix',label:'Attachment name'},body);
    const hostGroup=el('fieldset');hostGroup.append(el('legend','Main pipe or shell'));body.append(hostGroup);
    const outside=input(num('hostOD','Outside diameter (mm)',0),hostGroup), wall=input(num('hostWall','Wall thickness (mm)',0),hostGroup);
    if(spec.host==='pipe'){
      const length=input(num('hostLength','Length of main pipe (mm)',0),hostGroup);
      if(target){outside.readOnly=true;wall.readOnly=true;length.readOnly=true;hostGroup.append(el('p','Using the dimensions of the current main pipe.'));}
    }
    if(spec.host==='ellipsoid'){
      for(const f of [num('outerDepth','Outside head depth (mm)',0),num('innerRimDiameter','Inside rim diameter (mm)',0),num('innerDepth','Inside head depth (mm)',0)])input(f,hostGroup);
      hostGroup.append(el('p','The inside crown radius is calculated from the inner ellipse. Wall thickness here means the difference in depths at the crown.'));
    }
    if(spec.host==='elbow'){
      input(num('bendRadius','Bend centreline radius (mm)',0),hostGroup);input(num('bendAngle','Bend angle (°)',0),hostGroup);
    }
    hostCatalogue=spec.section3||target?()=>null:mountPipeCatalogue(hostGroup,outside,wall,'Main pipe size / schedule');
    const att=el('fieldset');att.append(el('legend','Attachment and location'));body.append(att);
    if(spec.rectangular){
      input(num('attachmentLength','Footprint length along the pipe (mm)',0),att);
      input(num('attachmentWidth','Footprint width around the pipe (mm)',0),att);
      att.append(el('p','This solid represents the loaded footprint, not a lifting-eye or weld qualification model.'));
    }else{
      const construction=spec.nozzle?null:input(pick('construction','Attachment construction',[['solid','Solid'],['hollow','Hollow']]),att);
      const a=input(num('attachmentOD','Attachment outside diameter (mm)',0),att);
      const t=input(num('attachmentWall','Attachment wall thickness (mm)',0,Boolean(construction)),att);
      attachmentCatalogue=mountPipeCatalogue(att,a,t,'Attachment pipe size / schedule');
      if(spec.host==='pipe'){
        const pad=el('details');pad.append(el('summary','Reinforcing pad (optional)'));
        input(num('padOutsideDiameter','Pad outside diameter (mm)',0,true),pad);
        input(num('padThickness','Pad thickness (mm)',0,true),pad);
        pad.append(el('p','Enter both dimensions to model a pad, or leave both blank.'));att.append(pad);
      }
    }
    for(const [group,choice] of [[hostGroup,catalogueData.hostCatalogue],[att,catalogueData.attachmentCatalogue]]){
      const selector=group.querySelector('select[aria-label$="(optional)"]');
      if(selector&&choice)selector.value=JSON.stringify([choice.nps,choice.schedule]);
    }
    for(const f of [num('projection','Length extending outside shell (mm)',0),num('overlap','Overlap before trimming (mm)',0),
      ...(spec.host==='ellipsoid'?[]:[num('station',spec.host==='pipe'?'Distance from start of main pipe (mm)':'Position from north pole (0) to south pole (1)',0)])])input(f,att);
    if(spec.host==='ellipsoid')att.append(el('p','Location: crown only. The modeller does not assume a single curvature radius away from the crown.'));
    if(spec.host!=='elbow')input(num('azimuth','Angle around the shell (°)'),att);
    if(spec.host!=='elbow'){
      att.append(axisGuide('angle'));
      if(spec.host==='pipe')att.append(el('p','For a straight pipe the long axis is +Z.'));
    }
    const connection=el('fieldset');connection.append(el('legend','Connection'));body.append(connection);
    for(const f of [pick('weldType','Weld type',[['fillet','Fillet'],['groove','Groove']]),num('weldSize','Weld size (mm)',0)])input(f,connection);
    const advanced=el('details');advanced.append(el('summary','Geometry settings (required)'));
    input(num('tolerance','Geometry tolerance for the weld interface (mm)',0),advanced);
    input(pick('createRegions','Create named interior and exterior surface references?',yesNo),advanced);
    body.append(advanced);
  }
  function conditions(){
    const spec=TEMPLATE_FAMILIES[family];
    const f=el('fieldset');f.append(el('legend','Six signed resultants at the attachment'));
    f.append(el('p',spec.section3?'Use the WRC Section 3 signs at this attachment: positive P points inward. Enter every component, using zero where not applied.':spec.host==='pipe'?'+Fx follows the main pipe toward its far end; +Fz points out of the shell; +Fy follows +Fz × +Fx. Positive moments follow the right-hand rule. Enter 0 for any unused component.':'Use the attachment’s local axes for these loads. Positive moments follow the right-hand rule. Enter 0 for unused components.'));
    if(spec.host==='pipe')f.append(axisGuide('load'));
    input(pick('forceUnit','Force unit',[['N','N'],['kN','kN']]),f);
    input(pick('momentUnit','Moment unit',[['N·mm','N·mm'],['N·m','N·m'],['kN·m','kN·m']]),f);
    if(spec.section3){for(const key of ['P','V1','V2','M1','M2','MT'])input(num(key,'WRC Section 3 '+key),f);}
    else for(const field of loads){
      const label=field.label.replace(/ \((N|N·mm)\)$/,'');
      input({...field,label:spec.host==='pipe'?label:label.replace(/^(Axial|Around-the-pipe|Outward) force /,'Local force ').replace(/^Moment about.* (Mx|My)/,'Local moment $1')},f);
    }
    body.append(f);
    if(spec.host==='pipe'||spec.section3){
      const p=el('fieldset');p.append(el('legend','Pressure and wall basis'));body.append(p);
      for(const field of process.filter(f=>!advancedKeys.has(f.name)))input(field,p);
      const advanced=el('details');advanced.append(el('summary','WRC method settings and optional allowables'));
      for(const field of process.filter(f=>advancedKeys.has(f.name)))input(field,advanced);
      advanced.append(el('p','Enter allowable S and the bending classification only for an allowables check. Leaving SPS blank uses the calculator’s stated 3S rule. Nothing is inferred for pressure thrust.'));
      body.append(advanced);
    }
  }
  function review(){
    const f=el('dl');for(const [key,label] of [['prefix','Attachment'],['hostOD','Main outside diameter (mm)'],['hostWall','Main wall (mm)'],['hostLength','Main pipe length (mm)'],
      ['station',TEMPLATE_FAMILIES[family].host==='pipe'?'Distance from pipe start (mm)':'Position along the shell (0–1)'],['azimuth','Angle (°)'],
      ['attachmentOD','Attachment outside diameter (mm)'],['attachmentWall','Attachment wall (mm)'],['attachmentLength','Footprint length (mm)'],
      ['attachmentWidth','Footprint width (mm)'],['padOutsideDiameter','Pad outside diameter (mm)'],['padThickness','Pad thickness (mm)'],
      ['forceUnit','Force unit'],['momentUnit','Moment unit'],...['Fx','Fy','Fz','Mx','My','Mz','P','V1','V2','M1','M2','MT'].map(key=>[key,key]),
      ['pressure','Internal pressure (MPa)'],['corrosionAllowance','Corrosion allowance (mm)'],['thrustBasis','Entered pressure thrust'],
      ['pressureMethod','Pressure stress method'],['coordinate','WRC chart interpolation'],['Kn','Membrane factor Kn'],['Kb','Bending factor Kb'],
      ['allowableS','Allowable S (MPa)'],['allowableSps','Secondary limit SPS (MPa)'],['bendingClass','Bending classification']]){
      if(vals[key]!=null&&vals[key]!=='')f.append(el('dt',label),el('dd',vals[key]));
    }
    body.append(el('p',names[family]??family),f,el('p',geometryOnly?'Geometry only. No load case or stress result will be created.':'The model keeps your entered loads and the analysis basis. The Results card shows the WRC outcome or why it is unavailable.'));
  }
  function render(){
    steps.replaceChildren(...stepNames.map((label,i)=>{const li=el('li',label);if(step===i)li.setAttribute('aria-current','step');return li;}));
    stepHeading.textContent=stepNames[step];body.replaceChildren();actions.replaceChildren();status.textContent='';thisControls=[];
    hostCatalogue=()=>null;attachmentCatalogue=()=>null;
    [geometry,conditions,review][step]();
    if(step)actions.append(button('Back',()=>{readStep();step=step===2&&geometryOnly?0:step-1;render();}));
    actions.append(button('Cancel',()=>dialog.close()));
    const next=button(step===2?(geometryOnly?'Create geometry':'Create model and WRC inputs'):'Continue',()=>{
      try{
        readStep(true);
        if(step<2){step=step===0&&geometryOnly?2:step+1;render();return;}
        const p={...catalogueData,...Object.fromEntries(Object.entries(vals).map(([k,v])=>[k,v===''?'':Number.isFinite(Number(v))&&k!=='prefix'?Number(v):v])),createRegions:vals.createRegions==='yes',geometryOnly,section3:TEMPLATE_FAMILIES[family].section3};
        if(TEMPLATE_FAMILIES[family].host==='pipe'){
          if(!(p.hostLength>0)||!Number.isFinite(p.station)||p.station<0||p.station>p.hostLength)throw Error('Enter a nozzle distance within the main pipe length.');
          p.station/=p.hostLength;
        }
        if(target&&getPipe()?.document!==target.document)throw Error('The current model changed. Close this form and choose the pipe again.');
        const model=engineeringTemplate(family,p,{existing:target?.document});
        if(!target&&hasModel()&&!globalThis.confirm('Replace the current model? Save it first if needed.'))return;
        if(target)append(model);else create(model);
        dialog.close();step=0;vals={};family='';geometryOnly=false;target=null;
      }catch(error){status.textContent=error.message;}
    });next.className='guided-start';actions.append(next);
  }
  return {refresh:()=>{extend.hidden=!getPipe();}};
}