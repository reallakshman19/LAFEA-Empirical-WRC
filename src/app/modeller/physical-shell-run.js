/** On-demand worker; an edit cancels the obsolete model's execution. */
export function createPhysicalShellRunner(){
  let active=null;
  function cancel(){if(!active)return;const job=active;active=null;job.worker.terminate();job.reset?.();}
  function attach(row,build,controls){
    const run=document.createElement('button'),stop=document.createElement('button'),status=document.createElement('p');
    run.type=stop.type='button';run.textContent='Run mechanical shell FE';stop.textContent='Cancel physical FE';stop.disabled=true;
    row.append(status);controls.append(run,stop);
    run.onclick=()=>{
      if(active)return;
      try{
        const mesh=build(),worker=new Worker(new URL('./physical-shell-worker.js',import.meta.url),{type:'module'});
        active={worker,reset:()=>{run.disabled=false;stop.disabled=true;if(row.dataset.solveState==='running'){row.dataset.solveState='cancelled';status.textContent='Cancelled; earlier results not retained.';}}};run.disabled=true;stop.disabled=false;row.dataset.solveState='running';
        status.textContent='Solving ideal rigid-offset shell; pressure not applied.';
        const finish=(state,message,result)=>{
          if(active?.worker!==worker)return;
          cancel();run.disabled=false;stop.disabled=true;row.dataset.solveState=state;status.textContent=message;
          if(result){row.dataset.solveResult=JSON.stringify(result);status.textContent+=' · residual '+result.reducedResidual+' · force balance '+JSON.stringify(result.forceResidual)+' · moment balance '+JSON.stringify(result.momentResidual);}
        };
        stop.onclick=()=>finish('cancelled','Cancelled');
        worker.onmessage=({data})=>data.ok?finish('solved','Mechanical shell peak von Mises '+data.result.maximum.vonMises.toFixed(3)+' MPa; ideal offset joint, no pressure, mesh/domain convergence pending.',data.result):finish('error',data.error);
        worker.onerror=e=>finish('error',e.message||'Physical shell worker failed');
        worker.onmessageerror=()=>finish('error','Physical shell response could not be decoded');
        delete row.dataset.solveResult;
        try{worker.postMessage({mesh});}catch(error){finish('error',error.message);}
      }catch(error){row.dataset.solveState='error';status.textContent=error.message;}
    };
  }
  return {attach,cancel};
}
