import {solidMeshCommand} from './mesh-handoff-plan.js';

export function mountMeshHandoffSummary(host,{getDocument,getSnapshot,getHealth,getBodyIds}) {
  const make=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
  const summary=make('section'),title=make('h3','Before export'),list=make('ul'),notice=make('p');
  summary.id='mesh-handoff-summary';
  notice.textContent='Advisory only. Export does not require a clean checklist. Intent in the packet is not proof that a solver applied it.';
  summary.append(title,list,notice);
  host.querySelector('summary').after(summary);
  const command=make('details'),commandTitle=make('summary','Gmsh command and density sweep');
  const add=(label,placeholder,type='number')=>{
    const row=make('label',label),input=make('input');
    input.type=type;
    if(type==='number')input.step='any';
    input.placeholder=placeholder;row.append(input);command.append(row);return input;
  };
  command.append(commandTitle);
  const extra=add('Additional base sizes (mm)','Space-separated; optional','text');
  const distance=add('STEP distance tolerance (mm)','Required for command');
  const measure=add('STEP measure relative tolerance','Required for command');
  const help=make('p','On a sweep, a local refinement tracks the same local/base ratio. Put the downloaded packet in the repository root under its original name; run the command there with Gmsh installed. Shell jobs use a separate command.');
  const message=make('p','Export the solid JSON packet to generate the command.'),pre=make('pre');
  message.setAttribute('role','status');
  pre.id='mesh-handoff-command';pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';pre.hidden=true;
  command.append(help,message,pre);host.append(command);
  let source=null,packet=null,optionsAtExport=null;
  const options=()=>({extraSizes:extra.value,distanceTolerance:distance.value,measureTolerance:measure.value});
  const setting=key=>host.querySelector('#prepare-'+key);
  const setup=()=>JSON.stringify([getBodyIds(setting('scope').value),...['scope','idealization','format','size','local-region','local-size','local-distance'].map(key=>setting(key).value)]);
  function clear(text='Export the solid JSON packet to generate the command.'){
    source=null;packet=null;optionsAtExport=null;message.textContent=text;pre.textContent='';pre.hidden=true;
  }
  function refresh(){
    if(source&&(source!==getDocument()||optionsAtExport!==setup()))clear('Model or export settings changed. Export again for a current command.');
    if(host.open)list.replaceChildren(...readiness().map(line=>make('li',line)));
  }
  function readiness(snapshot=getSnapshot(getDocument())){
    const ids=new Set(getBodyIds(setting('scope').value)),health=getHealth();
    const rows=health?.results.filter(row=>ids.has(row.id))??[];
    const regions=new Map(snapshot.regionOwnership.map(r=>[r.id,r]));
    const states=kind=>{
      const records=(snapshot.solverIntents??[]).filter(i=>i.kind===kind).filter(i=>{
        const target=regions.get(i.regionId)?.target;return !target||ids.has(target);
      });
      if(!records.length)return 'none recorded for the selection';
      const mapped=records.filter(i=>i.mapping==='mapped');
      const missing=records.filter(i=>i.mapping!=='mapped');
      return mapped.length+' mapped to CAD · '+missing.length+' unresolved'+
        (records.length?' ('+records.map(i=>i.id).join(', ')+')':'');
    };
    const size=Number(setting('size').value),regionId=setting('local-region').value,region=regions.get(regionId);
    const local=Number(setting('local-size').value), influence=Number(setting('local-distance').value);
    const eligible=region?.state==='mapped'&&ids.has(region.target)&&setting('idealization').value==='solid';
    return [
      'Native bodies selected: '+ids.size,
      'Geometry health: '+(!ids.size?'no bodies selected':rows.length!==ids.size?'check pending or out of date':
        rows.filter(r=>r.state==='ok').length+'/'+ids.size+' clear · '+rows.filter(r=>r.state!=='ok').length+' to review'),
      'Supports: '+states('support-intent'),
      'Pressure: '+states('pressure-intent'),
      'Base size: '+(Number.isFinite(size)&&size>0?size+' mm':'not set'),
      'Local size: '+(!regionId?'no region selected':eligible&&local>0&&influence>0?local+' mm within '+influence+' mm of '+regionId+
        (size>0&&local>=size?' (must be smaller than base to refine)':''):'selected region or sizing settings need review')
    ];
  }
  function renderCommand(){
    if(!packet)return;
    try{
      const result=solidMeshCommand(packet,options());
      pre.textContent=result.text;pre.hidden=false;
      message.textContent=result.localSizes.length?'Local target sizes (mm): '+result.localSizes.map(x=>Number(x.toPrecision(6))).join(', '):
        'No local refinement field in the exported packet.';
    }catch(error){pre.textContent='';pre.hidden=true;message.textContent=error.message;}
  }
  for(const event of ['input','change'])host.addEventListener(event,()=>{
    refresh();
    renderCommand();
  });
  host.addEventListener('toggle',event=>{if(event.target===host&&host.open)refresh();});
  return {refresh,clear,setup,readiness,accept(result,capturedSource,capturedSetup){
    if(capturedSource!==getDocument()||capturedSetup!==setup()){
      clear('Export settings changed while preparing the packet. Export again for a current command.');
      return;
    }
    if(result.idealization!=='solid'){
      clear('Shell export uses the separate native shell handoff. No solid Gmsh command was generated.');
      return;
    }
    source=capturedSource;packet=result;optionsAtExport=capturedSetup;
    renderCommand();
  }};
}
