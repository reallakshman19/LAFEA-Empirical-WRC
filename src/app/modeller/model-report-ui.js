import {modelReportHtml} from './model-report.js';

const pngDataUrl=blob=>new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(Error('Could not encode report image.'));
  reader.readAsDataURL(blob);
});

export function mountModelReport(root,{getModel,collect,capture}){
  const q=id=>root.querySelector('#'+id),dialog=q('report-dialog'),title=q('report-title'),status=q('report-status');
  const open=q('report-open'),save=q('report-download');
  q('model-report').onclick=()=>{status.textContent='';dialog.showModal();title.focus();};
  q('report-close').onclick=()=>dialog.close();
  async function run(print){
    if(!title.reportValidity())return;
    const name=title.value.trim()||'Local stress model',source=getModel();
    const popup=print?window.open('about:blank','_blank'):null;
    if(print&&!popup){status.textContent='Popup blocked. Use Download HTML, then open the file to print.';return;}
    if(popup)popup.opener=null;
    open.disabled=save.disabled=true;status.textContent='Preparing the report…';
    try{
      const data=collect(source),date=new Date().toISOString().slice(0,10);
      const bytes=new TextEncoder().encode(JSON.stringify(source));
      const hash=globalThis.crypto?.subtle?.digest('SHA-256',bytes);
      let imageDataUrl=null,imageNote;
      try{imageDataUrl=await pngDataUrl(await capture());}catch(error){imageNote=error.message;}
      const signature=hash?Array.from(new Uint8Array(await hash),v=>v.toString(16).padStart(2,'0')).join(''):null;
      if(getModel()!==source)throw Error('Model changed while preparing the report. Try again for the new revision.');
      const html=modelReportHtml({...data,title:name,revision:source.revision,date,signature,imageDataUrl,imageNote});
      if(popup){
        if(popup.closed)throw Error('The report tab was closed. Open the report again or download HTML.');
        popup.document.open();popup.document.write(html);popup.document.close();
        status.textContent='Report opened. Choose Save as PDF in the print dialog.';
        await Promise.allSettled([...popup.document.images].map(img=>img.decode()));
        if(!popup.closed){popup.focus();popup.print();}
      }else{
        const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'})),a=document.createElement('a');
        a.href=url;a.download='local-stress-report-r'+source.revision+'.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        status.textContent='Report downloaded for model revision '+source.revision+'.';
      }
    }catch(error){if(popup&&!popup.closed)popup.close();status.textContent=error.message;}
    finally{open.disabled=save.disabled=false;}
  }
  open.onclick=()=>run(true);save.onclick=()=>run(false);
}
