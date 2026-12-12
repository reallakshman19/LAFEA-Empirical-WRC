import {assemblyHostMatches,buildAssembly} from './assembly-recipes.js';
import {isSolid} from './solid-operations.js';
import {isSurfaceHost} from './surface-frame.js';
export function mountAssemblyEditor(host,{getDocument,getValues,apply,onError,onPreview=()=>{}}){
  const kind=document.createElement('select'),body=document.createElement('select'),inputs=document.createElement('div'),run=document.createElement('button'),out=document.createElement('p');
  kind.setAttribute('aria-label','Assembly configuration');body.setAttribute('aria-label','Assembly host');
  kind.add(new Option('Select assembly',''));
  for(const [value,label] of [['cylinder-nozzle','Cylinder nozzle'],['elbow-trunnion','Elbow extrados trunnion'],['pipe-trunnion','Straight pipe trunnion'],['sphere-nozzle','Sphere nozzle'],['shell-lug','Shell lug'],['rectangular-attachment','Rectangular local attachment'],['custom-external','Custom external attachment']])kind.add(new Option(label,value));
  const controls=new Map(),disclosure=host.closest('details');
  function specFromForm(){
    const spec={kind:kind.value,host:body.value};
    for(const [name,{node,type}] of controls)spec[name]=type==='number'?(node.value===''?null:Number(node.value)):node.value;
    return spec;
  }
  function preview(reveal=false){
    if(!disclosure.open||!body.value){onPreview([],null,'');return;}
    const spec=specFromForm(),ids=[spec.host,spec.source];
    try{onPreview(ids,buildAssembly(spec,getDocument().features,getValues()),'Assembly host: '+body.value,reveal);}
    catch{onPreview(ids,null,'Assembly host: '+body.value+' · Enter valid placement and dimensions to preview.',reveal);}
  }
  function field(name,label,type='number',choices=[]){
    const wrapper=document.createElement('label'),node=document.createElement(type==='select'?'select':type==='textarea'?'textarea':'input');
    wrapper.textContent=label;node.setAttribute('aria-label',label);
    if(type==='select'){node.add(new Option('Choose',''));for(const c of choices)node.add(new Option(c,c));}
    else if(type!=='textarea'){node.type=type;if(type==='number')node.step='any';}
    wrapper.append(node);inputs.append(wrapper);controls.set(name,{node,type});return node;
  }
  function refreshHosts(){
    const prior=body.value,values=getValues();body.replaceChildren(new Option('Select native host',''));
    for(const [id,value] of values)if(kind.value==='custom-external'?isSurfaceHost(value):assemblyHostMatches(kind.value,value))body.add(new Option(id,id));
    if([...body.options].some(option=>option.value===prior))body.value=prior;
    body.hidden=!kind.value;inputs.hidden=run.hidden=!body.value;
    const source=controls.get('source')?.node;
    if(source){const previous=source.value;source.replaceChildren(new Option('Select existing solid',''));for(const [id,value] of values)if(isSolid(value)&&id!==body.value)source.add(new Option(id,id));source.value=previous;}
  }
  function rebuild(){
    controls.clear();inputs.replaceChildren();if(!kind.value){refreshHosts();return;}
    field('prefix','Assembly feature prefix','text');
    field('station','Assembly host station (0–1)');field('azimuth','Assembly azimuth (degrees; extrados = 0)');field('offset','Assembly overlap offset (mm)');field('inclination','Assembly inclination (degrees)');field('roll','Assembly roll (degrees)');
    if(kind.value==='custom-external'){
      field('source','Custom attachment source body','select');
    }else if(kind.value==='rectangular-attachment'){
      field('along','Local X length along shell (mm)');field('around','Local Y transverse width (mm)');field('height','Local Z extrusion height (mm)');
    }else if(kind.value==='shell-lug'){
      field('points','Lug outline XY coordinates (JSON, mm)','textarea');field('plateThickness','Lug plate thickness (mm)');
      const hole=field('hole','Lifting hole','select',['yes','no']);
      const hx=field('holeX','Hole centre X (mm)'),hy=field('holeY','Hole centre Y (mm)'),hr=field('holeRadius','Hole radius (mm)');
      const sync=()=>{for(const n of [hx,hy,hr])n.parentElement.hidden=hole.value!=='yes';};hole.addEventListener('change',sync);sync();
    }else{
      field('radius','Attachment outer radius (mm)');field('length','Attachment length (mm)');
      if(!kind.value.endsWith('nozzle')){const section=field('section','Trunnion section','select',['hollow','solid']);const thickness=field('thickness','Attachment thickness (mm)');const sync=()=>{thickness.parentElement.hidden=section.value!=='hollow';};section.addEventListener('change',sync);sync();}
      else field('thickness','Attachment thickness (mm)');
      const pad=field('pad','Circular reinforcement pad','select',['yes','no']);
      const pr=field('padOuterRadius','Pad outer radius (mm)'),pt=field('padThickness','Radial pad thickness (mm)');
      const sync=()=>{pr.parentElement.hidden=pt.parentElement.hidden=pad.value!=='yes';};pad.addEventListener('change',sync);sync();
    }
    refreshHosts();
  }
  kind.addEventListener('change',()=>{rebuild();preview(true);});body.addEventListener('focus',refreshHosts);body.addEventListener('change',()=>{refreshHosts();preview(true);});
  inputs.addEventListener('input',()=>preview(true));disclosure.addEventListener('toggle',()=>preview());
  run.type='button';run.textContent='Create editable assembly';out.setAttribute('role','status');
  run.addEventListener('click',()=>{try{
    const recipe=buildAssembly(specFromForm(),getDocument().features,getValues());onPreview([],null,'');apply(recipe);out.textContent='Created '+recipe.features.length+' editable features; '+recipe.intent+' intent. Inspect contact and assign weld separately.';
  }catch(error){out.textContent=error.message;onError(error);}});
  host.append(kind,body,inputs,run,out);refreshHosts();return {refreshHosts};
}
