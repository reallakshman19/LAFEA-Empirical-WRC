import {createDocument} from './document.js';
/** Compare canonical feature content, not revision numbers or object identity. */
function canonicalPair(current,saved){
  if(current?.schema!=='local-stress/1'||saved?.schema!=='local-stress/1')throw Error('Compare native local stress models only');
  return [createDocument(current.features,current.revision),createDocument(saved.features,saved.revision)];
}
function contentDiff(a,b){
  const prior=new Map(b.features.map(f=>[f.id,f])),now=new Map(a.features.map(f=>[f.id,f]));
  return {added:[...now.keys()].filter(id=>!prior.has(id)),removed:[...prior.keys()].filter(id=>!now.has(id)),changed:[...now].filter(([id,f])=>prior.has(id)&&JSON.stringify(f)!==JSON.stringify(prior.get(id))).map(([id])=>id)};
}
export function compareModels(current,saved){return contentDiff(...canonicalPair(current,saved));}
function orderDiff(a,b){
 const prior=new Set(b.features.map(f=>f.id)),now=new Set(a.features.map(f=>f.id)),shared=a.features.filter(f=>prior.has(f.id)).map(f=>f.id),before=b.features.filter(f=>now.has(f.id)).map(f=>f.id);
 return shared.filter((id,i)=>id!==before[i]);
}
export function compareFeatureOrder(current,saved){return orderDiff(...canonicalPair(current,saved));}
export function compareModelDetails(current,saved){const [a,b]=canonicalPair(current,saved);return {...contentDiff(a,b),reordered:orderDiff(a,b)};}
export function mountModelComparison(host,getDocument){
  const details=document.createElement('details'),heading=document.createElement('summary'),file=document.createElement('input'),output=document.createElement('pre');
  heading.textContent='Compare saved model';file.type='file';file.accept='.json,application/json';file.setAttribute('aria-label','Compare with saved model');output.setAttribute('role','status');details.append(heading,file,output);host.append(details);
  let generation=0,lastCompared=null;
  file.onchange=async()=>{const selected=file.files[0];if(!selected)return;
    const source=getDocument(),token=++generation;lastCompared=null;
    try{const saved=JSON.parse(await selected.text());if(token!==generation)return;if(saved.schema!=='local-stress/1')throw Error('Select a saved local stress model');const diff=compareModelDetails(source,saved);lastCompared=source;output.textContent='Current revision '+source.revision+' vs saved revision '+saved.revision+'\n'+Object.entries(diff).map(([k,ids])=>k+' ('+ids.length+'): '+ids.join(', ')).join('\n')+(source!==getDocument()?'\nCurrent model changed during comparison; reopen to refresh.':'');}catch(error){if(token===generation)output.textContent=error.message;}finally{if(token===generation)file.value='';}
  };
  return {refresh(){if(lastCompared&&lastCompared!==getDocument()&&!output.textContent.includes('Current model changed'))output.textContent+='\nCurrent model changed; select saved model again to refresh.';}};
}
