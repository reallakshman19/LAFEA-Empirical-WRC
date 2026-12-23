import './fe-study.css';
import {legacyFeRequest,feNumericFields} from './legacy-fe.js';
import {feLimitFields} from './fe-limits.js';
import {recordButtons} from './result-rows.js';
/** One real existing FE worker per workspace; cancel on revision change or page exit. */
export function createLegacyFeView(summary){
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
      const row=document.createElement('div'),status=document.createElement('p'),run=document.createElement('button'),stop=document.createElement('button'),results=document.createElement('div');
      row.dataset.legacyFe=feature.id;row.dataset.state='pending';summary.append(row);const buttons=document.createElement('div');buttons.className='result-row__actions';buttons.append(run,stop);row.append(status,buttons,results);results.className='fe-study';status.setAttribute('role','status');
      run.type=stop.type='button';run.textContent='Run shell FE: '+feature.id;stop.textContent='Cancel shell FE: '+feature.id;
      run.disabled=true;stop.disabled=true;
      status.textContent='Preparing the shell FE model…';
      const plan=plans.get(feature.inputs[0]);
      if(plan?.state!=='ready'){row.dataset.state='unavailable';status.textContent=plan?.reason??'The WRC 537 result it uses is not available';continue;}
      import('../wrc/wrc-calc.js').then(({wrcFeReference})=>{
        if(epoch!==current||!row.isConnected)return;
        const reference=wrcFeReference(plan.input),request=legacyFeRequest(plan,settings,reference);
        row.dataset.state=request.state;status.textContent=request.warning??request.reason;
        if(request.state!=='ready')return;
        run.disabled=false;
        run.onclick=()=>{
          if(active||epoch!==current)return;
          let worker,shown=null;
          try{worker=new Worker(new URL('./legacy-fe-worker.js',import.meta.url),{type:'module'});}
          catch(error){row.dataset.state='error';status.textContent=error.message;return;}
          active={worker,row};row.dataset.state='running';run.disabled=true;stop.disabled=false;
          for(const key of ['stress','mesh','judged'])delete row.dataset[key];
          results.replaceChildren();
          status.textContent='Solving the shell FE model. '+request.warning;
          const live=()=>epoch===current&&active?.worker===worker;
          const end=()=>{worker.terminate();active=null;run.disabled=false;stop.disabled=true;};
          const finish=(state,message)=>{
            if(!live())return;
            end();row.dataset.state=state;status.textContent=message+' '+request.warning;
          };
          /** The shown mesh's numbers, then again with the verdicts; a run stopped in between keeps the numbers, not judged. */
          const show=async(result,judging)=>{
            shown=result;row.dataset.state='solved';row.dataset.judged=judging?'judging':result.convergence?'judged':'not-judged';
            row.dataset.stress=String(result.feGoverning.fe);row.dataset.mesh=JSON.stringify(result.mesh);
            status.textContent='Largest stress intensity from FE '+result.feGoverning.fe.toFixed(3)+' MPa at '+result.feGoverning.location+'; '+result.mesh.dofs+' degrees of freedom. '+(judging?'Its mesh is being judged; the page stays usable. ':'')+request.warning;
            const {legacyFeHtml,legacyFeRecord}=await import('./fe-results.js');
            if(epoch!==current||shown!==result)return;
            const data={input:plan.input,limits:settings.limits,reference,result};
            results.innerHTML=legacyFeHtml({...data,judging});
            if(judging)return;
            const message=document.createElement('p'),actions=document.createElement('div');actions.className='result-row__actions';
            const {loads,axes:_axes,...sizes}=plan.input;
            const inputs=[...Object.entries(sizes),['loads (N, N·mm; WRC 537 directions)',loads],...feNumericFields.map(([k,label])=>[label,settings.options[k]]),...feLimitFields.map(([k,label])=>[label,settings.limits[k]])];
            actions.append(...recordButtons(feature.id+'-shell-fe-record.html','The shell FE beside WRC 537: inputs, stresses, categories, convergence and method',()=>legacyFeRecord({...data,id:feature.id,revision:model.revision,inputs,notes:request.warning}),message));
            results.append(actions,message);
          };
          stop.onclick=()=>{
            if(!live())return;
            if(!shown){finish('cancelled','Cancelled; no result retained.');return;}
            end();show({...shown,convergence:null,convergenceError:'stopped before the other two meshes were solved.'},false);
          };
          worker.onmessage=({data})=>{
            if(!live())return;
            const result=data.result;
            if(!data.ok||!Number.isFinite(result?.feGoverning?.fe)||!Number.isFinite(result?.mesh?.dofs)){finish('error',data.error??'Invalid FE result');return;}
            if(!data.partial)end();
            show(result,Boolean(data.partial)).catch(error=>{status.textContent+=' The table could not be drawn: '+error.message;});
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
