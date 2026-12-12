const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
const button=(label,run)=>Object.assign(node('button',label),{type:'button',onclick:run});

export function renderWrcRoute(group,{addCase,openFeature,mesh}){
 const {id,route,weld,cases}=group,box=node('div');
 box.className='wrc-route';
 box.dataset.wrcRoute=route.kind;
 const supported=!['external','review'].includes(route.kind);
 const ready=cases.some(c=>c.state==='ready');
 const title=route.kind==='external'?'Separate analysis needed':route.kind==='review'?'Review model links':
   ready?'WRC transfer available':cases.length?'Review WRC inputs':'Geometry only · WRC inputs needed';
 box.append(node('strong',title),node('p',route.reason));
 if(route.kind==='external'){
  box.append(node('p','Keep editing or saving this model. Prepare a mesh if a separate analysis calls for one.'),button('Go to mesh preparation',mesh));
 }else if(supported){
  const basis=route.kind==='cylinder'?'Uses signed local loads at the weld.':'Uses six signed Section 3 loads entered directly at the weld.';
  box.append(node('p',basis+' A transfer route is not a chart-range or design check.'));
  if(!cases.length){
   if(addCase)box.append(button('Set up first WRC case',addCase));
   else if(weld)box.append(node('p','Use the existing feature editor to enter loads and add a WRC screen.'),button('Open weld feature',()=>openFeature(weld)));
   else if(id)box.append(node('p','Link a weld and enter loads before sending this geometry to WRC.'),button('Select attachment',()=>openFeature(id)));
  }
 }
 return box;
}

export function appendWrcLimitCheck(host,{run,prior,mesh}){
 const details=node('details'),title=node('summary','Check WRC limits'),body=node('div');
 details.className='wrc-limit-check';body.setAttribute('role','status');
 const display=receipt=>{
  body.replaceChildren();body.dataset.wrcLimits=receipt.state;
  const headings={within:'Within the implemented WRC limits',outside:'Outside the implemented WRC limits',review:'Review calculator inputs'};
  title.textContent=headings[receipt.state];
  if(receipt.reasons.length){
   const list=node('ul');
   for(const r of receipt.reasons){const li=node('li',r.text);if(r.fix)li.append(node('p',r.fix));list.append(li);}
   body.append(list);
  }
  if(receipt.warnings.length){
   const notes=node('details'),list=node('ul');notes.append(node('summary','Method notes ('+receipt.warnings.length+')'),list);
   for(const warning of receipt.warnings)list.append(node('li',warning));body.append(notes);
  }
  if(receipt.state==='outside')body.append(button('Go to mesh preparation',mesh));
  body.append(node('p','Advisory only. This check does not return stress results or establish design acceptance.'));
 };
 let checked=Boolean(prior);
 details.addEventListener('toggle',()=>{
  if(!details.open||checked)return;
  try{const result=run();checked=true;display(result);}
  catch(error){body.replaceChildren(node('p',error.message));body.dataset.wrcLimits='unavailable';}
 });
 if(prior)display(prior);
 details.append(title,body);host.append(details);
}
