import {snapshotName} from './view-style.js';
const storageKey='lafea/modeller/global-axes/v1';

export function mountViewControls(host,viewport,getRevision) {
  const tools=document.createElement('div'),axes=document.createElement('button'),save=document.createElement('button'),status=document.createElement('output');
  tools.className='model-canvas-tools';tools.setAttribute('role','group');tools.setAttribute('aria-label','3D view tools');
  axes.type=save.type='button';axes.textContent='Axes';save.textContent='Save PNG';
  axes.setAttribute('aria-label','Show 3D axes');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  let visible=false;
  try{visible=localStorage.getItem(storageKey)==='true';}catch{/* preference is optional */}
  const show=()=>{axes.setAttribute('aria-pressed',String(visible));viewport.setAxes(visible);};
  tools.append(axes,save,status);host.append(tools);show();
  axes.onclick=()=>{
    visible=!visible;show();
    try{localStorage.setItem(storageKey,String(visible));}catch{/* preference is optional */}
  };
  save.onclick=async()=>{
    save.disabled=true;status.textContent='';
    try{
      const name=snapshotName(getRevision()),blob=await viewport.capture();
      const url=URL.createObjectURL(blob),a=document.createElement('a');
      a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      status.textContent='Saved '+name;
    }catch(error){status.textContent=error.message;}
    finally{save.disabled=false;}
  };
}
