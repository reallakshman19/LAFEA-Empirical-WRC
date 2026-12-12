import {legacyFeRequest} from './legacy-fe.js';
/** One real existing FE worker per workspace; cancel on revision change or page exit. */
export function createLegacyFeView(summary,controls){
  let epoch=0,active=null;
  function cancel(){
    epoch++;
    if(active){active.worker.terminate();active=null;}
  }
  function render(model,values,screens){
    cancel();
    const current=epoch,plans=new Map(screens.map(p=>[p.id,p]));
    for(const feature of model.features){
      const settings=values.get(feature.id);
      if(settings?.kind!=='legacy-fe')continue;
      const row=document.createElement('div'),status=document.createElement('p'),run=document.createElement('button'),stop=document.createElement('button');
      row.dataset.legacyFe=feature.id;row.dataset.state='pending';summary.append(row);row.append(status);
      const actions=document.createElement('fieldset'),heading=document.createElement('legend');
      heading.textContent='Shell FE: '+feature.id;actions.append(heading,run,stop);controls.append(actions);
      run.type=stop.type='button';run.textContent='Run shell FE: '+feature.id;stop.textContent='Cancel shell FE: '+feature.id;
      run.disabled=true;stop.disabled=true;
      status.textContent='Preparing existing cylindrical FE reference…';
      const plan=plans.get(feature.inputs[0]);
      if(plan?.state!=='ready'){row.dataset.state='unavailable';status.textContent=plan?.reason??'WRC reference unavailable';continue;}
      import('../wrc/wrc-calc.js').then(({wrcFeReference})=>{
        if(epoch!==current||!row.isConnected)return;
        const request=legacyFeRequest(plan,settings,wrcFeReference(plan.input));
        row.dataset.state=request.state;status.textContent=request.warning??request.reason;
        if(request.state!=='ready')return;
        run.disabled=false;
        run.onclick=()=>{
          if(active||epoch!==current)return;
          let worker;
          try{worker=new Worker(new URL('../lafea/nozzle-worker.js',import.meta.url),{type:'module'});}
          catch(error){row.dataset.state='error';status.textContent=error.message;return;}
          active={worker,row};row.dataset.state='running';run.disabled=true;stop.disabled=false;
          status.textContent='Solving existing shell FE worker. '+request.warning;
          const finish=(state,message,result)=>{
            if(epoch!==current||active?.worker!==worker)return;
            worker.terminate();active=null;run.disabled=false;stop.disabled=true;row.dataset.state=state;
            if(result){row.dataset.stress=String(result.feGoverning.fe);row.dataset.mesh=JSON.stringify(result.mesh);}
            status.textContent=message+' '+request.warning;
          };
          stop.onclick=()=>finish('cancelled','Cancelled; no result retained.');
          worker.onmessage=({data})=>{
            const result=data.result;
            if(!data.ok||!Number.isFinite(result?.feGoverning?.fe)||!Number.isFinite(result?.mesh?.dofs)){finish('error',data.error??'Invalid FE result');return;}
            finish('solved','FE governing '+result.feGoverning.fe.toFixed(3)+' MPa at '+result.feGoverning.location+'; '+result.mesh.dofs+' DOF.',result);
          };
          worker.onerror=e=>finish('error',e.message||'FE worker failed');
          worker.onmessageerror=()=>finish('error','FE worker message could not be decoded');
          try{worker.postMessage(request.payload);}catch(error){finish('error',error.message);}
        };
      }).catch(error=>{if(epoch===current&&row.isConnected){row.dataset.state='error';status.textContent=error.message;}});
    }
  }
  return {render,cancel};
}
