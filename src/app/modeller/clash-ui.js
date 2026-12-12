import {clashResultPage} from './clash-result-page.js';
/** Explicit user-requested native pair checks; advisory, never block editing. */
export function mountClashInspector(root,{getDoc,getBodyIds,submit,select,onPreview=()=>{}}){
  const a=root.querySelector('#clash-a'),b=root.querySelector('#clash-b'),mode=root.querySelector('#clash-mode'),out=root.querySelector('#clash-results'),run=root.querySelector('#clash-run');
  const settings=['volume','clearance','contact'].map(k=>root.querySelector('#clash-'+k));
  const size=root.querySelector('#clash-page-size'),prev=root.querySelector('#clash-prev'),next=root.querySelector('#clash-next'),pageLabel=root.querySelector('#clash-page-label');
  const labels=['Overlap mm³','Clearance mm','Contact mm'];
  function preview(reveal=false,state='Not checked'){
    const all=mode.value==='all',ids=all?[]:[a.value,b.value],visible=root.open;
    a.parentElement.hidden=b.parentElement.hidden=all;
    const limits=settings.map((input,i)=>labels[i]+': '+(input.value&&input.checkValidity()?input.value:'not set')).join(' · ');
    onPreview(visible?ids:[],visible?(all?'All final bodies':('A (cyan): '+(a.value||'choose body')+' · B (violet): '+(b.value||'choose body')))+' | '+limits+' | '+state:'',reveal&&visible);
  }
  let serial=0,active=null,receipt=null,page=0;
  const clear=reason=>{active=null;receipt=null;page=0;prev.disabled=next.disabled=true;pageLabel.textContent='';out.replaceChildren();out.textContent=reason;};
  function refresh(){
    const ids=getBodyIds(),priorA=a.value,priorB=b.value;
    for(const [input,prior] of [[a,priorA],[b,priorB]]){input.replaceChildren(new Option('Choose body',''),...ids.map(id=>new Option(id,id)));if(ids.includes(prior))input.value=prior;}
    clear('Native clash observations are not current; run a check on this model.');if(root.open)preview();
  }
  function accept(result){
    if(!active||getDoc()!==active.source||result?.id!==active.id)return;
    receipt=result;page=0;render();preview(false,result.results.length+' measured observations; see analysis results');
  }
  function render(){
    if(!receipt||!active||getDoc()!==active.source)return;
    const result=receipt,limit=Number(size.value);
    if(!size.checkValidity()||!Number.isSafeInteger(limit)||limit<1){pageLabel.textContent='Enter a positive whole-number page size.';return;}
    const view=clashResultPage(result.results,page,limit);page=view.index;
    prev.disabled=page===0;next.disabled=page===view.pages-1;pageLabel.textContent='Page '+(page+1)+' / '+view.pages+' · '+result.results.length+' observations';
    out.replaceChildren();const note=document.createElement('p');note.textContent='Native BRep advisory, revision '+active.source.revision+'; no structural or weld acceptance.';out.append(note);
    if(result.metrics){const m=result.metrics,p=document.createElement('p');p.textContent=m.totalPairs+' possible pairs; '+m.measuredPairs+' native checks; '+m.separatedByBounds+' safely outside advisory range by enclosing bounds; '+m.separatedExact+' measured separated. Omitted pairs have no reported exact gap. '+m.elapsedMs.toFixed(1)+' ms.';out.append(p);}
    for(const row of view.rows){const p=document.createElement('p');p.dataset.clashState=row.state;
      p.textContent=row.a+' / '+row.b+': '+row.state+(row.state==='unavailable'?' — '+row.reason:'; overlap '+row.overlapMm3.toPrecision(6)+' mm³; gap '+row.distanceMm.toPrecision(6)+' mm');out.append(p);
      for(const id of [row.a,row.b]){const button=document.createElement('button');button.type='button';button.textContent='Select '+id;button.onclick=()=>select(id);out.append(button);}
    }
  }
  prev.onclick=()=>{page--;render();};next.onclick=()=>{page++;render();};size.onchange=()=>{page=0;render();};
  run.onclick=()=>{
    try{
      if(settings.some(x=>x.value===''||!x.checkValidity()))throw Error('Enter the three explicit advisory limits.');
      const ids=getBodyIds(),all=mode.value==='all',pairs=[[a.value,b.value]];
      if(all?ids.length<2:pairs.some(([a,b])=>!ids.includes(a)||!ids.includes(b)||a===b))throw Error('Choose two distinct final native bodies.');
      const [volumeToleranceMm3,clearanceMm,contactToleranceMm]=settings.map(x=>Number(x.value)),id=++serial;
      receipt=null;page=0;prev.disabled=next.disabled=true;pageLabel.textContent='';active={id,source:getDoc()};out.textContent='Calculating native intersections and distances for '+(all?ids.length*(ids.length-1)/2:1)+' possible pairs…';
      preview(true,'Checking geometry');
      submit({id,...(all?{bodyIds:ids}:{pairs}),volumeToleranceMm3,clearanceMm,contactToleranceMm});
    }catch(error){clear(error.message);preview(false,error.message);}
  };
  for(const input of [a,b,mode,...settings])input.addEventListener(input.tagName==='INPUT'?'input':'change',()=>{clear('Settings changed; run a new advisory check.');preview(true);});
  root.addEventListener('toggle',()=>preview(false,receipt?'Check complete':'Not checked'));
  a.parentElement.hidden=b.parentElement.hidden=mode.value==='all';
  return {refresh,accept,invalidate:()=>{clear('Model or kernel changed; run a new advisory check.');if(root.open)preview();},error:message=>{clear('Clash observation unavailable: '+message);if(root.open)preview(false,'Check unavailable');}};
}
