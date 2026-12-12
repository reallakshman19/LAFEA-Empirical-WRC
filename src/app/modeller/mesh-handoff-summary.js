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
  const help=make('p','Use the downloaded packet’s original name in the repository root. Run both commands there in your Gmsh Python environment. Shell jobs use a separate workflow.');
  const message=make('p','Export the solid JSON packet to generate the command.'),pre=make('pre');
  message.setAttribute('role','status');
  pre.id='mesh-handoff-command';pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';pre.hidden=true;
  const steps=make('div'),pack=make('pre'),density=make('select'),choose=make('label','Density to return '),file=make('p'),inspect=make('button','Go to mesh inspection');
  pack.id='mesh-handoff-pack-command';pack.style.cssText=pre.style.cssText;
  density.id='mesh-handoff-density';choose.append(density);
  file.id='mesh-handoff-return-files';
  inspect.type='button';inspect.onclick=()=>{
    const pane=host.ownerDocument.querySelector('#mesh-return');
    if(pane){pane.open=true;const heading=pane.querySelector('summary');heading.scrollIntoView({block:'nearest'});heading.focus();}
  };
  steps.hidden=true;steps.append(make('strong','1. Generate the solid mesh'),pre,
    make('strong','2. Package one density for return'),choose,pack,
    make('strong','3. Import and inspect the returned mesh'),file,inspect);
  command.append(help,message,steps);host.append(command);
  let source=null,packet=null,optionsAtExport=null,recipes=[];
  const options=()=>({extraSizes:extra.value,distanceTolerance:distance.value,measureTolerance:measure.value});
  const setting=key=>host.querySelector('#prepare-'+key);
  const setup=()=>JSON.stringify([getBodyIds(setting('scope').value),...['scope','idealization','format','size','local-region','local-size','local-distance'].map(key=>setting(key).value)]);
  function hideCommands(){
    recipes=[];pre.textContent='';pack.textContent='';file.textContent='';density.replaceChildren();steps.hidden=true;
  }
  function clear(text='Export the solid JSON packet to generate the command.'){
    source=null;packet=null;optionsAtExport=null;message.textContent=text;hideCommands();
  }
  function renderReturn(){
    const recipe=recipes[density.selectedIndex];
    if(!recipe)return;
    pack.textContent=recipe.text;
    file.textContent='In mesh inspection, open the assembly JSON from '+recipe.folder+'/. Use the return from this run, not an older file.';
  }
  density.addEventListener('change',renderReturn);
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
      const previous=density.options[density.selectedIndex]?.dataset.size;
      recipes=result.returns;
      density.replaceChildren(...recipes.map(({sizeMm},i)=>{
        const option=new Option(sizeMm+' mm base mesh',String(i));option.dataset.size=String(sizeMm);return option;
      }));
      density.selectedIndex=Math.max(0,recipes.findIndex(r=>String(r.sizeMm)===previous));
      pre.textContent=result.text;pre.hidden=false;steps.hidden=false;renderReturn();
      message.textContent=result.localSizes.length?'Local target sizes (mm): '+result.localSizes.map(x=>Number(x.toPrecision(6))).join(', '):
        'No local refinement field in the exported packet.';
    }catch(error){hideCommands();message.textContent=error.message;}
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
