/** One contextual action; the model and calculator remain authoritative. */
export function mountWrcGuide(host,{pick,run}){
 const make=(tag,label)=>Object.assign(host.ownerDocument.createElement(tag),{textContent:label??''});
 const title=make('strong','Model → WRC → Results'),label=make('label','Active WRC case '),cases=make('select'),
  identity=make('p'),status=make('p'),action=make('button'),feedback=make('p');
 let shown='',current;
 label.append(cases);action.type='button';
 status.setAttribute('role','status');feedback.setAttribute('role','status');
 cases.onchange=()=>{feedback.textContent='';pick(cases.value);};
 action.onclick=()=>{feedback.textContent=run(current)||'';};
 host.append(title,label,identity,status,action,feedback);
 return ({options,plan,phase,message,button,disabled=false})=>{
  const key=JSON.stringify(options);
  if(key!==shown){cases.replaceChildren(...options.map(([id,name])=>new Option(name,id)));shown=key;}
  if(plan)cases.value=plan.id;
  label.hidden=options.length<2;
  identity.textContent=plan?(plan.attachment||'Unlinked geometry')+' · '+(plan.caseName||plan.id):'';
  status.textContent=message;
  action.textContent=button;action.disabled=disabled;
  if(current?.phase!==phase||current?.plan?.id!==plan?.id)feedback.textContent='';
  current={phase,plan};host.dataset.wrcGuideState=phase;
 };
}
