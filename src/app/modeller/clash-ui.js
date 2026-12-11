/** Explicit user-requested native pair checks; advisory, never block editing. */
export function mountClashInspector(root,{getDoc,getBodyIds,submit,select}){
  const a=root.querySelector('#clash-a'),b=root.querySelector('#clash-b'),mode=root.querySelector('#clash-mode'),out=root.querySelector('#clash-results'),run=root.querySelector('#clash-run');
  const settings=['volume','clearance','contact'].map(k=>root.querySelector('#clash-'+k));
  let serial=0,active=null;
  const clear=reason=>{active=null;out.replaceChildren();out.textContent=reason;};
  function refresh(){
    const ids=getBodyIds(),priorA=a.value,priorB=b.value;
    for(const [input,prior] of [[a,priorA],[b,priorB]]){input.replaceChildren(new Option('Choose body',''),...ids.map(id=>new Option(id,id)));if(ids.includes(prior))input.value=prior;}
    clear('Native clash observations are not current; run a check on this model.');
  }
  function accept(result){
    if(!active||getDoc()!==active.source||result?.id!==active.id)return;
    out.replaceChildren();const note=document.createElement('p');note.textContent='Native BRep advisory, revision '+active.source.revision+'; no structural or weld acceptance.';out.append(note);
    if(result.metrics){const m=result.metrics,p=document.createElement('p');p.textContent=m.totalPairs+' possible pairs; '+m.measuredPairs+' native checks; '+m.separatedByBounds+' safely outside advisory range by enclosing bounds; '+m.separatedExact+' measured separated. Omitted pairs have no reported exact gap. '+m.elapsedMs.toFixed(1)+' ms.';out.append(p);}
    for(const row of result.results){const p=document.createElement('p');p.dataset.clashState=row.state;
      p.textContent=row.a+' / '+row.b+': '+row.state+(row.state==='unavailable'?' — '+row.reason:'; overlap '+row.overlapMm3.toPrecision(6)+' mm³; gap '+row.distanceMm.toPrecision(6)+' mm');out.append(p);
      for(const id of [row.a,row.b]){const button=document.createElement('button');button.type='button';button.textContent='Select '+id;button.onclick=()=>select(id);out.append(button);}
    }
  }
  run.onclick=()=>{
    try{
      if(settings.some(x=>x.value===''||!x.checkValidity()))throw Error('Enter the three explicit advisory limits.');
      const ids=getBodyIds(),all=mode.value==='all',pairs=[[a.value,b.value]];
      if(all?ids.length<2:pairs.some(([a,b])=>!ids.includes(a)||!ids.includes(b)||a===b))throw Error('Choose two distinct final native bodies.');
      const [volumeToleranceMm3,clearanceMm,contactToleranceMm]=settings.map(x=>Number(x.value)),id=++serial;
      active={id,source:getDoc()};out.textContent='Calculating native intersections and distances for '+(all?ids.length*(ids.length-1)/2:1)+' possible pairs…';
      submit({id,...(all?{bodyIds:ids}:{pairs}),volumeToleranceMm3,clearanceMm,contactToleranceMm});
    }catch(error){clear(error.message);}
  };
  for(const input of [a,b,mode,...settings])input.addEventListener('change',()=>clear('Settings changed; run a new advisory check.'));
  return {refresh,accept,invalidate:()=>clear('Model or kernel changed; run a new advisory check.'),error:message=>clear('Clash observation unavailable: '+message)};
}
