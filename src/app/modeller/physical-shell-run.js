import './fe-study.css';
import {recordButtons} from './result-rows.js';
const most=v=>Math.max(...v.map(Math.abs)).toExponential(1);
/** On-demand worker; an edit cancels the obsolete model's execution. */
export function createPhysicalShellRunner(){
  let active=null;
  function cancel(){active?.worker.terminate();active=null;}
  /** study() gives { jobs, reason, further } (physical-shell-study.js); record gives the printed record's { id, revision, inputs, notes, plan }. */
  function attach(row,study,record){
    const run=document.createElement('button'),stop=document.createElement('button'),status=document.createElement('p'),results=document.createElement('div');
    run.type=stop.type='button';run.textContent='Run mechanical shell FE';stop.textContent='Cancel physical FE';stop.disabled=true;
    results.className='fe-study';status.setAttribute('role','status');const actions=document.createElement('div');actions.className='result-row__actions';actions.append(...row.querySelectorAll(':scope > button'),run,stop);row.append(actions,status,results);
    run.onclick=()=>{
      if(active)return;
      try{
        const {jobs,reason,further}=study(),worker=new Worker(new URL('./physical-shell-worker.js',import.meta.url),{type:'module'});
        let shown=null;
        active={worker};run.disabled=true;stop.disabled=false;row.dataset.solveState='running';results.replaceChildren();
        status.textContent='Solving ideal rigid-offset shell; pressure not applied.';
        const live=()=>active?.worker===worker;
        const end=()=>{cancel();run.disabled=false;stop.disabled=true;};
        const finish=(state,message)=>{if(!live())return;end();row.dataset.solveState=state;status.textContent=message;};
        const show=async(outcome,judging)=>{
          shown=outcome;const {result}=outcome;
          row.dataset.solveState='solved';row.dataset.judged=judging?'judging':outcome.convergence?'judged':'not-judged';row.dataset.solveResult=JSON.stringify(result);
          status.textContent='Mechanical shell peak von Mises '+result.maximum.vonMises.toFixed(3)+' MPa; ideal offset joint, no pressure.'+(judging?' Its mesh and its ends are being checked; the page stays usable.':'')+' Out of balance by at most '+most(result.forceResidual)+' N and '+most(result.momentResidual)+' N·mm.';
          const {localShellHtml,localShellRecord}=await import('./fe-results.js');
          if(shown!==outcome||!row.isConnected)return;
          results.innerHTML=localShellHtml({plan:record.plan,outcome,judging});
          if(judging)return;
          const message=document.createElement('p'),records=document.createElement('div');records.className='result-row__actions';
          records.append(...recordButtons(record.id+'-local-shell-fe-record.html','The local shell FE: inputs, stresses, limits, convergence, balance and method',()=>localShellRecord({...record,outcome}),message));
          results.append(records,message);
        };
        stop.onclick=()=>{
          if(!live())return;
          if(!shown){finish('cancelled','Cancelled');return;}
          end();show({...shown,convergence:null,convergenceError:'stopped before the other two meshes were solved.'},false);
        };
        worker.onmessage=({data})=>{
          if(!live())return;
          if(!data.ok){finish('error',data.error);return;}
          const {partial,ok:_ok,...outcome}=data;
          if(!partial)end();
          show(outcome,Boolean(partial)).catch(error=>{status.textContent+=' The table could not be drawn: '+error.message;});
        };
        worker.onerror=e=>finish('error',e.message||'Physical shell worker failed');
        worker.onmessageerror=()=>finish('error','Physical shell response could not be decoded');
        delete row.dataset.solveResult;delete row.dataset.judged;
        try{worker.postMessage({jobs,reason,further});}catch(error){finish('error',error.message);}
      }catch(error){row.dataset.solveState='error';status.textContent=error.message;}
    };
  }
  return {attach,cancel};
}
